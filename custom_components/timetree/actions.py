"""Creating, changing and deleting TimeTree events from Home Assistant.

Used by the calendar entity (Home Assistant's own calendar dialog and
``calendar.create_event``) and by the ``timetree.*`` actions, which know
TimeTree's labels and serve the dashboard card.
"""

from __future__ import annotations

import logging
from collections.abc import Awaitable
from datetime import date, datetime
from typing import Any

import voluptuous as vol

from homeassistant.auth.permissions.const import POLICY_CONTROL
from homeassistant.core import HomeAssistant, ServiceCall, ServiceResponse, SupportsResponse
from homeassistant.exceptions import (
    ConfigEntryAuthFailed,
    HomeAssistantError,
    ServiceValidationError,
    Unauthorized,
    UnknownUser,
)
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.update_coordinator import UpdateFailed
from homeassistant.util import dt as dt_util

from .api import (
    TimeTreeBusy,
    TimeTreeError,
    TimeTreeEventNotFound,
    TimeTreeWriteRejected,
    TimeTreeWriteUncertain,
)
from .comments import UID_RE
from .const import DOMAIN
from .coordinator import TimeTreeCoordinator, coordinator_for_entity, label_of_entity
from .people import attendee_keys
from .write import InvalidEvent, create_payload, update_payload

_LOGGER = logging.getLogger(__name__)

SERVICE_CREATE = "create_event"
SERVICE_UPDATE = "update_event"
SERVICE_DELETE = "delete_event"
SERVICE_COMMENT = "add_comment"
MAX_COMMENT = 4000

_TIMES = {
    vol.Optional("start_date_time"): cv.datetime,
    vol.Optional("end_date_time"): cv.datetime,
    vol.Optional("start_date"): cv.date,
    vol.Optional("end_date"): cv.date,
}
_TEXTS = {
    vol.Optional("description"): cv.string,
    vol.Optional("location"): cv.string,
    vol.Optional("label"): vol.Any(None, cv.string),
    vol.Optional("people"): vol.All(cv.ensure_list, [cv.string]),
    vol.Optional("reminders"): vol.All(cv.ensure_list, [vol.Coerce(int)]),
}
CREATE_SCHEMA = vol.Schema(
    {vol.Required("entity_id"): cv.entity_id, vol.Required("summary"): cv.string, **_TIMES, **_TEXTS}
)
UPDATE_SCHEMA = vol.Schema(
    {
        vol.Required("entity_id"): cv.entity_id,
        vol.Required("uid"): cv.string,
        vol.Optional("summary"): cv.string,
        **_TIMES,
        **_TEXTS,
        # Sent by the card: who took part when its form was opened. A sync may
        # have brought in others since, who must not be removed.
        vol.Optional("people_before"): vol.All(cv.ensure_list, [cv.string]),
    }
)
COMMENT_SCHEMA = vol.Schema(
    {
        vol.Required("entity_id"): cv.entity_id,
        vol.Required("uid"): cv.string,
        vol.Required("comment"): cv.string,
    }
)
DELETE_SCHEMA = vol.Schema({vol.Required("entity_id"): cv.entity_id, vol.Required("uid"): cv.string})


def _invalid(key: str) -> ServiceValidationError:
    return ServiceValidationError(translation_domain=DOMAIN, translation_key=key)


def _failed(key: str) -> HomeAssistantError:
    return HomeAssistantError(translation_domain=DOMAIN, translation_key=key)


async def _translated[T](call: Awaitable[T]) -> T:
    """Await a change and turn failures into messages people can act on."""
    try:
        return await call
    except TimeTreeWriteUncertain as err:
        _LOGGER.warning("TimeTree did not confirm a change: %s", err)
        raise _failed("write_uncertain") from err
    except TimeTreeEventNotFound as err:
        raise _failed("event_gone") from err
    except TimeTreeWriteRejected as err:
        _LOGGER.warning("TimeTree refused a change: %s", err)
        raise _failed("write_rejected") from err
    except TimeTreeBusy as err:
        raise _failed("busy") from err
    except (TimeTreeError, UpdateFailed, ConfigEntryAuthFailed) as err:
        _LOGGER.debug("TimeTree change failed", exc_info=True)
        raise _failed("unavailable") from err


def _check_event(
    coordinator: TimeTreeCoordinator, uid: str, only_label: int | None, *, series: bool = False
) -> None:
    if (
        not UID_RE.match(uid)
        or not coordinator.data.has(uid)
        # a label calendar only reaches its own events
        or (only_label is not None and coordinator.data.label_id_of(uid) != only_label)
    ):
        raise _invalid("unknown_event")
    if not series and coordinator.data.is_recurring(uid):
        raise _invalid("recurring_event")


def _tz_name(hass: HomeAssistant) -> str:
    return hass.config.time_zone


async def async_create(
    coordinator: TimeTreeCoordinator,
    *,
    summary: str | None,
    start: date | datetime,
    end: date | datetime,
    label_id: int | None = None,
    description: str | None = None,
    location: str | None = None,
    rrule: str | None = None,
    people: list[str] | None = None,
    alerts: list[int] | None = None,
) -> str | None:
    """Create an event and return its uid."""
    if not coordinator.changes_allowed:
        raise _invalid("changes_disabled")
    if label_id is None and coordinator.data.labels:
        label_id = min(coordinator.data.labels)  # what the TimeTree app preselects
    try:
        payload = create_payload(
            summary=summary,
            start=start,
            end=end,
            tz_name=_tz_name(coordinator.hass),
            label_id=label_id,
            description=description,
            location=location,
            rrule=rrule,
            people=people,
            alerts=alerts,
        )
    except InvalidEvent as err:
        raise _invalid(err.key) from err
    return await _translated(coordinator.async_create_event(payload))


async def async_update(
    coordinator: TimeTreeCoordinator,
    uid: str,
    changes: dict[str, Any],
    only_label: int | None = None,
) -> None:
    """Change the given fields of a single (not recurring) event."""
    if not coordinator.changes_allowed:
        raise _invalid("changes_disabled")
    _check_event(coordinator, uid, only_label)
    try:
        payload = update_payload(changes, _tz_name(coordinator.hass), coordinator.data.raw(uid))
    except InvalidEvent as err:
        raise _invalid(err.key) from err
    if payload:
        await _translated(coordinator.async_update_event(uid, payload))


async def async_delete(
    coordinator: TimeTreeCoordinator, uid: str, only_label: int | None = None
) -> None:
    """Delete a single (not recurring) event."""
    if not coordinator.changes_allowed:
        raise _invalid("changes_disabled")
    _check_event(coordinator, uid, only_label)
    await _translated(coordinator.async_delete_event(uid))


async def async_comment(
    coordinator: TimeTreeCoordinator, uid: str, comment: str, only_label: int | None = None
) -> None:
    """Post a comment. Works for recurring events too, it does not change them."""
    if not coordinator.changes_allowed:
        raise _invalid("changes_disabled")
    _check_event(coordinator, uid, only_label, series=True)
    text = comment.strip()
    if not text or len(text) > MAX_COMMENT:
        raise _invalid("invalid_comment")
    await _translated(coordinator.async_add_comment(uid, text))


# ---- actions ----


async def _async_target(hass: HomeAssistant, call: ServiceCall) -> tuple[TimeTreeCoordinator, int | None]:
    """Coordinator (and label of a label calendar) behind ``entity_id``."""
    entity_id = call.data["entity_id"]
    if call.context.user_id:
        user = await hass.auth.async_get_user(call.context.user_id)
        if user is None:
            raise UnknownUser(context=call.context)
        if not user.permissions.check_entity(entity_id, POLICY_CONTROL):
            raise Unauthorized(context=call.context, entity_id=entity_id, permission=POLICY_CONTROL)
    coordinator = coordinator_for_entity(hass, entity_id)
    if coordinator is None or not entity_id.startswith("calendar."):
        raise _invalid("not_a_timetree_calendar")
    return coordinator, label_of_entity(hass, entity_id)


def _label(coordinator: TimeTreeCoordinator, value: str | None) -> int | None:
    """Resolve a label given by name or id."""
    if value is None or not value.strip():
        return None
    wanted = value.strip().casefold()
    labels = coordinator.data.labels
    for label in labels.values():
        if label.name.casefold() == wanted:
            return label.label_id
    if wanted.isdigit() and int(wanted) in labels:
        return int(wanted)
    raise _invalid("unknown_label")


def _people(coordinator: TimeTreeCoordinator, values: list[str]) -> list[str]:
    """Resolve people given by name or key."""
    known = coordinator.data.people
    keys = []
    for value in values:
        wanted = value.strip()
        matches = [wanted] if wanted in known else [
            key for key, name in known.items() if name.casefold() == wanted.casefold()
        ]
        if len(matches) != 1:  # unknown, or two people share the name
            raise _invalid("unknown_person")
        keys += matches
    return keys


async def _async_new_people(
    coordinator: TimeTreeCoordinator, uid: str, wanted: list[str], before: list[str] | None
) -> list[str]:
    """Apply a choice of people to the event as it is in TimeTree right now.

    People can only be written as a whole, together with the checklist. So get
    the latest state first and change nothing but what was actually chosen.
    """
    if not coordinator.changes_allowed:
        raise _invalid("changes_disabled")
    if before is None:
        before = attendee_keys(coordinator.data.raw(uid) or {})
    known = coordinator.data.people
    added = [key for key in wanted if key not in before]
    # former members cannot be chosen, so their absence means nothing
    removed = {key for key in before if key in known and key not in wanted}
    await coordinator.async_refresh()
    if not coordinator.last_update_success:
        raise _failed("unavailable")
    now = attendee_keys(coordinator.data.raw(uid) or {})
    return [key for key in dict.fromkeys(now + added) if key not in removed]


def _span(data: dict[str, Any], *, required: bool) -> tuple[date | datetime, date | datetime] | None:
    timed = [data.get("start_date_time"), data.get("end_date_time")]
    days = [data.get("start_date"), data.get("end_date")]
    if all(timed) and not any(days):
        # times without an offset are Home Assistant's local time
        start, end = (
            t if t.tzinfo else t.replace(tzinfo=dt_util.get_default_time_zone()) for t in timed
        )
        return start, end
    if all(days) and not any(timed):
        return days[0], days[1]
    if not required and not any(timed) and not any(days):
        return None
    raise _invalid("invalid_times")


def async_register_actions(hass: HomeAssistant) -> None:
    """Register ``timetree.create_event`` / ``update_event`` / ``delete_event``."""

    async def _create(call: ServiceCall) -> ServiceResponse:
        coordinator, own_label = await _async_target(hass, call)
        start, end = _span(call.data, required=True)
        uid = await async_create(
            coordinator,
            summary=call.data["summary"],
            start=start,
            end=end,
            label_id=_label(coordinator, call.data.get("label")) or own_label,
            description=call.data.get("description"),
            location=call.data.get("location"),
            people=_people(coordinator, call.data.get("people", [])),
            alerts=call.data.get("reminders"),
        )
        return {"uid": uid} if call.return_response else None

    async def _update(call: ServiceCall) -> None:
        coordinator, own_label = await _async_target(hass, call)
        changes = {k: call.data[k] for k in ("summary", "description", "location") if k in call.data}
        if span := _span(call.data, required=False):
            changes["start"], changes["end"] = span
        if (label_id := _label(coordinator, call.data.get("label"))) is not None:
            changes["label_id"] = label_id
        if "reminders" in call.data:
            changes["alerts"] = call.data["reminders"]
        if "people" in call.data:
            changes["people"] = await _async_new_people(
                coordinator,
                call.data["uid"],
                _people(coordinator, call.data["people"]),
                call.data.get("people_before"),
            )
        await async_update(coordinator, call.data["uid"], changes, own_label)

    async def _comment(call: ServiceCall) -> None:
        coordinator, own_label = await _async_target(hass, call)
        await async_comment(coordinator, call.data["uid"], call.data["comment"], own_label)

    async def _delete(call: ServiceCall) -> None:
        coordinator, own_label = await _async_target(hass, call)
        await async_delete(coordinator, call.data["uid"], own_label)

    hass.services.async_register(
        DOMAIN, SERVICE_CREATE, _create, schema=CREATE_SCHEMA, supports_response=SupportsResponse.OPTIONAL
    )
    hass.services.async_register(DOMAIN, SERVICE_UPDATE, _update, schema=UPDATE_SCHEMA)
    hass.services.async_register(DOMAIN, SERVICE_COMMENT, _comment, schema=COMMENT_SCHEMA)
    hass.services.async_register(DOMAIN, SERVICE_DELETE, _delete, schema=DELETE_SCHEMA)
