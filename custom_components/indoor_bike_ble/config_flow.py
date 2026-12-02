"""Einrichtung: automatisch erkannt (Bluetooth) oder per Auswahl."""
from __future__ import annotations

import voluptuous as vol

from homeassistant.core import callback

from homeassistant.components.bluetooth import (
    BluetoothServiceInfoBleak,
    async_discovered_service_info,
)
from homeassistant.config_entries import ConfigEntry, ConfigFlow, ConfigFlowResult, OptionsFlow
from homeassistant.const import CONF_ADDRESS

from .const import CONF_COUNTDOWN, CONF_EFFICIENCY, COUNTDOWN_DEFAULT, DOMAIN, EFFICIENCY_DEFAULT, SERVICE_FTMS
from .manufacturers import async_get_profiles, detect_profile

CONF_PROFILE = "profile"


class IndoorBikeConfigFlow(ConfigFlow, domain=DOMAIN):
    VERSION = 1

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        return IndoorBikeOptionsFlow()

    def __init__(self) -> None:
        self._discovered: dict[str, BluetoothServiceInfoBleak] = {}
        self._info: BluetoothServiceInfoBleak | None = None
        self._address: str | None = None
        self._name: str | None = None

    async def async_step_bluetooth(self, discovery_info: BluetoothServiceInfoBleak) -> ConfigFlowResult:
        await self.async_set_unique_id(discovery_info.address)
        self._abort_if_unique_id_configured()
        self._info = discovery_info
        self._address, self._name = discovery_info.address, discovery_info.name
        self.context["title_placeholders"] = {"name": discovery_info.name}
        return await self.async_step_confirm()

    async def async_step_confirm(self, user_input=None) -> ConfigFlowResult:
        assert self._address is not None
        return await self._profile_form("confirm", user_input)

    async def async_step_profile(self, user_input=None) -> ConfigFlowResult:
        return await self._profile_form("profile", user_input)

    async def _profile_form(self, step_id: str, user_input) -> ConfigFlowResult:
        """Hersteller wählen (vorbelegt mit dem erkannten Profil)."""
        if user_input is not None:
            return self._create(self._address, self._name, user_input[CONF_PROFILE])
        profiles = await async_get_profiles(self.hass)
        return self.async_show_form(
            step_id=step_id,
            data_schema=vol.Schema(
                {
                    vol.Required(CONF_PROFILE, default=detect_profile(self._name, profiles)): vol.In(
                        {pid: p["name"] for pid, p in profiles.items()}
                    )
                }
            ),
            description_placeholders={"name": self._name or "", "address": self._address or ""},
        )

    async def async_step_user(self, user_input=None) -> ConfigFlowResult:
        if user_input is not None:
            address = user_input[CONF_ADDRESS]
            await self.async_set_unique_id(address, raise_on_progress=False)
            self._abort_if_unique_id_configured()
            self._address, self._name = address, self._discovered[address].name
            return await self.async_step_profile()

        current = self._async_current_ids()
        for info in async_discovered_service_info(self.hass, connectable=True):
            if info.address in current or SERVICE_FTMS not in info.service_uuids:
                continue
            self._discovered[info.address] = info
        if not self._discovered:
            return self.async_abort(reason="no_devices_found")
        return self.async_show_form(
            step_id="user",
            data_schema=vol.Schema(
                {
                    vol.Required(CONF_ADDRESS): vol.In(
                        {a: f"{i.name} ({a})" for a, i in self._discovered.items()}
                    )
                }
            ),
        )

    def _create(self, address: str, name: str, profile: str) -> ConfigFlowResult:
        return self.async_create_entry(
            title=name, data={"address": address, "name": name, CONF_PROFILE: profile}
        )


class IndoorBikeOptionsFlow(OptionsFlow):
    """Optionen: Dauer des Countdowns vor dem Training."""

    async def async_step_init(self, user_input=None) -> ConfigFlowResult:
        if user_input is not None:
            return self.async_create_entry(data=user_input)
        current = self.config_entry.options.get(CONF_COUNTDOWN, COUNTDOWN_DEFAULT)
        eff = self.config_entry.options.get(CONF_EFFICIENCY, EFFICIENCY_DEFAULT)
        return self.async_show_form(
            step_id="init",
            data_schema=vol.Schema(
                {
                    vol.Required(CONF_COUNTDOWN, default=current): vol.All(
                        vol.Coerce(int), vol.Range(min=0, max=120)
                    ),
                    vol.Required(CONF_EFFICIENCY, default=eff): vol.All(
                        vol.Coerce(int), vol.Range(min=15, max=35)
                    ),
                }
            ),
        )
