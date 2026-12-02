# HA Indoor Bike BLE

[![Home Assistant Marketplace](https://img.shields.io/badge/Home%20Assistant-Marketplace-blue.svg)](https://www.home-assistant.io/integrations/marketplace/)
![Version](https://img.shields.io/badge/version-0.12.7-blue)

<a href="https://www.buymeacoffee.com/tomreim0s" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-blue.png" alt="Buy Me a Coffee" style="height: 60px !important;width: 217px !important;" ></a>

[Deutsche Version](README.de.md)

A Home Assistant integration with a dashboard card for Bluetooth cross trainers and indoor bikes (FTMS): speed, cadence, power, distance, calories, watts per kg, training time, power zones, users, goals and programs, and saved trainings with a history chart.

> **Pre-release (0.12.x).** Only the JC303/308/309/312 cross trainer has been tested on a real device so far. **Testers and helpers wanted**, see below.

![Cockpit layout](docs/cockpit.png)

## Features

- Connects over Bluetooth with automatic reconnect and a countdown before the start
- Sensors: connection, training status, countdown, user, training time, speed, average speed, distance, cadence, power, calories, watts per kg, power zone, goal
- Several users (and a guest) with height, weight, birth year and a power reference (FTP) for the zones Z1 to Z7
- Goals and programs (up to 40 steps)
- Trainings are saved when they end (from 30 s), history as CSV in `/config/indoor_bike_ble/trainings/`
- Calories from power × time (efficiency adjustable, 15 to 35 %)
- The card registers itself, no dashboard resource needed
- Three layouts (Standard, Compact, Cockpit) and two styles (Standard, Morph-Metal), chosen per user
- Gauges and tiles can be re-ordered by drag and drop
- Visual editor, German and English

## Installation

### MARKETPLACE (custom repository)

[![Open your Home Assistant instance and open this repository in HACS.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=Schwippser&repository=indoor_bike_ble&category=integration)

1. MARKETPLACE → ⋮ → **Custom repositories**
2. Repository: `https://github.com/Schwippser/indoor_bike_ble`, category **Integration**
3. Install **HA Indoor Bike BLE**. Prereleases are only offered if "Show beta versions" is enabled for the repository.
4. Restart Home Assistant and reload the browser (clear cache if needed).

### Manual

1. Copy the folder `custom_components/indoor_bike_ble` to `/config/custom_components/`
2. Restart Home Assistant

### Setup

Settings → Devices & services → Add integration → **Indoor Bike BLE**. The trainer must be switched on and in Bluetooth range (disconnect it from your phone first). Your Home Assistant needs Bluetooth (own adapter or Bluetooth proxy).

## Usage

Add the card to a dashboard:

```yaml
type: custom:ha-heimtrainer-card
```

Press Ctrl+F5 in the browser after an update. The menu ☰ next to the user name opens trainings, users and the display settings (style, layout, large clock).

![Chart](docs/diagramm.png)

The layout adapts to the width, also on a phone:

![Phone](docs/handy.png)

## Supported devices

| Profile | Devices | Status |
| --- | --- | --- |
| JC30x | Cross trainer JC303, JC308, JC309, JC312 | tested |
| Detect automatically | Any device with FTMS (cross trainer or indoor bike) | untested |
| FTMS cross trainer / FTMS indoor bike | generic, fixed data type | untested |
| Domyos | Domyos-EL… and Domyos-Bike… | untested |
| Domyos EL500 | own protocol | does not work |

Some manufacturers do not follow FTMS strictly. Own profiles can be added in `/config/indoor_bike_ble/manufacturers.json` (the same `id` overrides a built-in profile).

## Testers wanted

Do you own a Bluetooth cross trainer or indoor bike? Please report in an [issue](https://github.com/Schwippser/indoor_bike_ble/issues):

1. The Bluetooth name of the device (as shown in Home Assistant)
2. Manufacturer and model
3. Whether it connects and whether the values are plausible (attach the log entry if it does not work)

## Helpers wanted

- Record Bluetooth names and data packets of further devices (for example with nRF Connect)
- Write and check manufacturer profiles
- New device types (treadmill, rowing machine)
- README, translations, screenshots

## Known limitations

- The reload button ⟳ in the card reloads the integration. Home Assistant only allows this for administrators, and reloading ends a running training.
- The zone display and the pulsing power gauge need an FTP value in the user profile.
- The JC30x sends no resistance and no heart rate.
- User rights are not enforced yet: every user who can use the card can create or delete users, trainings and programs.

## Development

`python3 tests/test_parser.py` checks the data packets of the devices.

## License

MIT, see [LICENSE](LICENSE).
