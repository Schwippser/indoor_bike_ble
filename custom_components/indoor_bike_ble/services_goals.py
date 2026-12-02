"""Dienste für Zielvorgaben und Intervallprogramme."""
from __future__ import annotations

import voluptuous as vol

from homeassistant.core import HomeAssistant, ServiceCall, ServiceResponse, SupportsResponse
from homeassistant.exceptions import ServiceValidationError

from .const import DOMAIN
from .storage import async_get_storage

GOAL_TYPES = ["none", "time", "distance", "calories", "program"]
_STEP = vol.Schema({vol.Required("minutes"): vol.Coerce(float), vol.Required("power_w"): vol.Coerce(float)})


def async_register_goal_services(hass: HomeAssistant) -> None:
    if hass.services.has_service(DOMAIN, "set_goal"):
        return

    async def set_goal(call: ServiceCall) -> None:
        storage = await async_get_storage(hass)
        gtype = call.data["type"]
        if gtype == "none":
            await storage.async_set_goal(None)
            return
        if gtype == "program":
            prog = storage.find_program(call.data.get("program"))
            if prog is None:
                raise ServiceValidationError("Programm nicht gefunden.")
            await storage.async_set_goal({"type": "program", "program_id": prog["id"]})
            return
        value = call.data.get("value")
        if value is None or float(value) <= 0:
            raise ServiceValidationError("Für dieses Ziel wird ein Wert größer 0 gebraucht.")
        await storage.async_set_goal({"type": gtype, "value": float(value)})

    async def clear_goal(call: ServiceCall) -> None:
        await (await async_get_storage(hass)).async_set_goal(None)

    async def save_program(call: ServiceCall) -> ServiceResponse:
        storage = await async_get_storage(hass)
        prog = await storage.async_save_program(call.data["name"], call.data["steps"], call.data.get("program"))
        return {"id": prog["id"], "name": prog["name"]}

    async def delete_program(call: ServiceCall) -> None:
        await (await async_get_storage(hass)).async_delete_program(call.data["program"])

    async def list_programs(call: ServiceCall) -> ServiceResponse:
        storage = await async_get_storage(hass)
        return {"programs": list(storage.programs.values())}

    hass.services.async_register(
        DOMAIN, "set_goal", set_goal,
        schema=vol.Schema({
            vol.Required("type"): vol.In(GOAL_TYPES),
            vol.Optional("value"): vol.Any(None, "", vol.Coerce(float)),
            vol.Optional("program"): vol.Any(None, str),
        }),
    )
    hass.services.async_register(DOMAIN, "clear_goal", clear_goal, schema=vol.Schema({}))
    hass.services.async_register(
        DOMAIN, "save_program", save_program,
        schema=vol.Schema({
            vol.Required("name"): str,
            vol.Required("steps"): vol.All([_STEP], vol.Length(min=1, max=40)),
            vol.Optional("program"): vol.Any(None, str),
        }),
        supports_response=SupportsResponse.OPTIONAL,
    )
    hass.services.async_register(DOMAIN, "delete_program", delete_program, schema=vol.Schema({vol.Required("program"): str}))
    hass.services.async_register(
        DOMAIN, "list_programs", list_programs, schema=vol.Schema({}), supports_response=SupportsResponse.ONLY
    )
