"""Speicher: Benutzer, Trainings (JSON über HA-Storage) und Trainingsverläufe (CSV)."""
from __future__ import annotations

import csv
import logging
import uuid
from datetime import datetime
from pathlib import Path

from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.storage import Store

from .const import DOMAIN, USERS_SIGNAL

_LOGGER = logging.getLogger(__name__)

STORAGE_VERSION = 1
STORAGE_KEY = DOMAIN
STORAGE_HASS_KEY = f"{DOMAIN}_storage"


def read_csv(path: Path) -> list[dict]:
    """Trainingsverlauf aus der CSV lesen (Zahlen als Zahlen)."""
    rows: list[dict] = []
    with path.open("r", encoding="utf-8-sig", newline="") as fh:
        for row in csv.DictReader(fh, delimiter=";"):
            out: dict = {}
            for key, value in row.items():
                try:
                    out[key] = float(value) if value not in ("", None) and key != "uhrzeit" else value
                except ValueError:
                    out[key] = value
            rows.append(out)
    return rows


def write_csv(path: Path, header: list[str], rows: list[list]) -> None:
    """CSV (Semikolon, UTF-8 mit BOM für Excel) schreiben; legt den Ordner an."""
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    with tmp.open("w", encoding="utf-8-sig", newline="") as fh:
        writer = csv.writer(fh, delimiter=";")
        writer.writerow(header)
        writer.writerows(rows)
    tmp.replace(path)


class BikeStorage:
    """Benutzer und Trainings; liegt in /config/.storage/indoor_bike_ble (in HA-Backups enthalten)."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._store: Store = Store(hass, STORAGE_VERSION, STORAGE_KEY)
        self.data: dict = {"users": {}, "trainings": [], "active_user": None}
        self.loaded = False

    @property
    def csv_dir(self) -> Path:
        """Ordner für die Trainingsverläufe: /config/indoor_bike_ble/trainings."""
        return Path(self.hass.config.path(DOMAIN, "trainings"))

    async def async_load(self) -> None:
        if self.loaded:
            return
        stored = await self._store.async_load()
        if isinstance(stored, dict):
            self.data.update(stored)
        self.loaded = True
        _LOGGER.debug(
            "Speicher geladen: %s Benutzer, %s Trainings",
            len(self.data["users"]), len(self.data["trainings"]),
        )

    def capabilities(self, address: str) -> list[str]:
        """Optionale Datenfelder, die der Trainer bisher geliefert hat (z. B. resistance)."""
        return list(self.data.get("capabilities", {}).get(address, []))

    async def async_add_capability(self, address: str, name: str) -> None:
        caps = self.data.setdefault("capabilities", {}).setdefault(address, [])
        if name not in caps:
            caps.append(name)
            await self.async_save()

    @callback
    def async_schedule_save(self) -> None:
        self._store.async_delay_save(lambda: self.data, 5)

    async def async_save(self) -> None:
        await self._store.async_save(self.data)

    # ---- Benutzer -------------------------------------------------------
    @property
    def users(self) -> dict[str, dict]:
        return self.data["users"]

    @property
    def active_user(self) -> dict | None:
        return self.users.get(self.data.get("active_user") or "")

    def find_user(self, ref: str | None) -> dict | None:
        """Benutzer per id oder Name (ohne Beachtung der Groß-/Kleinschreibung)."""
        if not ref:
            return None
        ref = str(ref).strip()
        if ref in self.users:
            return self.users[ref]
        low = ref.lower()
        return next((u for u in self.users.values() if u["name"].lower() == low), None)

    @staticmethod
    def user_age(user: dict) -> int | None:
        year = user.get("birth_year")
        return datetime.now().year - int(year) if year else None

    def _clean(self, fields: dict, current: dict | None = None) -> dict:
        out: dict = {}
        if "name" in fields:
            name = str(fields["name"] or "").strip()
            if not name or len(name) > 30:
                raise ServiceValidationError("Der Benutzername ist Pflicht (höchstens 30 Zeichen).")
            other = self.find_user(name)
            if other and (current is None or other["id"] != current["id"]):
                raise ServiceValidationError(f"Der Benutzername \"{name}\" ist schon vergeben.")
            out["name"] = name
        for key, lo, hi in (("height_cm", 50, 250), ("weight_kg", 20, 300), ("birth_year", 1900, datetime.now().year), ("ftp_w", 30, 600)):
            if key in fields:
                value = fields[key]
                if value in (None, "", 0):
                    out[key] = None
                else:
                    value = float(value)
                    if not lo <= value <= hi:
                        raise ServiceValidationError(f"{key} muss zwischen {lo} und {hi} liegen.")
                    out[key] = int(value) if key != "weight_kg" else round(value, 1)
        if "gender" in fields:
            out["gender"] = fields["gender"] or None
        return out

    async def async_create_user(self, fields: dict) -> dict:
        data = self._clean(fields)
        if "name" not in data:
            raise ServiceValidationError("Der Benutzername ist Pflicht.")
        user = {"id": uuid.uuid4().hex[:8], "gender": None, "height_cm": None, "weight_kg": None,
                "birth_year": None, "ftp_w": None, "created": datetime.now().isoformat(timespec="seconds"), **data}
        self.users[user["id"]] = user
        if self.data.get("active_user") is None:
            self.data["active_user"] = user["id"]
        await self._changed()
        return user

    async def async_update_user(self, ref: str, fields: dict) -> dict:
        user = self.find_user(ref)
        if user is None:
            raise ServiceValidationError(f"Benutzer \"{ref}\" nicht gefunden.")
        user.update(self._clean(fields, user))
        await self._changed()
        return user

    @property
    def tile_order(self) -> list[str]:
        """Kachel-Reihenfolge des aktiven Benutzers (unsichtbar im Profil gespeichert; Gast: eigener Eintrag)."""
        user = self.active_user
        return list((user.get("tile_order") if user else self.data.get("guest_tile_order")) or [])

    async def async_set_tile_order(self, ref: str | None, order: list[str]) -> None:
        order = [str(k)[:30] for k in order][:20]
        user = self.find_user(ref) if ref and str(ref).strip().lower() != "gast" else None
        if ref and str(ref).strip().lower() != "gast" and user is None:
            raise ServiceValidationError(f"Benutzer \"{ref}\" nicht gefunden.")
        if user:
            user["tile_order"] = order
        else:
            self.data["guest_tile_order"] = order
        await self._changed()

    @property
    def display(self) -> dict:
        """Darstellung (Stil, Layout) des aktiven Benutzers; unsichtbar im Profil gespeichert, Gast: eigener Eintrag."""
        user = self.active_user
        return dict((user.get("display") if user else self.data.get("guest_display")) or {})

    async def async_set_display(self, ref: str | None, fields: dict) -> None:
        user = self.find_user(ref) if ref and str(ref).strip().lower() != "gast" else None
        if ref and str(ref).strip().lower() != "gast" and user is None:
            raise ServiceValidationError(f"Benutzer \"{ref}\" nicht gefunden.")
        current = dict((user.get("display") if user else self.data.get("guest_display")) or {})
        for key in ("style", "layout", "big_clock"):
            if key in fields:
                value = str(fields[key] or "")[:30]
                if value:
                    current[key] = value
                else:
                    current.pop(key, None)
        if user:
            user["display"] = current
        else:
            self.data["guest_display"] = current
        await self._changed()

    async def async_delete_user(self, ref: str) -> None:
        user = self.find_user(ref)
        if user is None:
            raise ServiceValidationError(f"Benutzer \"{ref}\" nicht gefunden.")
        del self.users[user["id"]]
        if self.data.get("active_user") == user["id"]:
            self.data["active_user"] = None
        await self._changed()

    async def async_set_active_user(self, ref: str | None) -> None:
        """Aktiven Benutzer setzen; leer oder \"Gast\" = kein Profil."""
        if not ref or str(ref).strip().lower() == "gast":
            self.data["active_user"] = None
        else:
            user = self.find_user(ref)
            if user is None:
                raise ServiceValidationError(f"Benutzer \"{ref}\" nicht gefunden.")
            self.data["active_user"] = user["id"]
        await self._changed()

    async def _changed(self) -> None:
        await self.async_save()
        async_dispatcher_send(self.hass, USERS_SIGNAL)

    # ---- Ziele und Programme --------------------------------------------
    @property
    def goal(self) -> dict | None:
        return self.data.get("goal")

    @property
    def programs(self) -> dict:
        return self.data.setdefault("programs", {})

    def find_program(self, ref) -> dict | None:
        ref = str(ref or "").strip()
        if not ref:
            return None
        if ref in self.programs:
            return self.programs[ref]
        low = ref.lower()
        return next((p for p in self.programs.values() if p["name"].lower() == low), None)

    async def async_set_goal(self, goal: dict | None) -> None:
        self.data["goal"] = goal
        await self._changed()

    async def async_save_program(self, name, steps, ref=None) -> dict:
        name = str(name or "").strip()
        if not name or len(name) > 30:
            raise ServiceValidationError("Der Programmname ist Pflicht (höchstens 30 Zeichen).")
        clean = []
        for st in steps:
            dur, power = round(float(st["minutes"]) * 60), int(float(st["power_w"]))
            if not 5 <= dur <= 4 * 3600 or not 0 <= power <= 1000:
                raise ServiceValidationError("Eine Stufe dauert 5 s bis 4 h und hat 0 bis 1000 W.")
            clean.append({"duration_s": dur, "power_w": power})
        if not clean or len(clean) > 40:
            raise ServiceValidationError("Ein Programm braucht 1 bis 40 Stufen.")
        existing = self.find_program(ref) if ref else None
        other = self.find_program(name)
        if other and (existing is None or other["id"] != existing["id"]):
            raise ServiceValidationError(f"Der Programmname \"{name}\" ist schon vergeben.")
        if existing:
            existing.update(name=name, steps=clean)
            prog = existing
        else:
            prog = {"id": uuid.uuid4().hex[:8], "name": name, "steps": clean,
                    "created": datetime.now().isoformat(timespec="seconds")}
            self.programs[prog["id"]] = prog
        await self._changed()
        return prog

    async def async_delete_program(self, ref) -> None:
        prog = self.find_program(ref)
        if prog is None:
            raise ServiceValidationError(f"Programm \"{ref}\" nicht gefunden.")
        del self.programs[prog["id"]]
        if (self.goal or {}).get("program_id") == prog["id"]:
            self.data["goal"] = None
        await self._changed()

    # ---- Trainings ------------------------------------------------------
    @property
    def trainings(self) -> list[dict]:
        return self.data["trainings"]

    def trainings_of(self, user_ref: str | None = None, limit: int | None = None) -> list[dict]:
        """Trainings, neueste zuerst; mit Benutzer (id oder Name, \"Gast\" = ohne Profil) gefiltert."""
        items = list(reversed(self.trainings))
        if user_ref:
            if str(user_ref).strip().lower() == "gast":
                items = [t for t in items if not t.get("user_id")]
            else:
                user = self.find_user(user_ref)
                uid = user["id"] if user else str(user_ref)
                items = [t for t in items if t.get("user_id") == uid]
        return items[:limit] if limit else items

    def find_training(self, tid: str) -> dict | None:
        return next((t for t in self.trainings if t["id"] == str(tid)), None)

    async def async_add_training(self, record: dict, header: list[str], rows: list[list]) -> None:
        if rows:
            await self.async_write_samples(record["id"], header, rows)
        self.trainings.append(record)
        await self._changed()

    async def async_read_samples(self, tid: str) -> list[dict]:
        path = self.csv_dir / f"{tid}.csv"
        if not await self.hass.async_add_executor_job(path.is_file):
            return []
        return await self.hass.async_add_executor_job(read_csv, path)

    async def async_user_maxima(self, user_ref: str | None) -> dict:
        """Höchstwerte aus der Trainingshistorie eines Benutzers (für die Gauge-Skalen)."""
        speed = power = cad = 0.0
        for rec in self.trainings_of(user_ref):
            speed = max(speed, rec.get("max_speed_kmh") or 0)
            power = max(power, rec.get("max_power_w") or 0)
            value = rec.get("max_cadence_rpm")
            if value is None:  # ältere Trainings: aus dem Verlauf lesen
                cache = self.__dict__.setdefault("_cad_cache", {})
                if rec["id"] not in cache:
                    try:
                        rows = await self.async_read_samples(rec["id"])
                        cache[rec["id"]] = max((r.get("trittfrequenz_rpm") or 0 for r in rows if isinstance(r.get("trittfrequenz_rpm"), (int, float))), default=0)
                    except Exception:  # noqa: BLE001
                        cache[rec["id"]] = 0
                value = cache[rec["id"]]
            cad = max(cad, value or 0)
        return {"max_speed_kmh": speed or None, "max_power_w": power or None, "max_cadence_rpm": cad or None}

    async def async_delete_training(self, tid: str) -> None:
        rec = self.find_training(tid)
        if rec is None:
            raise ServiceValidationError(f"Training \"{tid}\" nicht gefunden.")
        self.trainings.remove(rec)
        path = self.csv_dir / f"{rec['id']}.csv"
        await self.hass.async_add_executor_job(lambda: path.unlink(missing_ok=True))
        await self._changed()

    async def async_write_samples(self, name: str, header: list[str], rows: list[list]) -> Path:
        """Verlauf eines Trainings als CSV ablegen (im Executor, blockiert HA nicht)."""
        path = self.csv_dir / f"{name}.csv"
        await self.hass.async_add_executor_job(write_csv, path, header, rows)
        return path


async def async_get_storage(hass: HomeAssistant) -> BikeStorage:
    storage: BikeStorage | None = hass.data.get(STORAGE_HASS_KEY)
    if storage is None:
        storage = hass.data[STORAGE_HASS_KEY] = BikeStorage(hass)
    await storage.async_load()
    return storage
