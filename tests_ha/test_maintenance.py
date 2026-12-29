"""Compatibility with current Home Assistant APIs."""

from __future__ import annotations

from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers import device_registry as dr

from custom_components.timetree.const import DOMAIN

from .test_init import _v2_entry


async def test_reauth_stores_the_password_and_reloads_without_deprecated_calls(
    hass: HomeAssistant, fake_client, caplog
) -> None:
    entry = _v2_entry()
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    account = hass.data[DOMAIN][entry.entry_id]

    result = await entry.start_reauth_flow(hass)
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"password": "new"})
    await hass.async_block_till_done()

    assert result["type"] is FlowResultType.ABORT
    assert result["reason"] == "reauth_successful"
    assert entry.data["password"] == "new"
    assert hass.data[DOMAIN][entry.entry_id] is not account  # reloaded
    assert "update listener" not in caplog.text


async def test_deselected_calendar_is_removed_without_deprecated_calls(
    hass: HomeAssistant, fake_client, caplog
) -> None:
    entry = _v2_entry()
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    hass.config_entries.async_update_entry(entry, options={**entry.options, "calendars": ["42"]})
    await hass.async_block_till_done()
    devices = dr.async_entries_for_config_entry(dr.async_get(hass), entry.entry_id)
    assert {i for d in devices for _, i in d.identifiers} == {"42"}
    assert "remove_config_entry_id" not in caplog.text
