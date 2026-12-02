"""Sensoren des Indoor-Trainers."""
from __future__ import annotations

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorEntityDescription,
    SensorStateClass,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import UnitOfLength, UnitOfPower, UnitOfSpeed, UnitOfTime
from homeassistant.core import HomeAssistant, ServiceCall, callback
from homeassistant.helpers.device_registry import CONNECTION_BLUETOOTH, DeviceInfo
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import DOMAIN, POWER_ZONES, USERS_SIGNAL
from .manager import BikeManager
from .services_goals import async_register_goal_services
from .services_users import async_register_user_services
from .storage import BikeStorage, async_get_storage
from .frontend import async_register_card

DESCRIPTIONS = (
    SensorEntityDescription(
        key="speed", translation_key="speed", name="Geschwindigkeit",
        native_unit_of_measurement=UnitOfSpeed.KILOMETERS_PER_HOUR,
        device_class=SensorDeviceClass.SPEED, state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=1,
    ),
    SensorEntityDescription(
        key="avg_speed", name="Durchschnittsgeschwindigkeit",
        native_unit_of_measurement=UnitOfSpeed.KILOMETERS_PER_HOUR,
        device_class=SensorDeviceClass.SPEED, state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=1,
    ),
    SensorEntityDescription(
        key="cadence", name="Trittfrequenz",
        native_unit_of_measurement="rpm", state_class=SensorStateClass.MEASUREMENT,
        icon="mdi:rotate-right", suggested_display_precision=0,
    ),
    SensorEntityDescription(
        key="power", name="Leistung",
        native_unit_of_measurement=UnitOfPower.WATT,
        device_class=SensorDeviceClass.POWER, state_class=SensorStateClass.MEASUREMENT,
    ),
    SensorEntityDescription(
        key="distance", name="Strecke",
        native_unit_of_measurement=UnitOfLength.METERS,
        device_class=SensorDeviceClass.DISTANCE, state_class=SensorStateClass.TOTAL_INCREASING,
        suggested_unit_of_measurement=UnitOfLength.KILOMETERS, suggested_display_precision=2,
    ),
    SensorEntityDescription(
        key="calories", name="Kalorien",
        native_unit_of_measurement="kcal", state_class=SensorStateClass.MEASUREMENT,
        icon="mdi:fire", suggested_display_precision=0,
    ),
    SensorEntityDescription(
        key="training_time", name="Trainingszeit",
        native_unit_of_measurement=UnitOfTime.SECONDS,
        device_class=SensorDeviceClass.DURATION, state_class=SensorStateClass.TOTAL_INCREASING,
        suggested_display_precision=0,
    ),
)

OPTIONAL = {
    "resistance": SensorEntityDescription(
        key="resistance", name="Widerstand",
        state_class=SensorStateClass.MEASUREMENT, icon="mdi:tune-vertical",
    ),
}


async def async_setup_entry(
    hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    manager: BikeManager = hass.data[DOMAIN][entry.entry_id]
    storage = await async_get_storage(hass)
    manager.storage = storage
    async_register_user_services(hass)
    async_register_goal_services(hass)
    await async_register_card(hass)
    if not hass.services.has_service(DOMAIN, "end_training"):
        async def _end_training(_call: ServiceCall) -> None:
            for m in hass.data.get(DOMAIN, {}).values():
                m.end_training()

        hass.services.async_register(DOMAIN, "end_training", _end_training)
    async_add_entities(
        [ConnectionSensor(manager), ActiveUserSensor(manager, storage), TrainingStateSensor(manager), CountdownSensor(manager), WattPerKgSensor(manager, storage), PowerZoneSensor(manager, storage), GoalSensor(manager, storage), *(BikeSensor(manager, d) for d in DESCRIPTIONS)]
    )

    # Optionale Sensoren: nur anlegen, wenn der Trainer das Feld wirklich liefert
    manager.capabilities.update(storage.capabilities(manager.address))
    added: set[str] = set()

    @callback
    def _add_optional() -> None:
        for key, desc in OPTIONAL.items():
            if key in manager.capabilities and key not in added:
                added.add(key)
                async_add_entities([BikeSensor(manager, desc)])

    _add_optional()
    entry.async_on_unload(async_dispatcher_connect(hass, manager.signal, _add_optional))


class BikeSensor(SensorEntity):
    _attr_has_entity_name = True
    _attr_should_poll = False

    def __init__(self, manager: BikeManager, description: SensorEntityDescription) -> None:
        self._m = manager
        self.entity_description = description
        self._attr_unique_id = f"{manager.address}_{description.key}"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, manager.address)},
            connections={(CONNECTION_BLUETOOTH, manager.address)},
            name=manager.name,
            manufacturer="Indoor Bike (FTMS)",
        )

    @property
    def available(self) -> bool:
        return self._m.data_available

    @property
    def native_value(self):
        if self.entity_description.key == "training_time":
            return self._m.training_time_now
        return self._m.data.get(self.entity_description.key)

    async def async_added_to_hass(self) -> None:
        self.async_on_remove(
            async_dispatcher_connect(self.hass, self._m.signal, self._handle)
        )

    @callback
    def _handle(self) -> None:
        self.async_write_ha_state()


class ConnectionSensor(BikeSensor):
    """Verbindungsstatus zum Trainer (immer verfügbar)."""

    _ICONS = {
        "Verbunden": "mdi:bluetooth-connect",
        "Verbindet": "mdi:bluetooth-transfer",
        "Getrennt": "mdi:bluetooth-off",
    }

    def __init__(self, manager: BikeManager) -> None:
        super().__init__(
            manager,
            SensorEntityDescription(
                key="connection", name="Verbindung",
                device_class=SensorDeviceClass.ENUM,
                options=["Verbunden", "Verbindet", "Getrennt"],
            ),
        )

    @property
    def available(self) -> bool:
        return True

    @property
    def native_value(self):
        return self._m.status

    @property
    def icon(self) -> str:
        return self._ICONS[self._m.status]


class CountdownSensor(BikeSensor):
    """Restsekunden bis zum Trainingsbeginn (0 = Training läuft)."""

    _attr_icon = "mdi:timer-sand"

    def __init__(self, manager: BikeManager) -> None:
        super().__init__(
            manager,
            SensorEntityDescription(
                key="countdown", name="Countdown",
                native_unit_of_measurement=UnitOfTime.SECONDS,
                suggested_display_precision=0,
            ),
        )

    @property
    def available(self) -> bool:
        return True

    @property
    def native_value(self):
        return self._m.countdown_left


class TrainingStateSensor(BikeSensor):
    """Trainingsstatus: Bereit, Countdown, Läuft oder Beendet."""

    def __init__(self, manager: BikeManager) -> None:
        super().__init__(
            manager,
            SensorEntityDescription(
                key="training_state", name="Trainingsstatus",
                device_class=SensorDeviceClass.ENUM,
                options=["Bereit", "Countdown", "Läuft", "Beendet"],
                icon="mdi:timer-outline",
            ),
        )

    @property
    def available(self) -> bool:
        return True

    @property
    def native_value(self):
        return self._m.training_state

    @property
    def extra_state_attributes(self):
        m = self._m
        return {
            "training_start": m.train_start.isoformat(timespec="seconds") if m.train_start else None,
            "training_end": m.train_end.isoformat(timespec="seconds") if m.train_end else None,
        }


class WattPerKgSensor(BikeSensor):
    """Leistung bezogen auf das Gewicht des aktiven Benutzers (W/kg)."""

    _attr_icon = "mdi:weight-kilogram"

    def __init__(self, manager: BikeManager, storage: BikeStorage) -> None:
        super().__init__(
            manager,
            SensorEntityDescription(
                key="watt_per_kg", name="Watt pro kg",
                native_unit_of_measurement="W/kg", state_class=SensorStateClass.MEASUREMENT,
                suggested_display_precision=2,
            ),
        )
        self._storage = storage

    def _weight(self):
        user = self._storage.active_user
        try:
            w = float(user.get("weight_kg")) if user else 0.0
        except (TypeError, ValueError):
            w = 0.0
        return w if w > 0 else None

    @property
    def available(self) -> bool:
        return self._m.data_available and self._weight() is not None

    @property
    def native_value(self):
        power, weight = self._m.data.get("power"), self._weight()
        if power is None or weight is None:
            return None
        return round(max(power, 0) / weight, 2)

    async def async_added_to_hass(self) -> None:
        await super().async_added_to_hass()
        self.async_on_remove(async_dispatcher_connect(self.hass, USERS_SIGNAL, self._handle))


class PowerZoneSensor(BikeSensor):
    """Leistungszone 1-7 nach Prozent vom Richtwert (FTP) des aktiven Benutzers."""

    _attr_icon = "mdi:speedometer"

    def __init__(self, manager: BikeManager, storage: BikeStorage) -> None:
        super().__init__(
            manager,
            SensorEntityDescription(key="power_zone", name="Leistungszone", state_class=SensorStateClass.MEASUREMENT),
        )
        self._storage = storage

    def _ftp(self):
        user = self._storage.active_user
        try:
            f = float(user.get("ftp_w")) if user else 0.0
        except (TypeError, ValueError):
            f = 0.0
        return f if f > 0 else None

    def _zone(self):
        power, ftp = self._m.data.get("power"), self._ftp()
        if power is None or ftp is None or power <= 0:
            return None, None
        pct = power / ftp * 100
        for i, (upper, name) in enumerate(POWER_ZONES, start=1):
            if upper is None or pct <= upper:
                return i, pct
        return None, pct

    @property
    def available(self) -> bool:
        return self._m.data_available and self._ftp() is not None

    @property
    def native_value(self):
        return self._zone()[0]

    @property
    def extra_state_attributes(self):
        zone, pct = self._zone()
        ftp = self._ftp()
        attrs: dict = {"ftp_w": ftp, "zones": [{"zone": i, "name": n, "upper_percent": u,
                       "upper_w": round(ftp * u / 100) if ftp and u else None} for i, (u, n) in enumerate(POWER_ZONES, start=1)]}
        if zone:
            attrs.update(zone_name=POWER_ZONES[zone - 1][1], percent_ftp=round(pct))
        return attrs

    async def async_added_to_hass(self) -> None:
        await super().async_added_to_hass()
        self.async_on_remove(async_dispatcher_connect(self.hass, USERS_SIGNAL, self._handle))


class GoalSensor(BikeSensor):
    """Fortschritt des Ziels in Prozent; Attribute: Ziel, Programm, Stufen und alle gespeicherten Programme."""

    _attr_icon = "mdi:flag-checkered"

    def __init__(self, manager: BikeManager, storage: BikeStorage) -> None:
        super().__init__(
            manager,
            SensorEntityDescription(
                key="goal", name="Ziel", native_unit_of_measurement="%",
                state_class=SensorStateClass.MEASUREMENT, suggested_display_precision=0,
            ),
        )
        self._storage = storage

    @property
    def available(self) -> bool:
        return True

    @property
    def native_value(self):
        status = self._m.goal_status()
        return status["progress"] if status else None

    @property
    def extra_state_attributes(self):
        attrs: dict = {
            "programs": [
                {"id": p["id"], "name": p["name"], "steps": p["steps"],
                 "total_s": sum(s["duration_s"] for s in p["steps"])}
                for p in self._storage.programs.values()
            ],
            "goal": self._storage.goal,
        }
        status = self._m.goal_status()
        if status:
            attrs.update(status)
        return attrs

    async def async_added_to_hass(self) -> None:
        await super().async_added_to_hass()
        self.async_on_remove(async_dispatcher_connect(self.hass, USERS_SIGNAL, self._handle))


class ActiveUserSensor(BikeSensor):
    """Aktiver Benutzer (oder Gast); die Attribute enthalten Profil und alle Benutzer."""

    _attr_icon = "mdi:account"

    def __init__(self, manager: BikeManager, storage: BikeStorage) -> None:
        super().__init__(manager, SensorEntityDescription(key="active_user", name="Benutzer"))
        self._storage = storage

    @property
    def available(self) -> bool:
        return True

    @property
    def native_value(self):
        user = self._storage.active_user
        return user["name"] if user else "Gast"

    @property
    def extra_state_attributes(self):
        user = self._storage.active_user
        attrs: dict = {
            "user_id": user["id"] if user else None,
            "users": [{"id": u["id"], "name": u["name"]} for u in self._storage.users.values()],
            "training_count": len(self._storage.trainings_of(user["id"] if user else "Gast")),
            "tile_order": self._storage.tile_order,
            "display": self._storage.display,
        }
        if user:
            attrs.update(
                gender=user.get("gender"), height_cm=user.get("height_cm"),
                weight_kg=user.get("weight_kg"), birth_year=user.get("birth_year"), ftp_w=user.get("ftp_w"),
                age=self._storage.user_age(user),
            )
        return attrs

    async def async_added_to_hass(self) -> None:
        await super().async_added_to_hass()
        self.async_on_remove(async_dispatcher_connect(self.hass, USERS_SIGNAL, self._handle))
