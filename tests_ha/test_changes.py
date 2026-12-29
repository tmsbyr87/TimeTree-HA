"""Creating, changing and deleting events (opt-in)."""

from __future__ import annotations

from datetime import timedelta
from unittest.mock import patch

import pytest

from homeassistant.core import Context, HomeAssistant
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError, Unauthorized
from homeassistant.util import dt as dt_util

from custom_components.timetree.api import (
    TimeTreeLabel,
    TimeTreeWriteRejected,
    TimeTreeWriteUncertain,
)
from custom_components.timetree.const import DOMAIN

from .test_init import _timetree_entities, _v2_entry


async def _setup(hass: HomeAssistant, allow: bool = True):
    entry = _v2_entry()
    entry.add_to_hass(hass)
    hass.config_entries.async_update_entry(entry, options={**entry.options, "allow_changes": allow})
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return hass.data[DOMAIN][entry.entry_id].coordinators[42], _timetree_entities(hass)["timetree_42"]


def _tomorrow(hour: int):
    return (dt_util.now() + timedelta(days=1)).replace(hour=hour, minute=0, second=0, microsecond=0)


def _times() -> dict:
    return {"start_date_time": _tomorrow(9).isoformat(), "end_date_time": _tomorrow(10).isoformat()}


async def test_create_with_label_is_visible_at_once(hass: HomeAssistant, fake_client) -> None:
    fake_client.labels = {3: TimeTreeLabel(3, "Kids", "#3b9aa5"), 4: TimeTreeLabel(4, "Work", "#111111")}
    coordinator, entity_id = await _setup(hass)
    answer = await hass.services.async_call(
        DOMAIN,
        "create_event",
        {"entity_id": entity_id, "summary": "Football", "label": "work", **_times()},
        blocking=True,
        return_response=True,
    )
    assert answer == {"uid": "new-1"}
    kind, calendar_id, payload = fake_client.writes[0]
    assert (kind, calendar_id, payload["title"], payload["label_id"]) == ("create", 42, "Football", 4)
    assert "Football" in [i.summary for i in coordinator.data.window]
    assert coordinator.data.people_of("new-1") == [{"id": "u901", "name": "Anna"}]


async def test_core_action_uses_the_first_label(hass: HomeAssistant, fake_client) -> None:
    _, entity_id = await _setup(hass)
    await hass.services.async_call(
        "calendar",
        "create_event",
        {"entity_id": entity_id, "summary": "Trip", "start_date": "2027-02-01", "end_date": "2027-02-03"},
        blocking=True,
    )
    payload = fake_client.writes[0][2]
    assert payload["all_day"] and payload["label_id"] == 3
    assert payload["end_at"] - payload["start_at"] == 86_400_000  # inclusive last day


async def test_update_and_delete(hass: HomeAssistant, fake_client) -> None:
    coordinator, entity_id = await _setup(hass)
    data = {"entity_id": entity_id, "uid": "42-1"}
    # the fake calendar never changes, so keep the sync that follows a change away
    with patch.object(coordinator, "async_request_refresh") as refresh:
        await hass.services.async_call(DOMAIN, "update_event", {**data, "summary": "Renamed"}, blocking=True)
        await hass.async_block_till_done(wait_background_tasks=True)
    refresh.assert_awaited_once()
    assert fake_client.writes[-1] == ("update", 42, "42-1", {"title": "Renamed"})
    assert [i.summary for i in coordinator.data.window] == ["Renamed"]
    with patch.object(coordinator, "async_request_refresh"):
        await hass.services.async_call(DOMAIN, "delete_event", data, blocking=True)
    assert fake_client.writes[-1] == ("delete", 42, "42-1")
    assert coordinator.data.window == []


async def test_everything_is_off_by_default(hass: HomeAssistant, fake_client) -> None:
    _, entity_id = await _setup(hass, allow=False)
    assert not hass.states.get(entity_id).attributes.get("supported_features")
    for service, extra in (
        ("create_event", {"summary": "x", **_times()}),
        ("update_event", {"uid": "42-1", "summary": "x"}),
        ("delete_event", {"uid": "42-1"}),
    ):
        with pytest.raises(ServiceValidationError) as err:
            await hass.services.async_call(DOMAIN, service, {"entity_id": entity_id, **extra}, blocking=True)
        assert err.value.translation_key == "changes_disabled"
    assert fake_client.writes == []


async def test_series_and_foreign_events_are_refused(hass: HomeAssistant, fake_client) -> None:
    coordinator, entity_id = await _setup(hass)
    coordinator.data._raw["42-1"]["recurrences"] = ["RRULE:FREQ=WEEKLY"]
    for uid, key in (("42-1", "recurring_event"), ("7-1", "unknown_event"), ("../x", "unknown_event")):
        with pytest.raises(ServiceValidationError) as err:
            await hass.services.async_call(
                DOMAIN, "delete_event", {"entity_id": entity_id, "uid": uid}, blocking=True
            )
        assert err.value.translation_key == key
    assert fake_client.writes == []


async def test_bad_input_is_explained(hass: HomeAssistant, fake_client) -> None:
    _, entity_id = await _setup(hass)
    for data, key in (
        ({"summary": " ", **_times()}, "title_missing"),
        ({"summary": "x"}, "invalid_times"),
        ({"summary": "x", "start_date": "2027-01-01"}, "invalid_times"),
        ({"summary": "x", "label": "nope", **_times()}, "unknown_label"),
    ):
        with pytest.raises(ServiceValidationError) as err:
            await hass.services.async_call(
                DOMAIN, "create_event", {"entity_id": entity_id, **data}, blocking=True
            )
        assert err.value.translation_key == key


@pytest.mark.parametrize(
    ("error", "key"),
    [(TimeTreeWriteUncertain("x"), "write_uncertain"), (TimeTreeWriteRejected("x"), "write_rejected")],
)
async def test_failures_are_reported_and_not_repeated(hass: HomeAssistant, fake_client, error, key) -> None:
    _, entity_id = await _setup(hass)
    fake_client.write_error = error
    with pytest.raises(HomeAssistantError) as err:
        await hass.services.async_call(
            DOMAIN, "create_event", {"entity_id": entity_id, "summary": "x", **_times()}, blocking=True
        )
    assert err.value.translation_key == key
    assert len(fake_client.writes) == 1


async def test_expired_session_is_renewed_before_writing(hass: HomeAssistant, fake_client) -> None:
    coordinator, entity_id = await _setup(hass)
    coordinator._client._session_id = "expired"
    await hass.services.async_call(DOMAIN, "delete_event", {"entity_id": entity_id, "uid": "42-1"}, blocking=True)
    assert fake_client.login_calls == 1
    assert len(fake_client.writes) == 1


async def test_users_without_control_permission_are_refused(
    hass: HomeAssistant, fake_client, hass_read_only_user
) -> None:
    _, entity_id = await _setup(hass)
    with pytest.raises(Unauthorized):
        await hass.services.async_call(
            DOMAIN,
            "delete_event",
            {"entity_id": entity_id, "uid": "42-1"},
            blocking=True,
            context=Context(user_id=hass_read_only_user.id),
        )
    assert fake_client.writes == []


async def test_calendar_dialog(hass: HomeAssistant, fake_client, hass_ws_client) -> None:
    _, entity_id = await _setup(hass)
    ws = await hass_ws_client(hass)
    event = {"summary": "Dialog", "dtstart": _tomorrow(9).isoformat(), "dtend": _tomorrow(10).isoformat()}
    await ws.send_json_auto_id({"type": "calendar/event/create", "entity_id": entity_id, "event": event})
    assert (await ws.receive_json())["success"]
    await ws.send_json_auto_id(
        {"type": "calendar/event/update", "entity_id": entity_id, "uid": "42-1", "event": event}
    )
    assert (await ws.receive_json())["success"]
    await ws.send_json_auto_id({"type": "calendar/event/delete", "entity_id": entity_id, "uid": "new-1"})
    await ws.receive_json()
    assert [w[0] for w in fake_client.writes][:2] == ["create", "update"]
