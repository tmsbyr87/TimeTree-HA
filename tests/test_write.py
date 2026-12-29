"""Creating and changing events: request bodies and the write client."""

from __future__ import annotations

from datetime import UTC, date, datetime
from zoneinfo import ZoneInfo

import aiohttp
import pytest
from aioresponses import aioresponses

from custom_components.timetree.api import (
    TimeTreeApiChanged,
    TimeTreeClient,
    TimeTreeConnectionError,
    TimeTreeEventNotFound,
    TimeTreeSessionExpired,
    TimeTreeWriteRejected,
    TimeTreeWriteUncertain,
)
from custom_components.timetree.const import API_BASE_URL, WEB_APP_URL
from custom_components.timetree.event import to_ical_event
from custom_components.timetree.people import attendee_keys, people_of_calendar
from custom_components.timetree.write import (
    InvalidEvent,
    create_payload,
    is_recurring,
    update_payload,
)

BERLIN = ZoneInfo("Europe/Berlin")
EVENT = f"{API_BASE_URL}/calendar/42/event"
PAGE = '<html><head><meta name="csrf-token" content="tok&amp;1" /></head></html>'


def _create(**kw):
    base = dict(summary="Zahnarzt", start=date(2027, 1, 5), end=date(2027, 1, 6), tz_name="Europe/Berlin")
    return create_payload(**{**base, **kw})


@pytest.mark.parametrize(
    ("start", "end"),
    [
        (date(2027, 1, 5), date(2027, 1, 6)),
        (date(2027, 3, 27), date(2027, 3, 30)),  # across the DST change
        (datetime(2027, 1, 5, 9, 0, tzinfo=BERLIN), datetime(2027, 1, 5, 10, 30, tzinfo=BERLIN)),
        (datetime(2027, 10, 31, 1, 30, tzinfo=BERLIN), datetime(2027, 10, 31, 4, 0, tzinfo=BERLIN)),
        (datetime(2027, 1, 5, 23, 0, tzinfo=BERLIN), datetime(2027, 1, 6, 1, 0, tzinfo=BERLIN)),
    ],
)
def test_what_is_written_reads_back_unchanged(start, end):
    payload = _create(start=start, end=end, description=" Karte ", location="Praxis")
    event = to_ical_event({**payload, "uuid": "x"})
    assert (event.dtstart, event.dtend) == (start, end)
    assert (event.summary, event.description, event.location) == ("Zahnarzt", "Karte", "Praxis")


def test_naive_times_are_local():
    payload = _create(start=datetime(2027, 7, 1, 9), end=datetime(2027, 7, 1, 10))
    assert payload["start_at"] == datetime(2027, 7, 1, 7, tzinfo=UTC).timestamp() * 1000


@pytest.mark.parametrize(
    ("kw", "key"),
    [
        ({"summary": "  "}, "title_missing"),
        ({"summary": None}, "title_missing"),
        ({"end": date(2027, 1, 5)}, "invalid_times"),
        ({"end": datetime(2027, 1, 6, 1)}, "invalid_times"),
        ({"start": datetime(2027, 1, 5, 9), "end": datetime(2027, 1, 5, 8)}, "invalid_times"),
    ],
)
def test_invalid_events_are_refused(kw, key):
    with pytest.raises(InvalidEvent) as err:
        _create(**kw)
    assert err.value.key == key


def test_recurrence_and_label():
    assert _create(rrule="FREQ=WEEKLY", label_id=3)["recurrences"] == ["RRULE:FREQ=WEEKLY"]
    assert _create(label_id=3)["label_id"] == 3
    assert "label_id" not in _create()


def test_update_contains_only_the_changes():
    assert update_payload({"summary": "Neu"}, "UTC") == {"title": "Neu"}
    assert update_payload({"location": None, "label_id": 4}, "UTC") == {
        "location": "",
        "location_lat": None,
        "location_lon": None,
        "label_id": 4,
    }
    with pytest.raises(InvalidEvent):
        update_payload({"start": date(2027, 1, 1)}, "UTC")


def test_people_and_reminders_of_a_new_event():
    payload = _create(people=["u901", "v5", "u901"], alerts=[30, 0, 30])
    assert payload["attendees"] == [901]
    assert payload["attachment"] == {"virtual_user_attendees": [5]}
    assert payload["alerts"] == [0, 30]
    assert "attachment" not in _create(people=["u901"])
    for bad in ([99_999], [True]):
        with pytest.raises(InvalidEvent) as err:
            _create(alerts=bad)
        assert err.value.key == "invalid_reminder"


def test_changing_people_keeps_the_rest_of_the_attachment():
    raw = {
        "attendees": [901],
        "attachment": {"virtual_user_attendees": [5], "url": "https://x", "checklist": [{"title": "a"}], "ogp": 1},
    }
    assert update_payload({"people": ["u901", "v5"]}, "UTC", raw) == {}
    assert update_payload({"people": ["u902", "v5"]}, "UTC", raw) == {"attendees": [902]}
    assert update_payload({"people": ["u901"]}, "UTC", raw) == {
        "attachment": {"url": "https://x", "checklist": [{"title": "a"}], "virtual_user_attendees": []}
    }
    assert update_payload({"alerts": []}, "UTC", raw) == {"alerts": []}


def test_series_are_recognised():
    assert is_recurring({"recurrences": ["RRULE:FREQ=DAILY"]})
    assert is_recurring({"recurrences": [], "parent_id": "p"})
    assert not is_recurring({"recurrences": [], "recurring_uuid": None, "parent_id": None})


def test_people():
    people = people_of_calendar(
        [
            {"id": 1, "user_id": 901, "name": " Anna "},
            {"id": 2, "user_id": 902, "name": "Weg", "deactivated_at": 5},
            {"id": 3, "user_id": 903, "name": None},
        ],
        [{"id": 901, "name": "Max"}],
    )
    assert people == {"u901": "Anna", "v901": "Max"}
    raw = {"attendees": [901, 901, None], "attachment": {"virtual_user_attendees": [901, {"id": 7}]}}
    assert attendee_keys(raw) == ["u901", "v901", "v7"]
    assert attendee_keys({"attendees": None, "attachment": None}) == []


@pytest.fixture
async def session():
    async with aiohttp.ClientSession() as s:
        yield s


def _calls(m, method, url):
    return [c for (meth, u), calls in m.requests.items() if meth == method and str(u) == url for c in calls]


async def test_create_sends_token_and_session(session):
    with aioresponses() as m:
        m.get(WEB_APP_URL, status=302, headers={"Location": "/calendars"})
        m.get("https://timetreeapp.com/calendars", body=PAGE)
        m.post(EVENT, payload={"event": {"uuid": "new"}}, repeat=True)
        client = TimeTreeClient(session, session_id="s")
        assert (await client.async_create_event(42, {"title": "x"}))["uuid"] == "new"
        await client.async_create_event(42, {"title": "y"})
        sent = _calls(m, "POST", EVENT)
        assert sent[0].kwargs["headers"]["X-CSRF-Token"] == "tok&1"
        assert sent[0].kwargs["headers"]["Cookie"] == "_session_id=s"
        assert len(_calls(m, "GET", WEB_APP_URL)) == 1  # token is reused


async def test_cookie_never_follows_a_redirect_to_another_host(session):
    with aioresponses() as m:
        m.get(WEB_APP_URL, status=302, headers={"Location": "https://evil.example/"})
        m.get("https://evil.example/", body=PAGE)
        with pytest.raises(TimeTreeApiChanged):
            await TimeTreeClient(session, session_id="s").async_create_event(42, {})
        assert not _calls(m, "GET", "https://evil.example/")


async def test_outdated_token_is_replaced_once(session):
    with aioresponses() as m:
        m.get(WEB_APP_URL, body=PAGE, repeat=True)
        m.post(EVENT, status=422, payload={"error": {"code": -1}})
        m.post(EVENT, payload={"event": {"uuid": "new"}})
        assert await TimeTreeClient(session, session_id="s").async_create_event(42, {})
        assert len(_calls(m, "POST", EVENT)) == 2


async def test_token_rejected_twice_means_the_session_is_dead(session):
    with aioresponses() as m:
        m.get(WEB_APP_URL, body=PAGE, repeat=True)
        m.post(EVENT, status=422, payload={"error": {"code": -1}}, repeat=True)
        with pytest.raises(TimeTreeSessionExpired):
            await TimeTreeClient(session, session_id="s").async_create_event(42, {})
        assert len(_calls(m, "POST", EVENT)) == 2


@pytest.mark.parametrize(
    ("answer", "expected"),
    [
        ({"status": 500}, TimeTreeWriteUncertain),
        ({"exception": TimeoutError()}, TimeTreeWriteUncertain),
        ({"exception": aiohttp.ServerDisconnectedError()}, TimeTreeWriteUncertain),
        ({"status": 400, "payload": {"error": {"code": -493}}}, TimeTreeSessionExpired),
        ({"status": 400, "payload": {"error": {"code": -403}}}, TimeTreeEventNotFound),
        ({"status": 422, "payload": {}}, TimeTreeWriteRejected),
        ({"status": 403, "body": "<html>blocked</html>"}, TimeTreeWriteRejected),
    ],
)
async def test_failed_change_is_never_repeated(session, answer, expected):
    with aioresponses() as m:
        m.get(WEB_APP_URL, body=PAGE)
        m.post(EVENT, **answer)
        with pytest.raises(expected) as err:
            await TimeTreeClient(session, session_id="s").async_create_event(42, {})
        assert err.type is expected
        assert len(_calls(m, "POST", EVENT)) == 1


async def test_page_unreachable_is_a_connection_error(session):
    with aioresponses() as m:
        m.get(WEB_APP_URL, exception=TimeoutError())
        with pytest.raises(TimeTreeConnectionError):
            await TimeTreeClient(session, session_id="s").async_create_event(42, {})


async def test_comment(session):
    url = f"{EVENT}/abc/activity"
    with aioresponses() as m:
        m.get(WEB_APP_URL, body=PAGE)
        m.post(url, payload={"event_activity": {"id": "c"}})
        await TimeTreeClient(session, session_id="s").async_add_comment(42, "abc", "c", "Hallo")
        assert _calls(m, "POST", url)[0].kwargs["json"] == {
            "id": "c", "attachment": {"content": "Hallo"}, "silent": False,
        }


async def test_update_and_delete(session):
    url = f"{EVENT}/abc"
    with aioresponses() as m:
        m.get(WEB_APP_URL, body=PAGE)
        m.put(url, payload={"event": {"uuid": "abc"}})
        m.delete(url, status=204)
        client = TimeTreeClient(session, session_id="s")
        assert (await client.async_update_event(42, "abc", {"title": "n"}))["uuid"] == "abc"
        await client.async_delete_event(42, "abc")
