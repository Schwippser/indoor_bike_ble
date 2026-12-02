DOMAIN = "indoor_bike_ble"
UUID_INDOOR_BIKE = "00002ad2-0000-1000-8000-00805f9b34fb"
UUID_CROSS_TRAINER = "00002ace-0000-1000-8000-00805f9b34fb"
UUID_HEART_RATE = "00002a37-0000-1000-8000-00805f9b34fb"
SERVICE_FTMS = "00001826-0000-1000-8000-00805f9b34fb"
USERS_SIGNAL = f"{DOMAIN}_users"  # Benutzerdaten geändert
COUNTDOWN_DEFAULT = 10  # Sekunden Countdown nach dem Verbinden (einstellbar)
CONF_COUNTDOWN = "countdown"
CONF_EFFICIENCY = "efficiency"
# Leistungszonen (7 Zonen nach Prozent vom Richtwert/FTP): (obere Grenze in %, Name)
POWER_ZONES = [
    (55, "Aktive Erholung"), (75, "Grundlage"), (90, "Tempo"), (105, "Schwelle"),
    (120, "VO2max"), (150, "Anaerob"), (None, "Neuromuskulär"),
]
EFFICIENCY_DEFAULT = 24  # Prozent: Wirkungsgrad des Körpers für die Kalorienrechnung
RECONNECT_COOLDOWN = 3  # Sekunden zwischen Verbindungsversuchen
