"""Build the request bodies for creating and changing TimeTree events.

No Home Assistant imports. The counterpart of ``event.py``: Home Assistant
speaks iCalendar (exclusive end dates), TimeTree wants epoch milliseconds and
an *inclusive* last day for all-day events, stored as midnight UTC.
"""

from __future__ import annotations

from datetime import UTC, date, datetime, time, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from .const import EVENT_CATEGORY_NORMAL


class InvalidEvent(ValueError):
    """The event cannot be written; ``key`` names the translated reason."""

    def __init__(self, key: str) -> None:
        super().__init__(key)
        self.key = key


def _ms(value: datetime) -> int:
    return round(value.timestamp() * 1000)


def _times(start: date | datetime, end: date | datetime, tz_name: str) -> dict[str, Any]:
    timed = isinstance(start, datetime)
    if timed != isinstance(end, datetime):
        raise InvalidEvent("invalid_times")
    if timed:
        tz = ZoneInfo(tz_name)
        start = start if start.tzinfo else start.replace(tzinfo=tz)
        end = end if end.tzinfo else end.replace(tzinfo=tz)
        if end < start:
            raise InvalidEvent("invalid_times")
        return {
            "all_day": False,
            "start_at": _ms(start),
            "start_timezone": tz_name,
            "end_at": _ms(end),
            "end_timezone": tz_name,
        }
    last_day = end - timedelta(days=1)
    if last_day < start:
        raise InvalidEvent("invalid_times")
    return {
        "all_day": True,
        "start_at": _ms(datetime.combine(start, time.min, tzinfo=UTC)),
        "start_timezone": "UTC",
        "end_at": _ms(datetime.combine(last_day, time.min, tzinfo=UTC)),
        "end_timezone": "UTC",
    }


def _title(value: str | None) -> str:
    title = (value or "").strip()
    if not title:
        raise InvalidEvent("title_missing")
    return title


def _rrule_lines(rrule: str | None) -> list[str]:
    value = (rrule or "").strip()
    if not value:
        return []
    return [value if value.upper().startswith("RRULE:") else f"RRULE:{value}"]


def create_payload(
    *,
    summary: str | None,
    start: date | datetime,
    end: date | datetime,
    tz_name: str,
    label_id: int | None = None,
    description: str | None = None,
    location: str | None = None,
    rrule: str | None = None,
) -> dict[str, Any]:
    """Body for a new event."""
    payload: dict[str, Any] = {
        "title": _title(summary),
        **_times(start, end, tz_name),
        "category": EVENT_CATEGORY_NORMAL,
        "note": (description or "").strip(),
        "location": (location or "").strip(),
        "url": "",
        "attendees": [],
        "alerts": [],
        "file_uuids": [],
        "recurrences": _rrule_lines(rrule),
    }
    if label_id is not None:
        payload["label_id"] = label_id
    return payload


def update_payload(changes: dict[str, Any], tz_name: str) -> dict[str, Any]:
    """Body for changing an event: only the fields present in ``changes``."""
    payload: dict[str, Any] = {}
    if "summary" in changes:
        payload["title"] = _title(changes["summary"])
    if "start" in changes or "end" in changes:
        if "start" not in changes or "end" not in changes:
            raise InvalidEvent("invalid_times")
        payload.update(_times(changes["start"], changes["end"], tz_name))
    if "description" in changes:
        payload["note"] = (changes["description"] or "").strip()
    if "location" in changes:
        payload["location"] = (changes["location"] or "").strip()
        # the old pin would point the map to the previous place
        payload["location_lat"] = payload["location_lon"] = None
    if changes.get("label_id") is not None:
        payload["label_id"] = changes["label_id"]
    return payload


def is_recurring(raw: dict[str, Any]) -> bool:
    """Part of a series – changing it would affect other days as well."""
    return bool(raw.get("recurrences") or raw.get("recurring_uuid") or raw.get("parent_id"))
