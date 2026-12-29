"""Scheduled syncs survive a failed session renewal (issue #8)."""

from __future__ import annotations

from datetime import timedelta
from unittest.mock import patch

import pytest

from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import async_fire_time_changed

from custom_components.timetree.api import (
    TimeTreeAuthError,
    TimeTreeBusy,
    TimeTreeConnectionError,
    TimeTreeInvalidCredentials,
    TimeTreeRateLimited,
    TimeTreeSessionExpired,
)
from custom_components.timetree.const import DOMAIN
from custom_components.timetree.coordinator import LoginState

from .test_init import _v2_entry


async def _setup(hass: HomeAssistant):
    entry = _v2_entry()
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def _next_interval(hass: HomeAssistant, freezer) -> None:
    """Move past one default refresh interval (15 minutes)."""
    freezer.tick(timedelta(minutes=16))
    async_fire_time_changed(hass, dt_util.utcnow())
    await hass.async_block_till_done(wait_background_tasks=True)


def _failing_login(error: Exception, calls: list[str]):
    async def _login(self, email: str, password: str) -> str:
        calls.append(email)
        raise error

    return _login


def _reauth_flows(hass: HomeAssistant) -> list:
    return [f for f in hass.config_entries.flow.async_progress() if f["context"]["source"] == "reauth"]


@pytest.mark.parametrize(
    ("error", "paused_intervals"),
    [
        (TimeTreeConnectionError("HTTP 503 for login"), 0),
        (TimeTreeRateLimited(), 1),  # 30 minutes without logins
        (TimeTreeAuthError("HTTP 403"), 0),
    ],
)
async def test_polling_continues_after_temporary_login_failure(
    hass: HomeAssistant, fake_client, freezer, error, paused_intervals
) -> None:
    entry = await _setup(hass)
    account = hass.data[DOMAIN][entry.entry_id]
    account.client._session_id = "expired"

    calls: list[str] = []
    with patch.object(fake_client, "async_login", _failing_login(error, calls)):
        await _next_interval(hass, freezer)
    assert len(calls) == 1  # both calendars share one attempt
    assert not any(c.last_update_success for c in account.coordinators.values())

    for _ in range(paused_intervals):
        await _next_interval(hass, freezer)
        assert fake_client.login_calls == 0

    await _next_interval(hass, freezer)
    assert all(c.last_update_success for c in account.coordinators.values())
    assert entry.data["session_id"] == "good"
    assert _reauth_flows(hass) == []


async def test_rejected_credentials_still_ask_for_the_password(
    hass: HomeAssistant, fake_client, freezer
) -> None:
    entry = await _setup(hass)
    hass.data[DOMAIN][entry.entry_id].client._session_id = "expired"

    with patch.object(fake_client, "async_login", _failing_login(TimeTreeInvalidCredentials(), [])):
        await _next_interval(hass, freezer)
    assert len(_reauth_flows(hass)) == 1


async def test_polling_continues_when_the_renewed_session_is_refused(
    hass: HomeAssistant, fake_client, freezer
) -> None:
    entry = await _setup(hass)
    account = hass.data[DOMAIN][entry.entry_id]
    coordinators = account.coordinators.values()

    account.client._session_id = "expired"
    with patch.object(fake_client, "async_login", return_value="refused"):
        await _next_interval(hass, freezer)
    assert not any(c.last_update_success for c in coordinators)
    # the last known events stay visible in the meantime
    assert all(c.data.count == 1 and c.data.window for c in coordinators)

    cursors: list[int | None] = []
    sync = fake_client.async_sync_all_events

    async def _recording_sync(self, calendar_id: int, since: int | None):
        cursors.append(since)
        return await sync(self, calendar_id, since)

    with patch.object(fake_client, "async_sync_all_events", _recording_sync):
        await _next_interval(hass, freezer)
        assert all(c.last_update_success for c in coordinators)
        assert set(cursors) == {None}  # full sync with the new session
        cursors.clear()
        await _next_interval(hass, freezer)
        assert set(cursors) == {1}  # incremental again
    assert fake_client.login_calls == 1  # the second login is what helped
    assert _reauth_flows(hass) == []


async def test_one_refused_calendar_does_not_cause_endless_logins(
    hass: HomeAssistant, fake_client, freezer
) -> None:
    entry = await _setup(hass)
    coordinators = hass.data[DOMAIN][entry.entry_id].coordinators
    sync = fake_client.async_sync_all_events

    async def _sync(self, calendar_id: int, since: int | None):
        if calendar_id == 7:
            raise TimeTreeSessionExpired("HTTP 403")
        return await sync(self, calendar_id, since)

    with patch.object(fake_client, "async_sync_all_events", _sync):
        for _ in range(8):
            await _next_interval(hass, freezer)
            assert coordinators[42].last_update_success
            assert not coordinators[7].last_update_success
    # 8 polls, but pauses of 15, 30, 60, 120 … minutes between the logins
    assert fake_client.login_calls == 4

    await _next_interval(hass, freezer)  # access is back: no login needed
    assert coordinators[7].last_update_success
    assert fake_client.login_calls == 4


async def test_refusal_pause_is_capped_and_recovers(hass: HomeAssistant, freezer) -> None:
    state = LoginState()
    for _ in range(6):
        state.record_refusal(7)  # e.g. parallel requests: one refusal
    freezer.tick(timedelta(minutes=15))
    assert state.may_login(7)
    for _ in range(50):
        state.record_refusal(7)
        assert not state.may_login(7)
        freezer.tick(timedelta(hours=6))
        assert state.may_login(7)
    state.record_refusal(7)
    freezer.tick(timedelta(hours=5, minutes=59))
    assert not state.may_login(7)
    assert state.may_login(42)


async def test_on_demand_requests_respect_the_refusal_pause(hass: HomeAssistant, fake_client) -> None:
    entry = await _setup(hass)
    coordinator = hass.data[DOMAIN][entry.entry_id].coordinators[7]
    fake_client.activity_error = TimeTreeSessionExpired("HTTP 403")
    with pytest.raises(TimeTreeSessionExpired):
        await coordinator.async_get_activity("7-1")
    for number in range(2, 6):
        with pytest.raises(TimeTreeBusy):
            await coordinator.async_get_activity(f"7-{number}")
    assert fake_client.login_calls == 1


@pytest.mark.parametrize("error", [TimeTreeConnectionError("down"), TimeTreeRateLimited()])
async def test_setup_retries_respect_the_login_pause(
    hass: HomeAssistant, fake_client, freezer, error
) -> None:
    entry = _v2_entry(session="expired")
    entry.add_to_hass(hass)
    calls: list[str] = []
    with patch.object(fake_client, "async_login", _failing_login(error, calls)):
        await hass.config_entries.async_setup(entry.entry_id)
        for _ in range(4):
            await hass.async_block_till_done(wait_background_tasks=True)
            freezer.tick(timedelta(seconds=60))
            async_fire_time_changed(hass, dt_util.utcnow())
        await hass.async_block_till_done(wait_background_tasks=True)
        assert entry.state is ConfigEntryState.SETUP_RETRY
        assert len(calls) == 1

    freezer.tick(timedelta(minutes=31))
    async_fire_time_changed(hass, dt_util.utcnow())
    await hass.async_block_till_done(wait_background_tasks=True)
    assert entry.state is ConfigEntryState.LOADED
    assert _reauth_flows(hass) == []


@pytest.mark.parametrize("error", [TimeTreeConnectionError("down"), TimeTreeSessionExpired("HTTP 403")])
async def test_label_failure_after_renewal_keeps_events_and_labels(
    hass: HomeAssistant, fake_client, freezer, error
) -> None:
    entry = await _setup(hass)
    account = hass.data[DOMAIN][entry.entry_id]
    account.client._session_id = "expired"

    async def _labels(self, calendar_id: int):
        raise error

    with patch.object(fake_client, "async_get_labels", _labels):
        await _next_interval(hass, freezer)
    for coordinator in account.coordinators.values():
        assert coordinator.last_update_success
        assert coordinator.data.window and coordinator.data.labels
