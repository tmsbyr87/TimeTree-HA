"""Async client for the (unofficial) TimeTree web API.

This module deliberately has no Home Assistant imports so it can be unit-tested
in isolation. Endpoints and headers follow the behaviour of the TimeTree web
app as documented by the eoleedi/TimeTree-Exporter project.
"""

from __future__ import annotations

import logging
import re
import uuid
from dataclasses import dataclass
from typing import Any
from html import unescape
from urllib.parse import quote, urljoin, urlsplit

import aiohttp

from .const import (
    API_BASE_URL,
    API_V2_BASE_URL,
    API_ERROR_CALENDAR_NOT_FOUND,
    API_ERROR_CSRF_REJECTED,
    API_ERROR_INVALID_CREDENTIALS,
    API_ERROR_RATE_LIMITED,
    API_ERROR_RECORD_NOT_FOUND,
    API_ERROR_SESSION_REJECTED,
    API_USER_AGENT,
    SESSION_COOKIE,
    WEB_APP_URL,
)

_LOGGER = logging.getLogger(__name__)

_TIMEOUT = aiohttp.ClientTimeout(total=30)


class TimeTreeError(Exception):
    """Base error for the TimeTree client."""


class TimeTreeConnectionError(TimeTreeError):
    """Network-level failure or unexpected server response."""


class TimeTreeAuthError(TimeTreeError):
    """Login failed for a reason other than wrong credentials."""


class TimeTreeInvalidCredentials(TimeTreeAuthError):
    """E-mail or password rejected."""


class TimeTreeRateLimited(TimeTreeAuthError):
    """Login attempts are being rate limited."""


class TimeTreeSessionExpired(TimeTreeError):
    """The stored session cookie is no longer accepted."""


class TimeTreeBusy(TimeTreeError):
    """An on-demand request was refused locally to protect the TimeTree account."""


class TimeTreeCalendarGone(TimeTreeConnectionError):
    """The calendar was deleted, or the account is no longer a member."""


class TimeTreeWriteRejected(TimeTreeError):
    """TimeTree refused to save a change. Nothing was changed."""


class TimeTreeEventNotFound(TimeTreeWriteRejected):
    """The event to change does not exist (any more)."""


class TimeTreeWriteUncertain(TimeTreeError):
    """The answer to a change got lost: it may or may not have been saved.

    Never repeat the request automatically – that could create the event twice.
    """


class _CsrfRejected(TimeTreeError):
    """The page token is missing or outdated; nothing was changed."""


class TimeTreeApiChanged(TimeTreeError):
    """TimeTree answered 200 but with a structure this client does not know.

    The web API is unofficial; this is the signal that TimeTree changed it.
    """


@dataclass(frozen=True, slots=True)
class TimeTreeCalendarInfo:
    """Minimal description of a calendar the account has access to."""

    calendar_id: int
    name: str


@dataclass(frozen=True, slots=True)
class TimeTreeLabel:
    """A colour label defined in a TimeTree calendar."""

    label_id: int
    name: str
    color: str  # "#rrggbb"


_HEX_COLOR = re.compile(r"^#?([0-9a-fA-F]{6})$")
_FALLBACK_COLOR = "#9e9e9e"


def _color_to_hex(value: Any) -> str:
    """Normalise a TimeTree colour to a strict ``#rrggbb`` string.

    Colours end up in CSS on the dashboard, so anything that is not a plain
    6-digit hex value is replaced by a neutral grey (no CSS injection).
    """
    if isinstance(value, bool):
        return _FALLBACK_COLOR
    if isinstance(value, int):
        return f"#{value & 0xFFFFFF:06x}"
    if isinstance(value, str):
        match = _HEX_COLOR.match(value.strip())
        if match:
            return f"#{match.group(1).lower()}"
    return _FALLBACK_COLOR


@dataclass(frozen=True, slots=True)
class SyncResult:
    """One page of the incremental event sync."""

    events: list[dict[str, Any]]
    since: int
    has_more: bool


class TimeTreeClient:
    """Thin async wrapper around the TimeTree web endpoints."""

    def __init__(
        self,
        session: aiohttp.ClientSession,
        session_id: str | None = None,
    ) -> None:
        self._session = session
        self._session_id = session_id
        # (session it belongs to, token)
        self._csrf: tuple[str, str] | None = None

    @property
    def session_id(self) -> str | None:
        """Return the current session cookie value."""
        return self._session_id

    def _headers(self) -> dict[str, str]:
        return {
            "Content-Type": "application/json",
            "X-Timetreea": API_USER_AGENT,
        }

    def _auth_headers(self) -> dict[str, str]:
        """Headers for authenticated calls.

        The session cookie is sent as an explicit header instead of going
        through a cookie jar, so it never lands in a jar shared with other
        integrations and two TimeTree accounts can never mix sessions.
        """
        headers = self._headers()
        if self._session_id is not None:
            headers["Cookie"] = f"{SESSION_COOKIE}={self._session_id}"
        return headers

    async def async_login(self, email: str, password: str) -> str:
        """Log in and store the returned session cookie.

        Returns the session id. Raises TimeTreeInvalidCredentials,
        TimeTreeRateLimited, TimeTreeAuthError or TimeTreeConnectionError.
        """
        payload = {
            "uid": email,
            "password": password,
            "uuid": uuid.uuid4().hex,
        }
        try:
            async with self._session.put(
                f"{API_BASE_URL}/auth/email/signin",
                json=payload,
                headers=self._headers(),
                timeout=_TIMEOUT,
            ) as resp:
                if resp.status != 200:
                    code = await _extract_error_code(resp)
                    _LOGGER.debug("TimeTree login failed: HTTP %s code %s", resp.status, code)
                    if code == API_ERROR_INVALID_CREDENTIALS:
                        raise TimeTreeInvalidCredentials
                    if code == API_ERROR_RATE_LIMITED or resp.status == 429:
                        raise TimeTreeRateLimited
                    if resp.status == 401:
                        raise TimeTreeInvalidCredentials
                    if resp.status >= 500:
                        # an outage says nothing about the credentials
                        raise TimeTreeConnectionError(f"HTTP {resp.status} for login")
                    raise TimeTreeAuthError(f"HTTP {resp.status}")
                cookie = resp.cookies.get(SESSION_COOKIE)
        except (aiohttp.ClientError, TimeoutError) as err:
            raise TimeTreeConnectionError(str(err) or type(err).__name__) from err

        if cookie is None or not cookie.value:
            raise TimeTreeAuthError("Login response carried no session cookie")

        self._session_id = cookie.value
        return self._session_id

    async def _get_json(self, path: str, base: str = API_BASE_URL) -> dict[str, Any]:
        """GET a JSON endpoint using the stored session cookie."""
        if self._session_id is None:
            raise TimeTreeSessionExpired("No session available")
        try:
            async with self._session.get(
                f"{base}{path}",
                headers=self._auth_headers(),
                timeout=_TIMEOUT,
            ) as resp:
                if resp.status != 200:
                    code = await _extract_error_code(resp)
                    # TimeTree reports a dead session as HTTP 400 with its own code
                    if resp.status in (401, 403) or code == API_ERROR_SESSION_REJECTED:
                        raise TimeTreeSessionExpired(f"HTTP {resp.status} code {code}")
                    if code == API_ERROR_CALENDAR_NOT_FOUND:
                        raise TimeTreeCalendarGone("no access to this calendar (any more)")
                    # Deliberately no response body: it could contain calendar
                    # content and would end up in logs / repair issues.
                    raise TimeTreeConnectionError(f"HTTP {resp.status} for {path.split('?')[0]}")
                return await resp.json(content_type=None)
        except (aiohttp.ClientError, TimeoutError) as err:
            raise TimeTreeConnectionError(str(err) or type(err).__name__) from err

    async def async_list_calendars(self) -> list[TimeTreeCalendarInfo]:
        """Return all calendars visible to the logged-in account."""
        data = await self._get_json("/calendars?since=0")
        if not isinstance(data, dict) or not isinstance(data.get("calendars"), list):
            raise TimeTreeApiChanged("calendars: expected an object with a 'calendars' list")
        result: list[TimeTreeCalendarInfo] = []
        for cal in data["calendars"]:
            if not isinstance(cal, dict):
                continue
            cal_id = cal.get("id")
            if cal_id is None or cal.get("deactivated_at") is not None:
                continue  # left or deleted calendars stay in TimeTree's list
            result.append(
                TimeTreeCalendarInfo(
                    calendar_id=int(cal_id),
                    name=str(cal.get("name") or f"Calendar {cal_id}"),
                )
            )
        return result

    async def async_get_labels(self, calendar_id: int) -> dict[int, TimeTreeLabel]:
        """Return the calendar's colour labels keyed by label id.

        Raises like every other request; the caller keeps the labels it
        already knows, because events sync fine without them.
        """
        data = await self._get_json(f"/calendar/{calendar_id}/labels")
        if not isinstance(data, dict):
            return {}
        result: dict[int, TimeTreeLabel] = {}
        for raw in data.get("calendar_labels") or data.get("labels") or []:
            label_id = raw.get("id")
            if label_id is None:
                continue
            try:
                key = int(label_id)
            except (TypeError, ValueError):
                continue
            result[key] = TimeTreeLabel(
                label_id=key,
                name=str(raw.get("name") or f"Label {key}").strip(),
                color=_color_to_hex(raw.get("color")),
            )
        return result

    async def async_get_activities(self, calendar_id: int, event_uuid: str) -> list[dict[str, Any]]:
        """Raw activity feed (comments and change history) of one event."""
        data = await self._get_json(
            f"/calendar/{calendar_id}/event/{quote(event_uuid, safe='')}/activities?since=0"
        )
        if not isinstance(data, dict) or not isinstance(data.get("event_activities"), list):
            raise TimeTreeApiChanged("activities: expected an object with an 'event_activities' list")
        return [a for a in data["event_activities"] if isinstance(a, dict)]

    async def async_get_members(self, calendar_id: int) -> list[dict[str, Any]]:
        """Raw member list of a calendar (for comment author names); [] on errors."""
        try:
            data = await self._get_json(f"/calendars/{calendar_id}/users", base=API_V2_BASE_URL)
        except TimeTreeSessionExpired:
            raise
        except TimeTreeConnectionError as err:
            _LOGGER.debug("TimeTree members unavailable for %s: %s", calendar_id, err)
            return []
        users = data.get("calendar_users") if isinstance(data, dict) else None
        return [u for u in users if isinstance(u, dict)] if isinstance(users, list) else []

    async def async_get_virtual_members(self, calendar_id: int) -> list[dict[str, Any]]:
        """Raw list of members without an account (children, pets …)."""
        data = await self._get_json(f"/calendars/{calendar_id}/virtual_users")
        users = data.get("calendar_virtual_users") if isinstance(data, dict) else None
        return [u for u in users if isinstance(u, dict)] if isinstance(users, list) else []

    # ---- writing ----

    async def _async_csrf_token(self) -> str:
        """Token that authorises write requests, read from the web app's page."""
        if self._session_id is None:
            raise TimeTreeSessionExpired("No session available")
        if self._csrf and self._csrf[0] == self._session_id:
            return self._csrf[1]
        session_id = self._session_id
        url = WEB_APP_URL
        host = urlsplit(url).netloc
        headers = {"Cookie": f"{SESSION_COOKIE}={session_id}"}
        try:
            for _ in range(4):
                # Redirects are followed by hand: the cookie never leaves the host.
                async with self._session.get(
                    url, headers=headers, timeout=_TIMEOUT, allow_redirects=False
                ) as resp:
                    if resp.status in (301, 302, 303, 307, 308):
                        target = urlsplit(urljoin(url, resp.headers.get("Location", "")))
                        if target.scheme != "https" or target.netloc != host:
                            break
                        url = target.geturl()
                        continue
                    if resp.status != 200:
                        raise TimeTreeConnectionError(f"HTTP {resp.status} for the web app")
                    match = _CSRF_RE.search(await resp.text())
                    if match:
                        self._csrf = (session_id, unescape(match.group(1)))
                        return self._csrf[1]
                    break
        except (aiohttp.ClientError, TimeoutError) as err:
            raise TimeTreeConnectionError(str(err) or type(err).__name__) from err
        raise TimeTreeApiChanged("web app: no csrf token found")

    async def _write(self, method: str, path: str, payload: dict[str, Any] | None) -> Any:
        """Send one change. Repeats only what TimeTree has verifiably not executed."""
        for attempt in (1, 2):
            token = await self._async_csrf_token()
            try:
                return await self._write_once(method, path, payload, token)
            except _CsrfRejected as err:
                self._csrf = None
                if attempt == 2:
                    # a fresh token is refused as well: it was issued to a visitor
                    raise TimeTreeSessionExpired("page token not accepted") from err
        raise AssertionError("unreachable")  # pragma: no cover

    async def _write_once(
        self, method: str, path: str, payload: dict[str, Any] | None, token: str
    ) -> Any:
        try:
            async with self._session.request(
                method,
                f"{API_BASE_URL}{path}",
                json=payload,
                headers={**self._auth_headers(), "X-CSRF-Token": token},
                timeout=_TIMEOUT,
                allow_redirects=False,
            ) as resp:
                if 200 <= resp.status < 300:
                    try:
                        return await resp.json(content_type=None)
                    except ValueError:
                        return None  # saved, but nothing readable in the answer
                code = await _extract_error_code(resp)
                status = resp.status
        except aiohttp.ClientConnectorError as err:
            raise TimeTreeConnectionError(str(err)) from err  # never reached TimeTree
        except (aiohttp.ClientError, TimeoutError) as err:
            raise TimeTreeWriteUncertain(type(err).__name__) from err
        if status >= 500:
            raise TimeTreeWriteUncertain(f"HTTP {status}")
        if code == API_ERROR_CSRF_REJECTED:
            raise _CsrfRejected(f"HTTP {status}")
        if status == 401 or code == API_ERROR_SESSION_REJECTED:
            raise TimeTreeSessionExpired(f"HTTP {status} code {code}")
        if code == API_ERROR_RECORD_NOT_FOUND:
            raise TimeTreeEventNotFound(f"HTTP {status} code {code}")
        raise TimeTreeWriteRejected(f"HTTP {status} code {code}")

    async def async_create_event(self, calendar_id: int, payload: dict[str, Any]) -> dict[str, Any] | None:
        """Create an event; returns it as stored by TimeTree (None if unreadable)."""
        return _event_of(await self._write("POST", f"/calendar/{calendar_id}/event", payload))

    async def async_update_event(
        self, calendar_id: int, event_uuid: str, payload: dict[str, Any]
    ) -> dict[str, Any] | None:
        """Change the given fields of an event."""
        path = f"/calendar/{calendar_id}/event/{quote(event_uuid, safe='')}"
        return _event_of(await self._write("PUT", path, payload))

    async def async_delete_event(self, calendar_id: int, event_uuid: str) -> None:
        """Delete an event."""
        await self._write("DELETE", f"/calendar/{calendar_id}/event/{quote(event_uuid, safe='')}", None)

    async def async_add_comment(
        self, calendar_id: int, event_uuid: str, comment_id: str, content: str
    ) -> None:
        """Post a comment. ``comment_id`` is chosen by the caller (32 hex digits)."""
        path = f"/calendar/{calendar_id}/event/{quote(event_uuid, safe='')}/activity"
        body = {"id": comment_id, "attachment": {"content": content}, "silent": False}
        await self._write("POST", path, body)

    async def async_sync_events(self, calendar_id: int, since: int | None) -> SyncResult:
        """Fetch one page of the event sync feed.

        ``since=None`` performs a full sync; afterwards pass the returned
        ``since`` cursor to receive only changes.
        """
        path = f"/calendar/{calendar_id}/events/sync"
        if since is not None:
            path = f"{path}?since={since}"
        data = await self._get_json(path)
        if not isinstance(data, dict) or not isinstance(data.get("events"), list):
            raise TimeTreeApiChanged("events/sync: expected an object with an 'events' list")
        try:
            cursor = int(data.get("since") or 0)
        except (TypeError, ValueError) as err:
            raise TimeTreeApiChanged("events/sync: 'since' is not a number") from err
        return SyncResult(
            events=[ev for ev in data["events"] if isinstance(ev, dict)],
            since=cursor,
            has_more=bool(data.get("chunk")),
        )

    async def async_sync_all_events(
        self, calendar_id: int, since: int | None
    ) -> SyncResult:
        """Follow ``chunk`` pages until the feed is exhausted."""
        page = await self.async_sync_events(calendar_id, since)
        events = list(page.events)
        cursor = page.since
        guard = 0
        while page.has_more and guard < 100:
            page = await self.async_sync_events(calendar_id, cursor)
            events.extend(page.events)
            cursor = page.since
            guard += 1
        return SyncResult(events=events, since=cursor, has_more=False)


_CSRF_RE = re.compile(r"""<meta\s+name=["']csrf-token["']\s+content=["']([^"']+)["']""", re.IGNORECASE)


def _event_of(data: Any) -> dict[str, Any] | None:
    event = data.get("event") if isinstance(data, dict) else None
    return event if isinstance(event, dict) and event.get("uuid") else None


async def _extract_error_code(resp: aiohttp.ClientResponse) -> int | None:
    """Pull the numeric TimeTree error code out of a failed response."""
    try:
        body = await resp.json(content_type=None)
    except (aiohttp.ContentTypeError, ValueError):
        return None
    if not isinstance(body, dict):
        return None
    error = body.get("error")
    if isinstance(error, dict):
        code = error.get("code")
        return int(code) if isinstance(code, int) else None
    return None
