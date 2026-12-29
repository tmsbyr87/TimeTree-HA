"""In-memory event store with incremental-sync merge semantics.

No Home Assistant imports. The coordinator feeds raw sync pages in; the
calendar entity reads a fully built ``ical.Calendar`` out.
"""

from __future__ import annotations

import logging
from datetime import datetime, tzinfo
from typing import Any

from ical.calendar import Calendar
from ical.event import Event
from ical.timeline import Timeline

from .api import TimeTreeLabel
from .const import EVENT_CATEGORY_MEMO
from .event import birthday_as_event, is_birthday, is_deleted, to_ical_event
from .people import attendee_keys
from .write import is_recurring

_LOGGER = logging.getLogger(__name__)


def _number(value: Any) -> float:
    return value if isinstance(value, (int, float)) and not isinstance(value, bool) else 0


class EventStore:
    """Keep the latest known raw event per uuid and expose an ical Calendar."""

    def __init__(self, *, birthdays: bool = False) -> None:
        self._birthdays = birthdays
        # Counts changes: a timeline that was being built in a worker thread
        # when the events changed must not be cached.
        self._version = 0
        self._raw: dict[str, dict[str, Any]] = {}
        self._cursor: int | None = None
        self._calendar: Calendar | None = None
        # Expanded timelines are expensive to build (every recurrence gets
        # unrolled); cache them per timezone until the next merge.
        self._timelines: dict[str, Timeline] = {}
        # ``ical`` timelines are lazy: every iteration re-expands all series.
        # The coordinator therefore materialises a bounded window once, off the
        # event loop, and the entity's ``event`` property only reads this list.
        self._window: list[Event] = []
        self._labels: dict[int, TimeTreeLabel] = {}
        self._people: dict[str, str] = {}

    @property
    def labels(self) -> dict[int, TimeTreeLabel]:
        """Colour labels of the calendar, keyed by label id."""
        return self._labels

    def set_labels(self, labels: dict[int, TimeTreeLabel]) -> None:
        """Replace the known labels (does not invalidate the event window)."""
        self._labels = dict(labels)

    @property
    def people(self) -> dict[str, str]:
        """Active members of the calendar, ``{key: name}``."""
        return self._people

    def set_people(self, people: dict[str, str]) -> None:
        if self._birthdays and people != self._people:
            self._invalidate()  # birthdays are titled with these names
        self._people = dict(people)

    def people_of(self, uid: str) -> list[dict[str, str]]:
        """Known people taking part in an event."""
        keys = attendee_keys(self._raw.get(uid) or {})
        return [{"id": k, "name": self._people[k]} for k in keys if k in self._people]

    def is_recurring(self, uid: str) -> bool:
        """Whether an event belongs to a series."""
        return is_recurring(self._raw.get(uid) or {})

    def put(self, raw: dict[str, Any]) -> None:
        """Take over one event that was just saved; the sync cursor stays."""
        if self._cursor is not None:
            self.merge([raw], self._cursor)

    def discard(self, uid: str) -> None:
        """Forget one event that was just deleted."""
        if self._raw.pop(uid, None) is not None:
            self._invalidate()

    def _invalidate(self) -> None:
        self._version += 1
        self._calendar = None
        self._timelines = {}

    def shown(self, uid: str) -> Event | None:
        """The event as Home Assistant shows it."""
        raw = self._raw.get(uid)
        return to_ical_event(raw) if raw else None

    def raw(self, uid: str) -> dict[str, Any] | None:
        """The event as TimeTree delivered it."""
        return self._raw.get(uid)

    def uids(self) -> set[str]:
        return set(self._raw)

    def label_id_of(self, uid: str) -> int | None:
        """Return the raw TimeTree label id attached to an event uid."""
        raw = self._raw.get(uid)
        if not raw:
            return None
        value = raw.get("label_id")
        try:
            return int(value) if value is not None else None
        except (TypeError, ValueError):
            return None

    def label_of(self, uid: str) -> TimeTreeLabel | None:
        """Return the label object for an event uid, if any."""
        label_id = self.label_id_of(uid)
        return self._labels.get(label_id) if label_id is not None else None

    def has(self, uid: str) -> bool:
        """Whether an event with this uid is part of the calendar."""
        return uid in self._raw

    def media_count_of(self, uid: str) -> int:
        """Number of photos/media TimeTree reports for an event (0 if unknown)."""
        raw = self._raw.get(uid)
        value = raw.get("media_content_count") if raw else None
        return value if isinstance(value, int) and not isinstance(value, bool) and value > 0 else 0

    def uids_with_media(self, limit: int = 3) -> list[str]:
        """Some event uids that carry media (for debugging new TimeTree features)."""
        return [uid for uid in self._raw if self.media_count_of(uid)][:limit]

    def alerts_of(self, uid: str) -> list[int]:
        """TimeTree reminders of an event as minutes before its start."""
        raw = self._raw.get(uid)
        alerts = raw.get("alerts") if raw else None
        if not isinstance(alerts, list):
            return []
        result: list[int] = []
        for value in alerts:
            if isinstance(value, bool) or not isinstance(value, (int, float)):
                continue
            minutes = int(value)
            # sanity bound: one year either way
            if -525_600 <= minutes <= 525_600 and minutes not in result:
                result.append(minutes)
        return result

    def memos(self, limit: int = 50) -> list[dict[str, Any]]:
        """TimeTree memos: pinned ones first, then the most recently changed."""
        found = [r for r in list(self._raw.values()) if r.get("category") == EVENT_CATEGORY_MEMO]
        found.sort(key=lambda r: (bool(r.get("pinned_at")), _number(r.get("updated_at"))), reverse=True)
        result = []
        for raw in found[:limit]:
            attachment = raw.get("attachment")
            checklist = attachment.get("checklist") if isinstance(attachment, dict) else None
            result.append(
                {
                    "uid": str(raw["uuid"]),
                    "title": str(raw.get("title") or "").strip(),
                    "note": str(raw.get("note") or "").strip(),
                    "label_id": self.label_id_of(raw["uuid"]),
                    "pinned": bool(raw.get("pinned_at")),
                    "checklist": [
                        {"title": str(i.get("title") or ""), "checked": bool(i.get("checked"))}
                        for i in (checklist if isinstance(checklist, list) else [])
                        if isinstance(i, dict)
                    ],
                }
            )
        return result

    @property
    def memo_count(self) -> int:
        return sum(r.get("category") == EVENT_CATEGORY_MEMO for r in self._raw.values())

    def raw_events(self) -> list[dict[str, Any]]:
        """Copies of the stored raw payloads (for diagnostics)."""
        return [dict(raw) for raw in self._raw.values()]

    @property
    def cursor(self) -> int | None:
        """Sync cursor to pass as ``since`` on the next fetch."""
        return self._cursor

    @property
    def count(self) -> int:
        """Number of live (non-deleted) events held."""
        return len(self._raw)

    def reset(self) -> None:
        """Drop everything; the next merge must be a full sync."""
        self._raw.clear()
        self._cursor = None
        self._invalidate()
        self._window = []

    def replace(self, events: list[dict[str, Any]], cursor: int) -> None:
        """Swap in the result of a full sync.

        Unlike :meth:`reset` the old window stays readable until the next
        :meth:`build_window`, so the entity does not go blank in between.
        """
        self._raw.clear()
        self.merge(events, cursor)

    def merge(self, events: list[dict[str, Any]], cursor: int) -> None:
        """Apply one sync result: upsert live events, drop deleted ones."""
        for raw in events:
            uid = raw.get("uuid")
            if not uid:
                continue
            if is_deleted(raw):
                self._raw.pop(uid, None)
            else:
                self._raw[uid] = raw
        self._cursor = cursor
        self._invalidate()

    def timeline(self, tz: tzinfo) -> Timeline:
        """Return a cached, recurrence-expanded timeline in the given timezone."""
        key = str(tz)
        timeline = self._timelines.get(key)
        if timeline is None:
            version = self._version
            timeline = self.calendar().timeline_tz(tz)
            if version == self._version:
                self._timelines[key] = timeline
        return timeline

    def build_window(self, tz: tzinfo, start: datetime, end: datetime) -> list[Event]:
        """Materialise all occurrences between ``start`` and ``end`` (CPU-bound).

        Call this from an executor thread. The result is kept until the next
        merge/reset and served by :pyattr:`window`.
        """
        self._window = list(self.timeline(tz).overlapping(start, end))
        return self._window

    @property
    def window(self) -> list[Event]:
        """Occurrences from the last :meth:`build_window`, sorted by start."""
        return self._window

    def calendar(self) -> Calendar:
        """Return (and cache) an ical Calendar built from the stored events."""
        cal = self._calendar
        if cal is None:
            version = self._version
            people = self._people
            cal = Calendar()
            # a snapshot: this runs in a worker thread while changes may arrive
            for uid, raw in list(self._raw.items()):
                if self._birthdays and is_birthday(raw):
                    named = birthday_as_event(raw, people)
                    if named is None:
                        continue
                    raw = named
                # Hard boundary: one malformed payload must never take the
                # whole calendar (and with it the HA entity) down.
                try:
                    ev = to_ical_event(raw)
                except Exception as err:  # noqa: BLE001 – deliberately broad
                    # no event content at WARNING – logs end up in bug reports
                    _LOGGER.warning("Skipping TimeTree event %s: %s", uid, err)
                    _LOGGER.debug("Skipped event %s had title %r", uid, raw.get("title"))
                    continue
                if ev is not None:
                    cal.events.append(ev)
            if version == self._version:
                self._calendar = cal
        return cal
