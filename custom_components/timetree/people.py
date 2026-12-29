"""Who takes part in an event (no Home Assistant imports).

TimeTree knows members (people with an account, referenced by ``user_id`` in
``attendees``) and virtual members (children, pets … without an account,
referenced by ``id`` in ``attachment.virtual_user_attendees``). Both number
their ids independently, so keys carry a prefix.
"""

from __future__ import annotations

from typing import Any


def _name(item: dict[str, Any]) -> str | None:
    name = item.get("name")
    return name.strip() if isinstance(name, str) and name.strip() else None


def people_of_calendar(
    members: list[dict[str, Any]], virtual: list[dict[str, Any]]
) -> dict[str, str]:
    """Active people of a calendar: ``{"u12": "Anna", "v3": "Max"}``."""
    people: dict[str, str] = {}
    for prefix, items, id_key in (("u", members, "user_id"), ("v", virtual, "id")):
        for item in items:
            name = _name(item)
            if name and item.get(id_key) is not None and not item.get("deactivated_at"):
                people[f"{prefix}{item[id_key]}"] = name
    return people


def attendee_keys(raw: dict[str, Any]) -> list[str]:
    """Keys of the people taking part in one raw TimeTree event."""

    def ids(value: Any) -> list[Any]:
        if not isinstance(value, list):
            return []
        # virtual attendees were seen as plain ids; tolerate objects as well
        found = (v.get("id") if isinstance(v, dict) else v for v in value)
        return [v for v in found if isinstance(v, (int, str)) and not isinstance(v, bool)]

    attachment = raw.get("attachment")
    virtual = attachment.get("virtual_user_attendees") if isinstance(attachment, dict) else None
    keys = [f"u{v}" for v in ids(raw.get("attendees"))] + [f"v{v}" for v in ids(virtual)]
    return list(dict.fromkeys(keys))


def split_keys(keys: list[str]) -> tuple[list[int], list[int | str]]:
    """Split person keys into TimeTree's ids: (members, virtual members)."""

    def number(value: str) -> int | str:
        return int(value) if value.isdigit() else value

    keys = list(dict.fromkeys(keys))
    members = [number(k[1:]) for k in keys if k.startswith("u")]
    return [m for m in members if isinstance(m, int)], [number(k[1:]) for k in keys if k.startswith("v")]
