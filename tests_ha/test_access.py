"""A calendar the account can no longer read, and memos."""

from __future__ import annotations

from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er, issue_registry as ir

from custom_components.timetree.const import DOMAIN

from .test_init import _timetree_entities, _v2_entry
from .test_relogin import _next_interval


def _issues(hass: HomeAssistant) -> set[str]:
    return {key[1] for key in ir.async_get(hass).issues if key[0] == DOMAIN}


async def test_lost_calendar_is_reported_and_comes_back(hass: HomeAssistant, fake_client, freezer) -> None:
    entry = _v2_entry()
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    coordinators = hass.data[DOMAIN][entry.entry_id].coordinators

    fake_client.gone = {7}
    await _next_interval(hass, freezer)
    assert _issues(hass) == set()  # one odd answer is not enough
    await _next_interval(hass, freezer)
    assert _issues(hass) == {"no_access_7"}
    assert coordinators[42].last_update_success
    assert coordinators[7].data.count == 1  # known events stay
    assert fake_client.login_calls == 0

    fake_client.gone = set()
    await _next_interval(hass, freezer)
    assert _issues(hass) == set()


async def test_lost_calendar_does_not_block_the_others_at_startup(
    hass: HomeAssistant, fake_client, freezer
) -> None:
    fake_client.gone = {7}
    entry = _v2_entry()
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    ids = _timetree_entities(hass)
    assert hass.states.get(ids["timetree_42"]).state != "unavailable"
    assert hass.states.get(ids["timetree_7"]).state == "unavailable"

    fake_client.gone = set()
    await _next_interval(hass, freezer)
    assert hass.states.get(ids["timetree_7"]).state != "unavailable"


async def test_setup_is_retried_when_every_calendar_is_gone(hass: HomeAssistant, fake_client) -> None:
    fake_client.gone = {7, 42}
    entry = _v2_entry()
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.state is ConfigEntryState.SETUP_RETRY


async def test_memos_view(hass: HomeAssistant, fake_client, hass_client) -> None:
    entry = _v2_entry()
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    store = hass.data[DOMAIN][entry.entry_id].coordinators[42].data
    store.put({"uuid": "m", "category": 2, "title": "Shopping", "label_id": 3, "start_at": 0, "end_at": 0})
    client = await hass_client()
    answer = await client.get(f"/api/timetree/memos/{_timetree_entities(hass)['timetree_42']}")
    assert answer.status == 200
    memo = (await answer.json())[0]
    assert (memo["title"], memo["label"]["name"], memo["checklist"]) == ("Shopping", "Kids", [])
    assert (await client.get("/api/timetree/memos/calendar.nope")).status == 404
    ids = {e.unique_id: e.entity_id for e in er.async_get(hass).entities.values() if e.platform == DOMAIN}
    store.put({"uuid": "n", "category": 2, "title": "Other", "label_id": 9, "start_at": 0, "end_at": 0})
    answer = await client.get(f"/api/timetree/memos/{ids['timetree_42_label_3']}")
    assert [m["title"] for m in await answer.json()] == ["Shopping"]  # a label calendar shows its own
