"""Data update coordinator for TimeTree."""

from __future__ import annotations

import asyncio
import logging
import re
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timedelta

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ConfigEntryAuthFailed
import aiohttp

from homeassistant.helpers.aiohttp_client import async_create_clientsession
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed
from homeassistant.util import dt as dt_util

from homeassistant.helpers import entity_registry as er, issue_registry as ir
from homeassistant.helpers.debounce import Debouncer
from homeassistant.helpers.event import async_track_time_change

from .api import (
    TimeTreeApiChanged,
    TimeTreeAuthError,
    TimeTreeBusy,
    TimeTreeCalendarGone,
    TimeTreeClient,
    TimeTreeConnectionError,
    TimeTreeError,
    TimeTreeInvalidCredentials,
    TimeTreeRateLimited,
    TimeTreeSessionExpired,
    TimeTreeWriteUncertain,
)
from .const import (
    CONF_ALLOW_CHANGES,
    CONF_BIRTHDAYS,
    CONF_EMAIL,
    CONF_PASSWORD,
    CONF_SCAN_INTERVAL,
    CONF_SESSION_ID,
    DEFAULT_SCAN_INTERVAL_MINUTES,
    DOMAIN,
    EVENT_REMINDER,
)
from .comments import comments_from_activities, member_names
from .insights import describe, due_reminders
from .people import people_of_calendar
from .store import EventStore

_LOGGER = logging.getLogger(__name__)

# How far the pre-expanded occurrence window reaches. The entity's "next
# event" is looked up in this window only; async_get_events still expands
# any range on demand.
WINDOW_PAST = timedelta(days=1)
WINDOW_FUTURE = timedelta(days=90)

_SESSION_KEY = f"{DOMAIN}_http_session"

# After this many consecutive "unexpected structure" answers we assume TimeTree
# changed its web API and raise a repair issue (one blip is not enough).
API_CHANGE_THRESHOLD = 3
REFRESH_COOLDOWN = timedelta(seconds=30)
COMMENT_CACHE = timedelta(minutes=1)
COMMENT_FAILURE_CACHE = timedelta(seconds=30)
COMMENT_CACHE_SIZE = 200
MEMBER_CACHE = timedelta(hours=1)
# Upstream budget for on-demand requests (comments) per account and minute,
# and how long an on-demand re-login waits after a failed one.
ON_DEMAND_BUDGET = 30
ON_DEMAND_WINDOW = timedelta(minutes=1)
RELOGIN_COOLDOWN = timedelta(minutes=5)
# Pause between logins after one failed for a temporary reason (outage, timeout)
# or because TimeTree limits logins. Applies to all calendars of the account.
LOGIN_RETRY_DELAY = timedelta(minutes=5)
RATE_LIMIT_DELAY = timedelta(minutes=30)
# A calendar TimeTree refuses even right after a login is still polled as usual,
# but causes further logins less and less often: a hiccup recovers quickly, a
# calendar the account lost access to does not flood the login endpoint.
REFUSED_LOGIN_DELAY = timedelta(minutes=15)  # doubles with every refusal ...
REFUSED_LOGIN_DELAY_MAX = timedelta(hours=6)  # ... up to this
_LOGIN_STATE_KEY = f"{DOMAIN}_login_state"
MAX_HINTS = 100
_HINT_RE = re.compile(r"^[a-z][a-z0-9_]{0,39}$")
ISSUE_API_CHANGED = "api_changed"
ISSUE_NO_ACCESS = "no_access"
# Answers in a row that a calendar is gone before the user is told.
NO_ACCESS_THRESHOLD = 2
ISSUE_TRACKER_URL = "https://github.com/tmsbyr87/TimeTree-HA/issues"


def async_get_timetree_session(hass: HomeAssistant) -> aiohttp.ClientSession:
    """Return a TimeTree-only HTTP session without a cookie jar.

    Home Assistant's shared session keeps one cookie jar for every
    integration; TimeTree's session cookie must not live there. This session
    stores no cookies at all – the client sends its cookie explicitly – and is
    closed automatically when Home Assistant stops.
    """
    session = hass.data.get(_SESSION_KEY)
    if session is None or session.closed:
        session = async_create_clientsession(hass, cookie_jar=aiohttp.DummyCookieJar())
        hass.data[_SESSION_KEY] = session
    return session


@dataclass(slots=True)
class LoginState:
    """Login pauses of one config entry.

    Kept outside the account object, which is recreated on every setup retry.
    """

    blocked_until: datetime | None = None
    # calendar id -> (number of refusals in a row, no login before)
    refused: dict[int, tuple[int, datetime]] = field(default_factory=dict)

    def may_login(self, calendar_id: int) -> bool:
        """Whether this calendar may cause a login right now."""
        refused = self.refused.get(calendar_id)
        return refused is None or dt_util.utcnow() >= refused[1]

    def record_refusal(self, calendar_id: int) -> None:
        """TimeTree refused this calendar although the login just succeeded."""
        if not self.may_login(calendar_id):
            return  # parallel requests hit by the same refusal count once
        count = self.refused.get(calendar_id, (0, None))[0] + 1
        # the exponent is capped, the delay reaches its maximum long before
        delay = min(REFUSED_LOGIN_DELAY * 2 ** min(count - 1, 10), REFUSED_LOGIN_DELAY_MAX)
        self.refused[calendar_id] = (count, dt_util.utcnow() + delay)


class TimeTreeAccount:
    """One TimeTree login shared by all calendars of a config entry.

    Every calendar has its own coordinator, but they share one client and
    therefore one session cookie. When the session dies, the first calendar
    to notice logs in again; the others simply reuse the new cookie.
    """

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        self.hass = hass
        self.entry = entry
        self.client = TimeTreeClient(
            async_get_timetree_session(hass),
            session_id=entry.data.get(CONF_SESSION_ID),
        )
        self.coordinators: dict[int, TimeTreeCoordinator] = {}
        # Entry data changes on every session renewal; only option changes
        # (calendar selection, interval) should reload the entry.
        self.options_snapshot = dict(entry.options)
        self._login_lock = asyncio.Lock()
        self._budget_window: datetime | None = None
        self._budget_used = 0
        self._relogin_failed_at: datetime | None = None
        self.login_state: LoginState = hass.data.setdefault(_LOGIN_STATE_KEY, {}).setdefault(
            entry.entry_id, LoginState()
        )

    def spend_budget(self) -> None:
        """Count one on-demand upstream request; raise TimeTreeBusy when exhausted."""
        now = dt_util.utcnow()
        if self._budget_window is None or now - self._budget_window >= ON_DEMAND_WINDOW:
            self._budget_window, self._budget_used = now, 0
        if self._budget_used >= ON_DEMAND_BUDGET:
            raise TimeTreeBusy("on-demand budget exhausted")
        self._budget_used += 1

    async def async_relogin_on_demand(self, failed_session_id: str | None) -> None:
        """Re-login triggered by a dashboard request – with a cooldown after failures.

        Scheduled syncs renew the session anyway; a dashboard must not be able
        to hammer TimeTree's login endpoint.
        """
        now = dt_util.utcnow()
        if self._relogin_failed_at and now - self._relogin_failed_at < RELOGIN_COOLDOWN:
            raise TimeTreeBusy("re-login cooling down")
        try:
            await self.async_relogin(failed_session_id)
        except Exception:
            self._relogin_failed_at = now
            raise
        self._relogin_failed_at = None

    def async_start_clock(self) -> None:
        """Tick every minute: fire due reminders and refresh time-based sensors."""
        self.entry.async_on_unload(
            async_track_time_change(self.hass, self._async_tick, second=0)
        )

    async def _async_tick(self, now: datetime) -> None:
        for coordinator in self.coordinators.values():
            coordinator.async_tick(dt_util.as_local(now))

    async def async_relogin(self, failed_session_id: str | None) -> None:
        """Log in again unless another calendar already renewed the session.

        Only rejected credentials raise ConfigEntryAuthFailed: Home Assistant
        stops polling after it until the user signs in again. Everything else
        (outage, rate limit, unexpected answer) raises UpdateFailed, so the
        next scheduled sync simply tries again.
        """
        async with self._login_lock:
            if self.client.session_id and self.client.session_id != failed_session_id:
                return
            now = dt_util.utcnow()
            blocked_until = self.login_state.blocked_until
            if blocked_until and now < blocked_until:
                raise UpdateFailed("TimeTree re-login is paused after a recent failure")
            entry = self.entry
            try:
                session_id = await self.client.async_login(
                    entry.data[CONF_EMAIL], entry.data[CONF_PASSWORD]
                )
            except TimeTreeInvalidCredentials as err:
                raise ConfigEntryAuthFailed("TimeTree re-login rejected") from err
            except (TimeTreeAuthError, TimeTreeConnectionError) as err:
                rate_limited = isinstance(err, TimeTreeRateLimited)
                self.login_state.blocked_until = now + (
                    RATE_LIMIT_DELAY if rate_limited else LOGIN_RETRY_DELAY
                )
                reason = str(err) or type(err).__name__
                raise UpdateFailed(f"TimeTree re-login failed: {reason}") from err
            self.login_state.blocked_until = None
            self.hass.config_entries.async_update_entry(
                entry, data={**entry.data, CONF_SESSION_ID: session_id}
            )
            _LOGGER.info("TimeTree session renewed")


class TimeTreeCoordinator(DataUpdateCoordinator[EventStore]):
    """Fetch one TimeTree calendar's events incrementally."""

    config_entry: ConfigEntry

    def __init__(
        self,
        hass: HomeAssistant,
        entry: ConfigEntry,
        account: TimeTreeAccount,
        calendar_id: int,
        calendar_name: str,
    ) -> None:
        minutes = entry.options.get(CONF_SCAN_INTERVAL, DEFAULT_SCAN_INTERVAL_MINUTES)
        super().__init__(
            hass,
            _LOGGER,
            name=f"{DOMAIN}_{calendar_id}",
            update_interval=timedelta(minutes=minutes),
            config_entry=entry,
            # Manual refreshes (card button, homeassistant.update_entity) are
            # bundled: TimeTree is asked at most every REFRESH_COOLDOWN.
            request_refresh_debouncer=Debouncer(
                hass, _LOGGER, cooldown=REFRESH_COOLDOWN.total_seconds(), immediate=True
            ),
        )
        self._account = account
        self.last_sync: datetime | None = None
        self._client = account.client
        self._calendar_id = int(calendar_id)
        self.calendar_name = calendar_name
        self.store = EventStore(birthdays=bool(entry.options.get(CONF_BIRTHDAYS, False)))
        self._window_lock = asyncio.Lock()
        self._full_sync_due = False
        self._people_at: datetime | None = None
        self.changes_allowed: bool = bool(entry.options.get(CONF_ALLOW_CHANGES, False))
        self.api_change_streak = 0
        self.no_access_streak = 0
        self.last_error_kind: str | None = None
        # Reminders due before setup are not replayed after a restart.
        self._last_tick = dt_util.now()
        self._fired: dict[tuple[str, str, int], datetime] = {}
        # Comments are fetched on demand (detail dialog) and cached briefly.
        self._members: dict[str, str] = {}
        self._members_at: datetime | None = None
        self._comments: dict[str, tuple[datetime, dict | None]] = {}
        self._pending: dict[str, asyncio.Task] = {}
        # Field names (never values) seen in on-demand answers, for diagnostics.
        self.shape_hints: dict[str, set[str]] = {}

    def _hint(self, key: str, items: list[dict]) -> None:
        bucket = self.shape_hints.setdefault(key, set())
        for item in items[:50]:
            for k in item:
                # plain field names only – never data that happens to be used as a key
                if len(bucket) < MAX_HINTS and isinstance(k, str) and _HINT_RE.match(k):
                    bucket.add(k)

    async def _async_with_session(self, call):
        """Run an on-demand API call, renewing the session once if needed."""
        used_session = self._client.session_id
        try:
            return await call()
        except TimeTreeSessionExpired:
            login_state = self._account.login_state
            if not login_state.may_login(self._calendar_id):
                raise TimeTreeBusy("calendar refused recently") from None
            await self._account.async_relogin_on_demand(used_session)
            try:
                return await call()
            except TimeTreeSessionExpired:
                login_state.record_refusal(self._calendar_id)
                raise

    def _cache_put(self, uid: str, at: datetime, comments: list[dict] | None) -> None:
        self._comments.pop(uid, None)
        self._comments[uid] = (at, comments)
        while len(self._comments) > COMMENT_CACHE_SIZE:
            self._comments.pop(next(iter(self._comments)))  # evict the oldest entry

    async def async_get_comments(self, uid: str) -> list[dict]:
        """Comments of one event (see :meth:`async_get_activity`)."""
        return (await self.async_get_activity(uid))["comments"]

    async def async_get_activity(self, uid: str) -> dict:
        """Comments (and media candidates) of one event of this calendar.

        Protects the shared TimeTree account against request floods from the
        dashboard: answers are cached, failures are cached briefly, parallel
        requests for the same event share one upstream call, and the account
        has an upstream budget (``TimeTreeBusy`` when exceeded).
        """
        now = dt_util.utcnow()
        cached = self._comments.get(uid)
        if cached:
            at, comments = cached
            if comments is not None and now - at < COMMENT_CACHE:
                return comments
            if comments is None and now - at < COMMENT_FAILURE_CACHE:
                raise TimeTreeBusy("recent failure")
        pending = self._pending.get(uid)
        if pending is None:
            pending = self.hass.async_create_task(self._async_fetch_comments(uid))
            self._pending[uid] = pending
            pending.add_done_callback(lambda _: self._pending.pop(uid, None))
        return await asyncio.shield(pending)

    async def _async_fetch_comments(self, uid: str) -> dict:
        now = dt_util.utcnow()
        try:
            if self._members_at is None or now - self._members_at > MEMBER_CACHE:
                self._account.spend_budget()
                members = await self._async_with_session(
                    lambda: self._client.async_get_members(self._calendar_id)
                )
                self._hint("member_keys", members)
                self._members = member_names(members)
                self._members_at = now
            self._account.spend_budget()
            activities = await self._async_with_session(
                lambda: self._client.async_get_activities(self._calendar_id, uid)
            )
        except TimeTreeBusy:
            raise
        except Exception:
            self._cache_put(uid, now, None)
            raise
        self._hint("activity_keys", activities)
        self._hint(
            "activity_attachment_keys",
            [a["attachment"] for a in activities if isinstance(a.get("attachment"), dict)],
        )
        # Photo URLs are deliberately not passed on: their format is not
        # documented and they may be signed links that would end up in
        # automation traces. Events report their photo count instead.
        result = {"comments": comments_from_activities(activities, self._members)}
        self._cache_put(uid, now, result)
        return result

    # ---- changes ----

    async def async_create_event(self, payload: dict) -> str | None:
        """Create an event in TimeTree and show it right away."""
        self._account.spend_budget()
        before = self.store.uids()
        try:
            raw = await self._async_with_session(
                lambda: self._client.async_create_event(self._calendar_id, payload)
            )
        except TimeTreeWriteUncertain:
            # The answer got lost. Look instead of asking the user to try again,
            # which could create the event twice.
            await self.async_refresh()
            for uid in self.store.uids() - before:
                if _matches(self.store.raw(uid), payload, ("title", "start_at", "end_at", "all_day")):
                    return uid
            raise
        await self._async_show_change(raw)
        return str(raw["uuid"]) if raw else None

    async def async_update_event(self, uid: str, payload: dict) -> None:
        """Change an event in TimeTree and show the result right away."""
        self._account.spend_budget()
        try:
            raw = await self._async_with_session(
                lambda: self._client.async_update_event(self._calendar_id, uid, payload)
            )
        except TimeTreeWriteUncertain:
            await self.async_refresh()
            if self.last_update_success and _matches(self.store.raw(uid), payload, tuple(payload)):
                return
            raise
        await self._async_show_change(raw)

    async def async_delete_event(self, uid: str) -> None:
        """Delete an event in TimeTree and hide it right away."""
        self._account.spend_budget()
        try:
            await self._async_with_session(
                lambda: self._client.async_delete_event(self._calendar_id, uid)
            )
        except TimeTreeWriteUncertain:
            await self.async_refresh()
            if self.last_update_success and not self.store.has(uid):
                return
            raise
        self.store.discard(uid)
        await self._async_show_change(None)

    async def async_add_comment(self, uid: str, content: str) -> None:
        """Post a comment on an event."""
        self._account.spend_budget()
        comment_id = uuid.uuid4().hex
        try:
            await self._async_with_session(
                lambda: self._client.async_add_comment(self._calendar_id, uid, comment_id, content)
            )
        except TimeTreeWriteUncertain as err:
            # The answer got lost: look for the comment instead of posting it twice.
            try:
                self._account.spend_budget()
                activities = await self._client.async_get_activities(self._calendar_id, uid)
            except TimeTreeError:
                raise err from None
            if not any(str(a.get("id")) == comment_id for a in activities):
                raise
        finally:
            # a request that started before must not bring the old list back
            if pending := self._pending.get(uid):
                await asyncio.wait([pending])
            self._comments.pop(uid, None)

    async def _async_show_change(self, raw: dict | None) -> None:
        """Show a saved change now; the sync that follows makes it authoritative."""
        # Only a complete event may replace the known one.
        if raw and "start_at" in raw and "end_at" in raw:
            self.store.put(raw)
        try:
            await self._async_build_window()
            self.async_update_listeners()
        except Exception:  # noqa: BLE001 – the change is saved, showing it can wait for the sync
            _LOGGER.exception("Could not show a saved change right away")
        self.config_entry.async_create_background_task(
            self.hass, self.async_request_refresh(), f"{DOMAIN}_sync_after_change"
        )

    async def _async_build_window(self) -> None:
        """Expand the occurrences around now (CPU-bound, off the event loop)."""
        # One at a time, so that the last one to finish has seen every change.
        async with self._window_lock:
            now = dt_util.now()
            await self.hass.async_add_executor_job(
                self.store.build_window, now.tzinfo, now - WINDOW_PAST, now + WINDOW_FUTURE
            )

    async def _async_refresh_people(self) -> None:
        """Names of the calendar's members, at most once per hour; never fatal."""
        now = dt_util.utcnow()
        if self._people_at and now - self._people_at < MEMBER_CACHE:
            return
        self._people_at = now
        try:
            members = await self._client.async_get_members(self._calendar_id)
            virtual = await self._client.async_get_virtual_members(self._calendar_id)
        except (TimeTreeSessionExpired, TimeTreeConnectionError) as err:
            _LOGGER.debug("Keeping previous TimeTree members: %s", err)
            return
        if not members:  # every calendar has at least one: the request failed
            self._people_at = None
            return
        self._hint("member_keys", members)
        self._hint("virtual_member_keys", virtual)
        self.store.set_people(people_of_calendar(members, virtual))

    def async_tick(self, now: datetime) -> None:
        """Fire reminders that became due since the last tick, then refresh listeners."""
        previous, self._last_tick = self._last_tick, now
        for reminder in due_reminders(self.store.window, self.store.alerts_of, previous, now):
            if reminder.key in self._fired:
                continue
            self._fired[reminder.key] = reminder.fire_at
            self.hass.bus.async_fire(EVENT_REMINDER, self.reminder_data(reminder))
        cutoff = now - timedelta(days=1)
        self._fired = {k: v for k, v in self._fired.items() if v > cutoff}
        # "today" and "next event" move with the clock, not only with syncs.
        self.async_update_listeners()

    def reminder_data(self, reminder) -> dict:
        """Payload of a ``timetree_reminder`` event."""
        item = reminder.item
        data = describe(item, self._last_tick.tzinfo, self.store.label_of(item.uid))
        registry = er.async_get(self.hass)
        label_id = data.get("label_id")
        data.update(
            entity_id=registry.async_get_entity_id(
                "calendar", DOMAIN, f"{DOMAIN}_{self._calendar_id}"
            ),
            # the label's own calendar entity – lets automations pick labels
            # from a list instead of typing their names
            label_entity_id=(
                registry.async_get_entity_id(
                    "calendar", DOMAIN, f"{DOMAIN}_{self._calendar_id}_label_{label_id}"
                )
                if label_id is not None
                else None
            ),
            calendar_id=self._calendar_id,
            calendar_name=self.calendar_name,
            minutes_before=reminder.minutes_before,
        )
        return data

    def _record_api_change(self, err: TimeTreeApiChanged) -> None:
        self.api_change_streak += 1
        self.last_error_kind = "api_changed"
        if self.api_change_streak == API_CHANGE_THRESHOLD:
            _LOGGER.error("TimeTree answered with an unknown structure %d times: %s", API_CHANGE_THRESHOLD, err)
            ir.async_create_issue(
                self.hass,
                DOMAIN,
                ISSUE_API_CHANGED,
                is_fixable=False,
                is_persistent=False,
                severity=ir.IssueSeverity.ERROR,
                translation_key=ISSUE_API_CHANGED,
                learn_more_url=ISSUE_TRACKER_URL,
            )

    @property
    def _no_access_issue(self) -> str:
        return f"{ISSUE_NO_ACCESS}_{self._calendar_id}"

    def _record_no_access(self) -> None:
        self.last_error_kind = "no_access"
        self.no_access_streak += 1
        if self.no_access_streak == NO_ACCESS_THRESHOLD:
            ir.async_create_issue(
                self.hass,
                DOMAIN,
                self._no_access_issue,
                is_fixable=False,
                is_persistent=False,
                severity=ir.IssueSeverity.WARNING,
                translation_key=ISSUE_NO_ACCESS,
                translation_placeholders={"calendar": self.calendar_name},
            )

    def clear_no_access(self) -> None:
        """Take back the notice about a calendar that is gone."""
        if self.no_access_streak >= NO_ACCESS_THRESHOLD:
            ir.async_delete_issue(self.hass, DOMAIN, self._no_access_issue)
        self.no_access_streak = 0

    def _record_success(self) -> None:
        self.clear_no_access()
        if self.api_change_streak >= API_CHANGE_THRESHOLD:
            ir.async_delete_issue(self.hass, DOMAIN, ISSUE_API_CHANGED)
        self.api_change_streak = 0
        self.last_error_kind = None

    @property
    def calendar_id(self) -> int:
        """TimeTree calendar id this coordinator syncs."""
        return self._calendar_id

    async def _async_update_data(self) -> EventStore:
        """Pull changes since the last cursor; re-login once if the session died."""
        login_state = self._account.login_state
        for attempt in (1, 2):
            used_session = self._client.session_id
            try:
                result = await self._client.async_sync_all_events(
                    self._calendar_id, None if self._full_sync_due else self.store.cursor
                )
            except TimeTreeSessionExpired:
                self.last_error_kind = "auth"
                if attempt == 2:
                    login_state.record_refusal(self._calendar_id)
                    # The login itself was just accepted, so asking for the
                    # password again would not help – retry with the next sync.
                    raise UpdateFailed("TimeTree refused the renewed session")
                if not login_state.may_login(self._calendar_id):
                    raise UpdateFailed("TimeTree refuses access to this calendar")
                _LOGGER.debug("TimeTree session expired, attempting re-login")
                await self._account.async_relogin(used_session)
                # A fresh session means the old cursor may be stale – start over,
                # but keep the known events until the full sync has succeeded.
                self._full_sync_due = True
                continue
            except TimeTreeApiChanged as err:
                self._record_api_change(err)
                raise UpdateFailed(f"TimeTree answered with an unknown structure: {err}") from err
            except TimeTreeCalendarGone as err:
                self._record_no_access()
                raise UpdateFailed("TimeTree calendar is gone or no longer shared") from err
            except TimeTreeConnectionError as err:
                self.last_error_kind = "connection"
                raise UpdateFailed(f"TimeTree unreachable: {err}") from err

            login_state.refused.pop(self._calendar_id, None)
            if self._full_sync_due:
                self.store.replace(result.events, result.since)
                self._full_sync_due = False
            else:
                self.store.merge(result.events, result.since)
            self._record_success()
            self.last_sync = dt_util.utcnow()
            # Labels are cheap (one small GET) and rarely change; refresh
            # them alongside the events so colours and names stay current.
            try:
                self.store.set_labels(await self._client.async_get_labels(self._calendar_id))
            except (TimeTreeSessionExpired, TimeTreeConnectionError) as err:
                _LOGGER.debug("Keeping previous TimeTree labels: %s", err)
            await self._async_refresh_people()
            # Recurrence expansion is CPU-bound and ``ical`` timelines are
            # lazy, so materialise the window here, off the event loop.
            await self._async_build_window()
            if _LOGGER.isEnabledFor(logging.DEBUG):
                _LOGGER.debug("TimeTree events with media (sample): %s", self.store.uids_with_media())
            _LOGGER.debug(
                "TimeTree sync: %d changes, %d events held, %d occurrences in window, cursor %s",
                len(result.events),
                self.store.count,
                len(self.store.window),
                result.since,
            )
            return self.store

        raise UpdateFailed("TimeTree sync gave up")  # pragma: no cover


def _matches(raw: dict | None, payload: dict, keys: tuple[str, ...]) -> bool:
    """Whether TimeTree has stored what we sent (empty and missing are the same)."""

    def same(stored: object, sent: object) -> bool:
        if isinstance(sent, dict):  # an attachment: TimeTree may add fields
            stored = stored if isinstance(stored, dict) else {}
            return all(same(stored.get(k), v) for k, v in sent.items())
        if isinstance(sent, list) and isinstance(stored, list):
            return sorted(map(str, stored)) == sorted(map(str, sent))
        return (stored or None) == (sent or None)

    return raw is not None and all(same(raw.get(k), payload.get(k)) for k in keys)


def label_of_entity(hass: HomeAssistant, entity_id: str) -> int | None:
    """Label id behind a label calendar, None for every other entity."""
    entry = er.async_get(hass).async_get(entity_id)
    _, is_label, label = (str(entry.unique_id) if entry else "").rpartition("_label_")
    return int(label) if is_label and label.isdigit() else None


def coordinator_for_entity(hass: HomeAssistant, entity_id: str) -> TimeTreeCoordinator | None:
    """Coordinator behind a TimeTree calendar entity (incl. label calendars)."""
    entry = er.async_get(hass).async_get(entity_id)
    if entry is None or entry.platform != DOMAIN or not entry.config_entry_id:
        return None
    account: TimeTreeAccount | None = hass.data.get(DOMAIN, {}).get(entry.config_entry_id)
    if account is None:
        return None
    # "timetree_<calendar>" or "timetree_<calendar>_label_<label>" / "_<sensor>"
    try:
        calendar_id = int(str(entry.unique_id).split("_")[1])
    except (IndexError, ValueError):
        return None
    return account.coordinators.get(calendar_id)
