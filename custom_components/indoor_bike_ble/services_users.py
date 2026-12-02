"""Dienste für Benutzerprofile."""
from __future__ import annotations

import voluptuous as vol

from homeassistant.core import HomeAssistant, ServiceCall, ServiceResponse, SupportsResponse
from homeassistant.exceptions import ServiceValidationError

from .const import DOMAIN
from .storage import async_get_storage

GENDERS = ["männlich", "weiblich", "divers"]
_PROFILE = {
    vol.Optional("gender"): vol.Any(None, "", vol.In(GENDERS)),
    vol.Optional("height_cm"): vol.Any(None, "", vol.Coerce(float)),
    vol.Optional("weight_kg"): vol.Any(None, "", vol.Coerce(float)),
    vol.Optional("birth_year"): vol.Any(None, "", vol.Coerce(int)),
    vol.Optional("ftp_w"): vol.Any(None, "", vol.Coerce(float)),
}


def async_register_user_services(hass: HomeAssistant) -> None:
    if hass.services.has_service(DOMAIN, "create_user"):
        return

    async def list_users(call: ServiceCall) -> ServiceResponse:
        storage = await async_get_storage(hass)
        active = storage.data.get("active_user")
        keys = ("id", "name", "gender", "height_cm", "weight_kg", "birth_year", "ftp_w")
        users = []
        for u in storage.users.values():
            users.append({**{k: u.get(k) for k in keys}, "active": u["id"] == active,
                          "trainings": len(storage.trainings_of(u["id"])),
                          "maxima": await storage.async_user_maxima(u["id"])})
        return {"users": users, "guest_active": active is None, "guest_trainings": len(storage.trainings_of("Gast")),
                "guest_maxima": await storage.async_user_maxima("Gast")}

    async def set_tile_order(call: ServiceCall) -> None:
        storage = await async_get_storage(hass)
        ref = call.data.get("user")
        if ref is None:
            active = storage.active_user
            ref = active["id"] if active else "Gast"
        await storage.async_set_tile_order(ref, call.data["order"])

    async def set_display(call: ServiceCall) -> None:
        storage = await async_get_storage(hass)
        ref = call.data.get("user")
        if ref is None:
            active = storage.active_user
            ref = active["id"] if active else "Gast"
        await storage.async_set_display(ref, {k: call.data[k] for k in ("style", "layout", "big_clock") if k in call.data})

    async def create_user(call: ServiceCall) -> ServiceResponse:
        storage = await async_get_storage(hass)
        user = await storage.async_create_user(dict(call.data))
        return {"id": user["id"], "name": user["name"]}

    async def update_user(call: ServiceCall) -> None:
        storage = await async_get_storage(hass)
        data = dict(call.data)
        await storage.async_update_user(data.pop("user"), data)

    async def delete_user(call: ServiceCall) -> None:
        await (await async_get_storage(hass)).async_delete_user(call.data["user"])

    async def set_active_user(call: ServiceCall) -> None:
        await (await async_get_storage(hass)).async_set_active_user(call.data.get("user"))

    async def list_trainings(call: ServiceCall) -> ServiceResponse:
        storage = await async_get_storage(hass)
        items = storage.trainings_of(call.data.get("user"), call.data.get("limit", 20))
        return {"trainings": items}

    async def get_training(call: ServiceCall) -> ServiceResponse:
        storage = await async_get_storage(hass)
        rec = storage.find_training(call.data["id"])
        if rec is None:
            raise ServiceValidationError(f"Training \"{call.data['id']}\" nicht gefunden.")
        return {"training": rec, "samples": await storage.async_read_samples(rec["id"])}

    async def delete_training(call: ServiceCall) -> None:
        await (await async_get_storage(hass)).async_delete_training(call.data["id"])

    hass.services.async_register(
        DOMAIN, "list_trainings", list_trainings,
        schema=vol.Schema({vol.Optional("user"): vol.Any(None, str), vol.Optional("limit", default=20): vol.All(vol.Coerce(int), vol.Range(min=1, max=500))}),
        supports_response=SupportsResponse.ONLY,
    )
    hass.services.async_register(
        DOMAIN, "get_training", get_training, schema=vol.Schema({vol.Required("id"): str}),
        supports_response=SupportsResponse.ONLY,
    )
    hass.services.async_register(
        DOMAIN, "delete_training", delete_training, schema=vol.Schema({vol.Required("id"): str})
    )
    hass.services.async_register(
        DOMAIN, "set_tile_order", set_tile_order,
        schema=vol.Schema({vol.Optional("user"): vol.Any(None, str), vol.Required("order"): [str]}),
    )
    hass.services.async_register(
        DOMAIN, "set_display", set_display,
        schema=vol.Schema({vol.Optional("user"): vol.Any(None, str), vol.Optional("style"): vol.Any(None, str), vol.Optional("layout"): vol.Any(None, str), vol.Optional("big_clock"): vol.Any(None, str)}),
    )
    hass.services.async_register(
        DOMAIN, "list_users", list_users, schema=vol.Schema({}), supports_response=SupportsResponse.ONLY
    )
    hass.services.async_register(
        DOMAIN, "create_user", create_user,
        schema=vol.Schema({vol.Required("name"): str, **_PROFILE}),
        supports_response=SupportsResponse.OPTIONAL,
    )
    hass.services.async_register(
        DOMAIN, "update_user", update_user,
        schema=vol.Schema({vol.Required("user"): str, vol.Optional("name"): str, **_PROFILE}),
    )
    hass.services.async_register(
        DOMAIN, "delete_user", delete_user, schema=vol.Schema({vol.Required("user"): str})
    )
    hass.services.async_register(
        DOMAIN, "set_active_user", set_active_user, schema=vol.Schema({vol.Optional("user"): vol.Any(None, str)})
    )
