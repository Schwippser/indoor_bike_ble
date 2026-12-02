"""Verbindungsverwaltung: verbindet, sobald der Trainer sichtbar ist, und hält die Notifications."""
from __future__ import annotations

import asyncio
import logging
import time
from datetime import timedelta

from bleak import BleakClient
from bleak_retry_connector import BleakClientWithServiceCache, establish_connection

from homeassistant.components import bluetooth
from homeassistant.components.bluetooth import BluetoothCallbackMatcher, BluetoothScanningMode
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.event import async_call_later, async_track_time_interval
from homeassistant.util import dt as dt_util

from .const import CONF_COUNTDOWN, CONF_EFFICIENCY, COUNTDOWN_DEFAULT, DOMAIN, EFFICIENCY_DEFAULT, RECONNECT_COOLDOWN, UUID_CROSS_TRAINER, UUID_INDOOR_BIKE
from .manufacturers import BUILTIN, DEFAULT_PROFILE, async_get_profiles
from .parser import PARSERS
from .storage import async_get_storage

RESUME_WITHIN = 60  # Sekunden: so lange läuft die Trainingszeit bei einer Trennung weiter
MAX_STEP = 3.0  # größter Zeitschritt zwischen zwei Paketen für die Summen
RETRY_INTERVAL = 20  # Sekunden: Kontrolle, ob der Trainer wieder da ist
ADV_FRESH = 120  # Sekunden: so jung muss die letzte Advertisement sein
SAMPLE_INTERVAL = 5  # Sekunden zwischen den Punkten des Trainingsverlaufs
MIN_SAVE_SECONDS = 30  # kürzere Trainings werden nicht gespeichert
CSV_HEADER = ["zeit_s", "uhrzeit", "geschwindigkeit_kmh", "leistung_w", "trittfrequenz_rpm", "strecke_m", "kalorien_kcal"]

_LOGGER = logging.getLogger(__name__)


class BikeManager:
    """Hält die BLE-Verbindung zum Trainer und die letzten Messwerte."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        self.hass = hass
        self.entry = entry
        self.address: str = entry.data["address"]
        self.name: str = entry.data.get("name") or self.address
        self.data: dict = {}
        self.connected = False
        self.signal = f"{DOMAIN}_{entry.entry_id}"
        self._client: BleakClient | None = None
        self._task: asyncio.Task | None = None
        self._unsub = None
        self._unsub_tick = None
        self._unsub_retry = None
        self.profile: dict = BUILTIN[DEFAULT_PROFILE]
        self.storage = None
        self._ready = False
        self._cd_end: float | None = None
        self._started = False  # Countdown abgeschlossen = Training läuft
        self._ended = False  # per Button beendet
        self._disc_at: float | None = None  # Zeitpunkt der letzten Trennung
        self._cd_unsub = None
        self._gap_unsub = None
        self._meta: dict | None = None  # Start, Benutzer usw. des laufenden Trainings
        self._kcal = 0.0
        self._rearm = False
        self.capabilities: set[str] = set()  # optionale Felder, die der Trainer liefert
        self.train_start = None  # Beginn des letzten Trainings (für die Karte)
        self.train_end = None
        self._samples: list[list] = []
        self._sample_unsub = None
        self._stats = self._new_stats()
        self._last_try = 0.0
        self._stopping = False
        self._seen: set[str] = set()
        self._training_time = 0.0
        self._distance = 0.0
        self._last_speed_ts: float | None = None
        self._last_active = 0.0

    @staticmethod
    def _new_stats() -> dict:
        return {"max_speed": 0.0, "max_power": 0, "p_sum": 0, "p_n": 0, "c_sum": 0.0, "c_n": 0, "max_cad": 0.0}

    def _stop_sample_timer(self) -> None:
        if self._sample_unsub:
            self._sample_unsub()
            self._sample_unsub = None

    def _on_training_started(self) -> None:
        """Training beginnt (Countdown vorbei): Benutzer festhalten, Aufzeichnung starten."""
        user = self.storage.active_user if self.storage else None
        self._meta = {
            "start": dt_util.now(),
            "user_id": user["id"] if user else None,
            "user_name": user["name"] if user else "Gast",
            "user": {k: user.get(k) for k in ("gender", "height_cm", "weight_kg", "birth_year")} if user else {},
        }
        self._samples = []
        self.train_start, self.train_end = self._meta["start"], None
        self._stats = self._new_stats()
        self._stop_sample_timer()
        self._sample_unsub = async_track_time_interval(
            self.hass, self._sample_tick, timedelta(seconds=SAMPLE_INTERVAL)
        )

    @callback
    def _sample_tick(self, _now) -> None:
        if not (self._started and self.connected):
            return
        d = self.data
        self._samples.append([
            self.training_time_now,
            dt_util.now().isoformat(timespec="seconds"),
            d.get("speed", 0), d.get("power", 0), d.get("cadence", 0),
            round(self._distance, 1), round(self._kcal, 1),
        ])

    async def _async_finish(self, reason: str) -> None:
        """Training abschließen und mit Verlauf speichern."""
        self._stop_sample_timer()
        meta, samples, st = self._meta, self._samples, self._stats
        self._meta, self._samples = None, []
        if meta is None or self.storage is None:
            return
        duration = round(self._training_time)
        if duration < MIN_SAVE_SECONDS:
            _LOGGER.warning("Indoor Bike Training zu kurz (%s s), nicht gespeichert", duration)
            return
        dist = round(self._distance, 1)
        record = {
            "id": meta["start"].strftime("%Y%m%d-%H%M%S"),
            "start": meta["start"].isoformat(timespec="seconds"),
            "end": dt_util.now().isoformat(timespec="seconds"),
            "user_id": meta["user_id"], "user_name": meta["user_name"], "user": meta["user"],
            "device": self.address, "profile": self.profile["id"],
            "duration_s": duration, "distance_m": dist, "kcal": round(self._kcal, 1),
            "avg_speed_kmh": round(dist / duration * 3.6, 2),
            "max_speed_kmh": round(st["max_speed"], 1),
            "avg_power_w": round(st["p_sum"] / st["p_n"]) if st["p_n"] else None,
            "max_power_w": st["max_power"] or None,
            "avg_cadence_rpm": round(st["c_sum"] / st["c_n"]) if st["c_n"] else None,
            "max_cadence_rpm": round(st["max_cad"]) if st["max_cad"] else None,
            "samples": len(samples), "reason": reason,
        }
        goal = self.goal_status()
        if goal:
            record["goal"] = {k: goal.get(k) for k in ("goal_type", "program_name", "unit", "target", "current", "reached")}
        try:
            await self.storage.async_add_training(record, CSV_HEADER, samples)
            _LOGGER.warning("Indoor Bike Training gespeichert: %s (%s s, %s m, %s)", record["id"], duration, dist, record["user_name"])
        except Exception:  # noqa: BLE001
            _LOGGER.exception("Training konnte nicht gespeichert werden")

    @property
    def countdown_left(self) -> int:
        """Restsekunden des Countdowns bis zum Trainingsbeginn (0 = Training läuft/kein Countdown)."""
        if self._cd_end is None:
            return 0
        return max(0, int(self._cd_end - time.monotonic() + 0.999))

    def _stop_countdown(self) -> None:
        self._cd_end = None
        if self._cd_unsub:
            self._cd_unsub()
            self._cd_unsub = None

    def _start_countdown(self) -> None:
        self._stop_countdown()
        seconds = int(self.entry.options.get(CONF_COUNTDOWN, COUNTDOWN_DEFAULT))
        if seconds <= 0:
            self._started = True
            self._on_training_started()
            return
        self._cd_end = time.monotonic() + seconds
        _LOGGER.warning("Indoor Bike Countdown gestartet: %s s", seconds)
        self._cd_unsub = async_call_later(self.hass, 1, self._cd_tick)

    @callback
    def _cd_tick(self, _now) -> None:
        self._cd_unsub = None
        if self._cd_end is None:
            return
        if time.monotonic() >= self._cd_end:
            self._cd_end = None
            self._started = True
            self._last_speed_ts = time.monotonic()  # erstes Paket zählt sofort ab Start
            self._on_training_started()
            _LOGGER.warning("Indoor Bike Training beginnt")
        else:
            self._cd_unsub = async_call_later(self.hass, 1, self._cd_tick)
        async_dispatcher_send(self.hass, self.signal)

    @property
    def gap_open(self) -> bool:
        """Training ist offen (nicht beendet), aber die Verbindung fehlt."""
        return self._started and not self.connected and self._disc_at is not None

    @property
    def gap_active(self) -> bool:
        """Trennung noch kürzer als RESUME_WITHIN: Zeit läuft, Werte bleiben stehen."""
        return self.gap_open and time.monotonic() - self._disc_at <= RESUME_WITHIN

    @property
    def data_available(self) -> bool:
        return self.connected or self.gap_active

    @property
    def gap_seconds(self) -> float:
        """Während einer Trennung mitgezählte Sekunden (höchstens RESUME_WITHIN)."""
        if not self.gap_open:
            return 0.0
        return min(time.monotonic() - self._disc_at, float(RESUME_WITHIN))

    @property
    def training_time_now(self) -> int:
        """Trainingszeit; läuft bei einer Trennung bis zu einer Minute weiter."""
        return round(self._training_time + self.gap_seconds)

    def goal_status(self) -> dict | None:
        """Fortschritt des gewählten Ziels (Zeit, Strecke, Kalorien oder Programm)."""
        goal = self.storage.goal if self.storage else None
        if not goal:
            return None
        gtype, t = goal.get("type"), self.training_time_now
        out: dict = {"goal_type": gtype}
        if gtype == "time":
            target, cur, unit = goal["value"] * 60, t, "s"
        elif gtype == "distance":
            target, cur, unit = goal["value"] * 1000, self._distance, "m"
        elif gtype == "calories":
            target, cur, unit = goal["value"], self._kcal, "kcal"
        elif gtype == "program":
            prog = self.storage.find_program(goal.get("program_id"))
            if prog is None:
                return None
            steps = prog["steps"]
            target, cur, unit = sum(s["duration_s"] for s in steps), t, "s"
            acc, idx = 0, len(steps)
            for i, s in enumerate(steps):
                if cur < acc + s["duration_s"]:
                    idx = i
                    break
                acc += s["duration_s"]
            out.update(
                program_id=prog["id"], program_name=prog["name"], program_steps=steps,
                step=min(idx + 1, len(steps)), steps_total=len(steps),
                step_remaining_s=round(acc + steps[idx]["duration_s"] - cur) if idx < len(steps) else 0,
                step_target_w=steps[idx]["power_w"] if idx < len(steps) else None,
            )
        else:
            return None
        out.update(
            unit=unit, target=round(target, 1), current=round(cur, 1), remaining=round(max(target - cur, 0), 1),
            progress=min(100.0, round(cur / target * 100, 1)) if target > 0 else 0.0, reached=cur >= target > 0,
        )
        return out

    @property
    def training_state(self) -> str:
        if self._cd_end is not None:
            return "Countdown"
        if self._started:
            return "Läuft"
        if self._ended:
            return "Beendet"
        return "Bereit"

    def _reset_counters(self) -> None:
        self._training_time = 0.0
        self._distance = 0.0
        self._kcal = 0.0
        self.data.update(training_time=0, distance=0.0, calories=0.0)
        self.data.pop("avg_speed", None)

    @callback
    def end_training(self) -> None:
        """Button „Training beenden": Zählung stoppt, die Werte bleiben stehen."""
        if self._started:
            self._training_time += self.gap_seconds  # Trennzeit zählt bis zum Ende mit
        was_running = self._started
        if was_running:
            self.train_end = dt_util.now()
        self._stop_countdown()
        self._stop_gap_timer()
        self._started = False
        self._ended = True
        self._rearm = False
        _LOGGER.warning("Indoor Bike Training beendet")
        if was_running:
            self.hass.async_create_task(self._async_finish("beendet"))
        else:
            self._stop_sample_timer()
            self._meta = None
        async_dispatcher_send(self.hass, self.signal)

    def _stop_gap_timer(self) -> None:
        if self._gap_unsub:
            self._gap_unsub()
            self._gap_unsub = None

    @callback
    def _gap_tick(self, _now) -> None:
        self._gap_unsub = None
        if self.gap_active:
            self._gap_unsub = async_call_later(self.hass, 1, self._gap_tick)
        async_dispatcher_send(self.hass, self.signal)

    def _begin_training(self) -> None:
        self._started = False
        self._ended = False
        self._reset_counters()
        self._start_countdown()

    @property
    def status(self) -> str:
        if self.connected:
            return "Verbunden"
        if self._task and not self._task.done():
            return "Verbindet"
        return "Getrennt"

    @callback
    def async_start(self) -> None:
        self._unsub = bluetooth.async_register_callback(
            self.hass,
            self._async_adv,
            BluetoothCallbackMatcher(address=self.address, connectable=True),
            BluetoothScanningMode.ACTIVE,
        )
        self._unsub_tick = async_track_time_interval(
            self.hass, self._async_tick, timedelta(seconds=RETRY_INTERVAL)
        )

    async def async_stop(self) -> None:
        self._stopping = True
        if self._started and self._meta:
            self._training_time += self.gap_seconds
            self._started = False
            await self._async_finish("unterbrochen")
        if self._unsub:
            self._unsub()
            self._unsub = None
        self._stop_countdown()
        self._stop_gap_timer()
        for attr in ("_unsub_tick", "_unsub_retry"):
            unsub = getattr(self, attr)
            if unsub:
                unsub()
                setattr(self, attr, None)
        if self._task and not self._task.done():
            self._task.cancel()
        client, self._client = self._client, None
        if client and client.is_connected:
            try:
                await client.disconnect()
            except Exception:  # noqa: BLE001
                _LOGGER.debug("Trennen fehlgeschlagen", exc_info=True)

    @callback
    def _async_adv(self, service_info, change) -> None:
        self._schedule_connect()

    @callback
    def _schedule_connect(self) -> None:
        if self._stopping or self.connected:
            return
        if self._task and not self._task.done():
            return
        wait = RECONNECT_COOLDOWN - (time.monotonic() - self._last_try)
        if wait > 0:
            # Advertisement kam zu früh (der Trainer sendet nur kurz): nach der Pause nochmals versuchen
            if self._unsub_retry is None:
                self._unsub_retry = async_call_later(self.hass, wait + 0.5, self._retry)
            return
        self._task = self.hass.async_create_background_task(
            self._async_connect(), f"{DOMAIN} connect {self.address}"
        )
        # Status „Verbindet" anzeigen und nach dem Versuch wieder aktualisieren
        async_dispatcher_send(self.hass, self.signal)
        self._task.add_done_callback(
            lambda _t: async_dispatcher_send(self.hass, self.signal)
        )

    @callback
    def _retry(self, _now) -> None:
        self._unsub_retry = None
        self._schedule_connect()

    @callback
    def _async_tick(self, _now) -> None:
        """Regelmäßig prüfen: getrennt, aber Trainer kürzlich gesehen -> verbinden."""
        if self._stopping or self.connected:
            return
        info = bluetooth.async_last_service_info(self.hass, self.address, connectable=True)
        if info is not None and time.monotonic() - info.time < ADV_FRESH:
            self._schedule_connect()

    async def _async_init(self) -> None:
        """Herstellerprofil und Speicher laden (einmalig)."""
        profiles = await async_get_profiles(self.hass)
        pid = self.entry.data.get("profile", DEFAULT_PROFILE)
        self.profile = profiles.get(pid) or BUILTIN[DEFAULT_PROFILE]
        if self.profile["parser"] not in PARSERS and self.profile["parser"] != "auto":
            _LOGGER.error("Unbekanntes Datenformat %s in Profil %s", self.profile["parser"], pid)
            self.profile = BUILTIN[DEFAULT_PROFILE]
        self.storage = await async_get_storage(self.hass)
        self._ready = True
        _LOGGER.warning("Indoor Bike Profil: %s", self.profile["name"])

    async def _async_connect(self) -> None:
        self._last_try = time.monotonic()
        if not self._ready:
            await self._async_init()
        device = bluetooth.async_ble_device_from_address(
            self.hass, self.address, connectable=True
        )
        if device is None:
            return
        try:
            client = await establish_connection(
                BleakClientWithServiceCache,
                device,
                self.name,
                self._on_disconnect,
                max_attempts=3,
                ble_device_callback=lambda: bluetooth.async_ble_device_from_address(
                    self.hass, self.address, connectable=True
                ),
            )
        except Exception as err:  # noqa: BLE001
            _LOGGER.warning("Verbindung zu %s fehlgeschlagen: %s", self.address, err)
            return

        if self.profile["parser"] == "auto":
            found = {ch.uuid.lower() for svc in client.services for ch in svc.characteristics}
            if UUID_CROSS_TRAINER in found:
                self.profile = {**self.profile, "characteristic": UUID_CROSS_TRAINER, "parser": "ftms_cross_trainer"}
            elif UUID_INDOOR_BIKE in found:
                self.profile = {**self.profile, "characteristic": UUID_INDOOR_BIKE, "parser": "ftms_indoor_bike"}
            else:
                _LOGGER.error("Automatische Erkennung: weder Cross Trainer Data noch Indoor Bike Data gefunden (%s)", sorted(found))
                await client.disconnect()
                return
            _LOGGER.warning("Indoor Bike: automatisch erkannt: %s", self.profile["parser"])
        try:
            await client.start_notify(self.profile["characteristic"], self._on_data)
        except Exception as err:  # noqa: BLE001
            _LOGGER.error("Datenmerkmal %s nicht abonnierbar: %s", self.profile["characteristic"], err)
            await client.disconnect()
            return

        self._client = client
        self._seen.clear()
        self._last_speed_ts = None
        self._stop_gap_timer()
        if self.gap_open:
            self._training_time += self.gap_seconds
            _LOGGER.warning("Indoor Bike: Training wird fortgesetzt")
        elif self._ended:
            # nach „Training beenden" bleiben die Werte stehen; neues Training erst nach Stillstand + Treten
            self._rearm = False
        else:
            self._begin_training()
        self.connected = True
        _LOGGER.warning("Indoor Bike verbunden: %s", self.address)
        async_dispatcher_send(self.hass, self.signal)

    @callback
    def _on_disconnect(self, _client: BleakClient) -> None:
        was = self.connected
        self._stop_countdown()
        if was:
            self._disc_at = time.monotonic()
        self.connected = False
        if was and self._started:
            self._stop_gap_timer()
            self._gap_unsub = async_call_later(self.hass, 1, self._gap_tick)
        self._client = None
        self._last_try = time.monotonic()
        if was:
            _LOGGER.warning("Indoor Bike getrennt: %s", self.address)
        async_dispatcher_send(self.hass, self.signal)

    def _note(self, kind: str, payload: bytearray, values) -> None:
        """Erstes Paket je Datenstrom sichtbar protokollieren (Diagnose)."""
        _LOGGER.debug("%s %s -> %s", kind, bytes(payload).hex(" "), values)
        key = f"{kind}:{bytes(payload[:3]).hex()}"  # je Paketart (Kennzeichen/Flags) einmal
        if key not in self._seen:
            self._seen.add(key)
            _LOGGER.warning(
                "Indoor Bike Paket %s (Flags %s): %s -> %s",
                kind, bytes(payload[:3]).hex(" "), bytes(payload).hex(" "), values,
            )

    def _note_capability(self, name: str) -> None:
        """Optionales Feld erstmals gesehen: merken (für Sensor und Editor der Karte)."""
        if name in self.capabilities:
            return
        self.capabilities.add(name)
        _LOGGER.warning("Indoor Bike liefert optional: %s", name)
        if self.storage is not None:
            self.hass.loop.call_soon_threadsafe(
                self.hass.async_create_task, self.storage.async_add_capability(self.address, name)
            )

    def _on_data(self, _char, payload: bytearray) -> None:
        try:
            parse, normalize = PARSERS[self.profile["parser"]]
            raw = parse(bytes(payload))
            values = normalize(raw)
            self._note(self.profile["parser"], payload, raw)
            out: dict = {}
            if "power" in values:
                out["power"] = values["power"]
                if self._started and self._cd_end is None and values["power"] > 0:
                    self._stats["p_sum"] += values["power"]
                    self._stats["p_n"] += 1
                    self._stats["max_power"] = max(self._stats["max_power"], values["power"])
            if "resistance" in values:
                out["resistance"] = values["resistance"]
                self._note_capability("resistance")
            if "speed" in values:
                now = time.monotonic()
                speed = values["speed"]
                steps = values["cadence"]
                if self._ended:
                    # nach „Training beenden" erst nach Stillstand wieder bereit; Ausrollen zählt nicht
                    if speed <= 0 and steps <= 0:
                        self._rearm = True
                    elif self._rearm:
                        self._begin_training()  # Treten nach Stillstand startet ein neues Training
                        now = time.monotonic()
                last, self._last_speed_ts = self._last_speed_ts, now
                dt = 0.0 if last is None else min(now - last, MAX_STEP)
                if self._cd_end is None and not self._ended and (speed > 0 or steps > 0):
                    self._stats["max_speed"] = max(self._stats["max_speed"], speed)
                    self._stats["c_sum"] += steps
                    self._stats["c_n"] += 1
                    self._stats["max_cad"] = max(self._stats["max_cad"], steps)
                    self._training_time += dt
                    self._distance += speed / 3.6 * dt
                    eff = float(self.entry.options.get(CONF_EFFICIENCY, EFFICIENCY_DEFAULT)) / 100
                    self._kcal += (self.data.get("power") or 0) * dt / 1000 / (4.184 * eff)
                    self._last_active = now
                out.update(
                    speed=speed,
                    cadence=steps,
                    training_time=round(self._training_time),
                    distance=round(self._distance, 1),
                    calories=round(self._kcal, 1),
                )
                if self._training_time > 0:
                    out["avg_speed"] = round(
                        self._distance / self._training_time * 3.6, 2
                    )
            self._update(out)
        except Exception:  # noqa: BLE001
            _LOGGER.exception("Fehler bei Trainerdaten: %s", bytes(payload).hex(" "))

    def _update(self, values: dict) -> None:
        if not values:
            return
        self.data.update(values)
        self.hass.loop.call_soon_threadsafe(
            async_dispatcher_send, self.hass, self.signal
        )
