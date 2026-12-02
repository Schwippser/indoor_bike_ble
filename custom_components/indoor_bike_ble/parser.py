"""Parser für FTMS-Notifications (Indoor Bike Data 0x2AD2, Cross Trainer Data 0x2ACE)."""
from __future__ import annotations


def parse_indoor_bike(data: bytes) -> dict:
    """Indoor Bike Data nach Bluetooth-FTMS-Spezifikation (Flags uint16)."""
    if len(data) < 2:
        return {}
    flags = int.from_bytes(data[0:2], "little")
    i = 2
    out: dict = {}

    def take(n: int) -> bytes | None:
        nonlocal i
        if i + n > len(data):
            return None
        b = data[i:i + n]
        i += n
        return b

    if not flags & 0x0001:  # Instantaneous Speed
        b = take(2)
        if b is None:
            return out
        out["speed"] = int.from_bytes(b, "little") * 0.01
    if flags & 0x0002:  # Average Speed
        b = take(2)
        if b is None:
            return out
        out["avg_speed"] = int.from_bytes(b, "little") * 0.01
    if flags & 0x0004:  # Instantaneous Cadence (0,5 rpm)
        b = take(2)
        if b is None:
            return out
        out["cadence"] = int.from_bytes(b, "little") * 0.5
    if flags & 0x0008:  # Average Cadence
        b = take(2)
        if b is None:
            return out
        out["avg_cadence"] = int.from_bytes(b, "little") * 0.5
    if flags & 0x0010:  # Total Distance (m, uint24)
        b = take(3)
        if b is None:
            return out
        out["distance"] = int.from_bytes(b, "little")
    if flags & 0x0020:  # Resistance Level
        b = take(2)
        if b is None:
            return out
        out["resistance"] = int.from_bytes(b, "little", signed=True)
    if flags & 0x0040:  # Instantaneous Power (W, sint16)
        b = take(2)
        if b is None:
            return out
        out["power"] = int.from_bytes(b, "little", signed=True)
    if flags & 0x0080:  # Average Power
        b = take(2)
        if b is None:
            return out
        out["avg_power"] = int.from_bytes(b, "little", signed=True)
    if flags & 0x0100:  # Expended Energy: total kcal, per hour, per minute
        b = take(5)
        if b is None:
            return out
        total = int.from_bytes(b[0:2], "little")
        if total != 0xFFFF:
            out["energy"] = total
    if flags & 0x0200:  # Heart Rate
        b = take(1)
        if b is None:
            return out
        out["heart_rate"] = b[0]
    if flags & 0x0400:  # Metabolic Equivalent
        if take(1) is None:
            return out
    if flags & 0x0800:  # Elapsed Time (s)
        b = take(2)
        if b is None:
            return out
        out["elapsed_time"] = int.from_bytes(b, "little")
    return out


def parse_cross_trainer(data: bytes) -> dict:
    """Cross Trainer Data (Flags uint24); liefert nur Zeit, Schritte, Leistung."""
    if len(data) < 3:
        return {}
    flags = int.from_bytes(data[0:3], "little")
    i = 3
    out: dict = {}

    def take(n: int) -> bytes | None:
        nonlocal i
        if i + n > len(data):
            return None
        b = data[i:i + n]
        i += n
        return b

    if not flags & 0x000001:  # Instantaneous Speed (0,01 km/h)
        b = take(2)
        if b is None:
            return out
        out["speed"] = int.from_bytes(b, "little") * 0.01
    if flags & 0x000002 and take(2) is None:
        return out
    if flags & 0x000004 and take(3) is None:
        return out
    if flags & 0x000008:  # Step Count
        b = take(4)
        if b is None:
            return out
        out["steps_per_min"] = int.from_bytes(b[0:2], "little")
    if flags & 0x000010 and take(4) is None:  # Stride Count
        return out
    if flags & 0x000020 and take(4) is None:  # Elevation Gain
        return out
    if flags & 0x000040 and take(4) is None:  # Inclination
        return out
    if flags & 0x000080:  # Resistance Level
        b = take(2)
        if b is None:
            return out
        out["resistance"] = int.from_bytes(b, "little", signed=True)
    if flags & 0x000100:  # Power
        b = take(2)
        if b is None:
            return out
        out["power"] = int.from_bytes(b, "little", signed=True)
    if flags & 0x000200 and take(2) is None:  # Avg Power
        return out
    if flags & 0x000400 and take(5) is None:  # Energy
        return out
    if flags & 0x000800:  # Heart Rate
        b = take(1)
        if b is None:
            return out
        out["heart_rate"] = b[0]
    if flags & 0x001000 and take(1) is None:  # MET
        return out
    if flags & 0x002000:  # Elapsed Time
        b = take(2)
        if b is None:
            return out
        out["elapsed_time"] = int.from_bytes(b, "little")
    return out


def normalize_cross_trainer(values: dict) -> dict:
    """Gemeinsame Schlüssel: speed, cadence, power (nur was im Paket steht)."""
    out: dict = {}
    if "power" in values:
        out["power"] = values["power"]
    if "resistance" in values:
        out["resistance"] = values["resistance"]
    if "speed" in values:
        out["speed"] = values["speed"]
        out["cadence"] = values.get("steps_per_min", 0)
    return out


def normalize_indoor_bike(values: dict) -> dict:
    out: dict = {}
    if "power" in values:
        out["power"] = values["power"]
    if "resistance" in values:
        out["resistance"] = values["resistance"]
    if "speed" in values:
        out["speed"] = values["speed"]
        out["cadence"] = values.get("cadence", 0)
    return out


PARSERS = {
    "ftms_cross_trainer": (parse_cross_trainer, normalize_cross_trainer),
    "ftms_indoor_bike": (parse_indoor_bike, normalize_indoor_bike),
}


def parse_heart_rate(data: bytes) -> int | None:
    """Heart Rate Measurement (0x2A37)."""
    if len(data) < 2:
        return None
    return int.from_bytes(data[1:3], "little") if data[0] & 0x01 else data[1]
