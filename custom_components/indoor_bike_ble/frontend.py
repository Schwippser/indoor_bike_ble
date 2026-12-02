"""Heimtrainer-Karte automatisch im Frontend registrieren."""
from __future__ import annotations

import logging
from pathlib import Path

from homeassistant.components.frontend import add_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.core import HomeAssistant

from .const import DOMAIN

_LOGGER = logging.getLogger(__name__)

URL_BASE = f"/{DOMAIN}_static"
CARD_FILE = "ha-heimtrainer-card.js"
_KEY = f"{DOMAIN}_frontend_registered"


async def async_register_card(hass: HomeAssistant) -> None:
    """Statischen Pfad anlegen und die Karte laden (einmal pro HA-Start)."""
    if hass.data.get(_KEY):
        return
    folder = Path(__file__).parent / "card"
    card = folder / CARD_FILE
    if not await hass.async_add_executor_job(card.is_file):
        _LOGGER.warning("Heimtrainer-Karte nicht gefunden: %s", card)
        return
    version = int((await hass.async_add_executor_job(card.stat)).st_mtime)
    try:
        await hass.http.async_register_static_paths([StaticPathConfig(URL_BASE, str(folder), False)])
        add_extra_js_url(hass, f"{URL_BASE}/{CARD_FILE}?v={version}")
    except Exception:  # noqa: BLE001
        _LOGGER.exception("Heimtrainer-Karte konnte nicht registriert werden")
        return
    hass.data[_KEY] = True
    _LOGGER.warning("Heimtrainer-Karte registriert: %s/%s?v=%s", URL_BASE, CARD_FILE, version)
