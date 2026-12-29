"""Creating, changing and deleting events (opt-in)."""

from __future__ import annotations

from datetime import timedelta
from unittest.mock import patch

import pytest

from homeassistant.core import Context, HomeAssistant
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError, Unauthorized
from homeassistant.helpers import entity_registry as er
from homeassistant.util import dt as dt_util

from custom_components.timetree.api import (
    SyncResult,
    TimeTreeConnectionError,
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


async def test_dialog_sends_only_what_was_changed(hass: HomeAssistant, fake_client, hass_ws_client) -> None:
    """Older dialogs do not know the location; it must survive a rename."""
    coordinator, entity_id = await _setup(hass)
    shown = coordinator.data.shown("42-1")
    event = {"summary": "Renamed", "dtstart": shown.dtstart.isoformat(), "dtend": shown.dtend.isoformat()}
    ws = await hass_ws_client(hass)
    message = {"type": "calendar/event/update", "entity_id": entity_id, "uid": "42-1"}
    await ws.send_json_auto_id({**message, "event": event})
    assert (await ws.receive_json())["success"]
    assert fake_client.writes == [("update", 42, "42-1", {"title": "Renamed"})]
    await ws.send_json_auto_id({**message, "event": {**event, "summary": "Event 42", "location": ""}})
    assert (await ws.receive_json())["success"]
    assert fake_client.writes[-1][3]["location"] == ""


async def test_lost_answer_is_resolved_by_looking(hass: HomeAssistant, fake_client) -> None:
    """The event was saved, only the answer got lost: no error, no second event."""
    coordinator, entity_id = await _setup(hass)
    fake_client.write_error = TimeTreeWriteUncertain("TimeoutError")
    sync = fake_client.async_sync_all_events

    async def _sync(self, calendar_id, since):
        result = await sync(self, calendar_id, since)
        saved = [{**w[2], "uuid": "saved", "type": 0} for w in fake_client.writes if w[1] == calendar_id]
        return SyncResult(result.events + saved, result.since, False)

    with patch.object(fake_client, "async_sync_all_events", _sync):
        answer = await hass.services.async_call(
            DOMAIN,
            "create_event",
            {"entity_id": entity_id, "summary": "Once", **_times()},
            blocking=True,
            return_response=True,
        )
    assert answer == {"uid": "saved"}
    assert len(fake_client.writes) == 1
    assert [i.summary for i in coordinator.data.window].count("Once") == 1


async def test_showing_a_change_never_fails_the_change(hass: HomeAssistant, fake_client) -> None:
    coordinator, entity_id = await _setup(hass)
    with patch.object(coordinator.store, "build_window", side_effect=RuntimeError("boom")):
        await hass.services.async_call(
            DOMAIN, "create_event", {"entity_id": entity_id, "summary": "x", **_times()}, blocking=True
        )
    assert len(fake_client.writes) == 1


async def test_label_calendar_reaches_only_its_own_events(hass: HomeAssistant, fake_client) -> None:
    fake_client.labels = {3: TimeTreeLabel(3, "Kids", "#3b9aa5"), 4: TimeTreeLabel(4, "Work", "#111111")}
    await _setup(hass)
    registry = er.async_get(hass)
    ids = {e.unique_id: e.entity_id for e in registry.entities.values() if e.platform == DOMAIN}
    for entity, key in (
        (ids["timetree_42_label_4"], "unknown_event"),
        (ids["timetree_42_events_today"], "not_a_timetree_calendar"),
    ):
        with pytest.raises(ServiceValidationError) as err:
            await hass.services.async_call(
                DOMAIN, "delete_event", {"entity_id": entity, "uid": "42-1"}, blocking=True
            )
        assert err.value.translation_key == key
    assert fake_client.writes == []
    own = {"entity_id": ids["timetree_42_label_3"], "uid": "42-1"}
    await hass.services.async_call(DOMAIN, "delete_event", own, blocking=True)
    assert len(fake_client.writes) == 1


async def test_names_survive_a_failed_member_request(hass: HomeAssistant, fake_client) -> None:
    coordinator, _ = await _setup(hass)
    people = dict(coordinator.data.people)
    assert people == {"u901": "Anna", "v5": "Max"}
    coordinator._people_at = None
    with patch.object(fake_client, "async_get_members", return_value=[]):
        await coordinator.async_refresh()
    assert coordinator.data.people == people
    assert coordinator._people_at is None  # asked again with the next sync


async def test_people_and_reminders(hass: HomeAssistant, fake_client) -> None:
    coordinator, entity_id = await _setup(hass)
    data = {"entity_id": entity_id, "summary": "x", "people": ["anna", "v5"], "reminders": [30], **_times()}
    await hass.services.async_call(DOMAIN, "create_event", data, blocking=True)
    payload = fake_client.writes[0][2]
    assert (payload["attendees"], payload["alerts"]) == ([901], [30])
    assert payload["attachment"] == {"virtual_user_attendees": [5]}

    # 777 is a former member. Meanwhile, in the app, someone ticked the checklist
    # and 902 joined: only what was chosen here may change.
    def event(attendees, checked):
        return {
            **coordinator.data.raw("42-1"),
            "attendees": attendees,
            "attachment": {"virtual_user_attendees": [5], "checklist": [{"title": "a", "checked": checked}]},
        }

    coordinator.data._raw["42-1"] = event([901, 777], False)
    fresh = SyncResult([event([901, 777, 902], True)], 2, False)
    with (
        patch.object(coordinator, "async_request_refresh"),
        patch.object(fake_client, "async_sync_all_events", return_value=fresh),
    ):
        await hass.services.async_call(
            DOMAIN, "update_event", {"entity_id": entity_id, "uid": "42-1", "people": []}, blocking=True
        )
    assert fake_client.writes[-1][3] == {
        "attendees": [777, 902],
        "attachment": {"checklist": [{"title": "a", "checked": True}], "virtual_user_attendees": []},
    }
    # Bob (v5) joined by a sync while the card's form showed nobody but Anna
    coordinator.data._raw["42-1"] = joined = {**event([901], False), "attachment": {"virtual_user_attendees": [5]}}
    change = {"entity_id": entity_id, "uid": "42-1", "people": [], "people_before": ["u901"]}
    with (
        patch.object(coordinator, "async_request_refresh"),
        patch.object(fake_client, "async_sync_all_events", return_value=SyncResult([joined], 3, False)),
    ):
        await hass.services.async_call(DOMAIN, "update_event", change, blocking=True)
    assert fake_client.writes[-1][3] == {"attendees": []}
    count = len(fake_client.writes)
    with (
        patch.object(fake_client, "async_sync_all_events", side_effect=TimeTreeConnectionError("x")),
        pytest.raises(HomeAssistantError),
    ):
        await hass.services.async_call(
            DOMAIN, "update_event", {"entity_id": entity_id, "uid": "42-1", "people": ["Anna"]}, blocking=True
        )
    assert len(fake_client.writes) == count
    with pytest.raises(ServiceValidationError) as err:
        await hass.services.async_call(DOMAIN, "create_event", {**data, "people": ["Nobody"]}, blocking=True)
    assert err.value.translation_key == "unknown_person"


async def test_comment(hass: HomeAssistant, fake_client) -> None:
    coordinator, entity_id = await _setup(hass)
    data = {"entity_id": entity_id, "uid": "42-1"}
    assert len(await coordinator.async_get_comments("42-1")) == 1
    coordinator.data._raw["42-1"]["recurrences"] = ["RRULE:FREQ=WEEKLY"]  # allowed for series, too
    await hass.services.async_call(DOMAIN, "add_comment", {**data, "comment": " Hi "}, blocking=True)
    assert fake_client.writes == [("comment", 42, "42-1", "Hi")]
    assert [c["content"] for c in await coordinator.async_get_comments("42-1")][-1] == "Hi"
    for bad in ("  ", "x" * 4001):
        with pytest.raises(ServiceValidationError):
            await hass.services.async_call(DOMAIN, "add_comment", {**data, "comment": bad}, blocking=True)


async def test_comment_with_lost_answer(hass: HomeAssistant, fake_client) -> None:
    _, entity_id = await _setup(hass)
    data = {"entity_id": entity_id, "uid": "42-1", "comment": "Hi"}
    fake_client.write_error = TimeTreeWriteUncertain("x")
    await hass.services.async_call(DOMAIN, "add_comment", data, blocking=True)  # found, so it was saved
    assert len(fake_client.writes) == 1
    with (
        patch.object(fake_client, "async_get_activities", return_value=[]),
        pytest.raises(HomeAssistantError) as err,
    ):
        await hass.services.async_call(DOMAIN, "add_comment", data, blocking=True)
    assert err.value.translation_key == "write_uncertain"


async def test_comment_is_off_by_default(hass: HomeAssistant, fake_client) -> None:
    _, entity_id = await _setup(hass, allow=False)
    with pytest.raises(ServiceValidationError):
        await hass.services.async_call(
            DOMAIN, "add_comment", {"entity_id": entity_id, "uid": "42-1", "comment": "x"}, blocking=True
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
