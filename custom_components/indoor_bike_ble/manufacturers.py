"""Herstellerprofile: Bluetooth-Merkmal und Datenformat je Trainer.

Eingebaute Profile stehen hier; eigene Profile können in
/config/indoor_bike_ble/manufacturers.json ergänzt werden (gleiche Felder, gleiche id überschreibt).
"""
from __future__ import annotations

import json
import logging
from pathlib import Path

from homeassistant.core import HomeAssistant

from .const import DOMAIN, SERVICE_FTMS, UUID_CROSS_TRAINER, UUID_INDOOR_BIKE

_LOGGER = logging.getLogger(__name__)

DEFAULT_PROFILE = "jc30x"
AUTO_PROFILE = "ftms_auto"
PROFILES_KEY = f"{DOMAIN}_profiles"

BUILTIN: dict[str, dict] = {
    # Automatisch: das Gerät wird beim Verbinden gefragt, welche FTMS-Daten es anbietet
    # (Cross Trainer Data 0x2ACE oder Indoor Bike Data 0x2AD2).
    "ftms_auto": {
        "id": "ftms_auto",
        "name": "Automatisch erkennen (FTMS Crosstrainer oder Indoor Bike)",
        "manufacturer": "FTMS",
        "name_prefix": [],
        "service": SERVICE_FTMS,
        "characteristic": "",
        "parser": "auto",
    },
    # Domyos (Decathlon): Namen laut QZ-Quellcode; ungetestet, FTMS-Variante der Geräte.
    "domyos": {
        "id": "domyos",
        "name": "Domyos (Decathlon, FTMS, ungetestet)",
        "manufacturer": "Domyos",
        "name_prefix": ["Domyos-EL", "Domyos-Bike"],
        "service": SERVICE_FTMS,
        "characteristic": "",
        "parser": "auto",
    },
    "jc30x": {
        "id": "jc30x",
        "name": "JC303/308/309/312 (Cross Trainer Data)",
        "manufacturer": "JC",
        "name_prefix": ["JC30", "JC31"],
        "service": SERVICE_FTMS,
        "characteristic": UUID_CROSS_TRAINER,
        "parser": "ftms_cross_trainer",
    },
    "ftms_cross_trainer": {
        "id": "ftms_cross_trainer",
        "name": "Generischer FTMS-Trainer (Cross Trainer Data)",
        "manufacturer": "FTMS",
        "name_prefix": [],
        "service": SERVICE_FTMS,
        "characteristic": UUID_CROSS_TRAINER,
        "parser": "ftms_cross_trainer",
    },
    "ftms_indoor_bike": {
        "id": "ftms_indoor_bike",
        "name": "Generisches FTMS Indoor Bike (Indoor Bike Data)",
        "manufacturer": "FTMS",
        "name_prefix": [],
        "service": SERVICE_FTMS,
        "characteristic": UUID_INDOOR_BIKE,
        "parser": "ftms_indoor_bike",
    },
}


def _read_user_profiles(path: Path) -> dict[str, dict]:
    if not path.is_file():
        return {}
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as err:
        _LOGGER.warning("manufacturers.json nicht lesbar: %s", err)
        return {}
    out: dict[str, dict] = {}
    for item in raw.get("profiles", []) if isinstance(raw, dict) else []:
        if isinstance(item, dict) and item.get("id") and item.get("characteristic") and item.get("parser"):
            out[str(item["id"])] = {"name_prefix": [], "service": SERVICE_FTMS, "manufacturer": "", **item}
    return out


async def async_get_profiles(hass: HomeAssistant) -> dict[str, dict]:
    """Eingebaute und eigene Profile (einmal geladen, dann im Speicher)."""
    cached = hass.data.get(PROFILES_KEY)
    if cached is not None:
        return cached
    path = Path(hass.config.path(DOMAIN, "manufacturers.json"))
    extra = await hass.async_add_executor_job(_read_user_profiles, path)
    profiles = {**BUILTIN, **extra}
    hass.data[PROFILES_KEY] = profiles
    return profiles


def detect_profile(name: str | None, profiles: dict[str, dict]) -> str:
    """Passendes Profil anhand des Bluetooth-Namens; sonst der Standard."""
    lowered = (name or "").lower()
    for pid, p in profiles.items():
        if any(lowered.startswith(str(pre).lower()) for pre in p.get("name_prefix", []) if pre):
            return pid
    return AUTO_PROFILE if AUTO_PROFILE in profiles else DEFAULT_PROFILE
