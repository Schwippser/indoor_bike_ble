# HA Indoor Bike BLE

[![Home Assistant Marketplace](https://img.shields.io/badge/Home%20Assistant-Marketplace-blue.svg)](https://www.home-assistant.io/integrations/marketplace/)
![Version](https://img.shields.io/badge/version-0.12.7-blue)

<a href="https://www.buymeacoffee.com/tomreim0s" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-blue.png" alt="Buy Me a Coffee" style="height: 60px !important;width: 217px !important;" ></a>

[English version](README.md)

Eine Home-Assistant-Integration mit Dashboard-Karte für Bluetooth-Crosstrainer und Indoor-Bikes (FTMS): Geschwindigkeit, Trittfrequenz, Leistung, Strecke, Kalorien, Watt pro kg, Trainingszeit, Leistungszonen, Benutzer, Ziele und Programme sowie gespeicherte Trainings mit Verlaufsdiagramm.

> **Vorab-Version (0.12.x).** Bisher ist nur der Crosstrainer JC303/308/309/312 an einem echten Gerät getestet. **Tester und Helfer gesucht**, siehe unten.

![Cockpit-Layout](docs/cockpit.png)

## Funktionen

- Verbindet sich per Bluetooth, mit automatischer Wiederverbindung und Countdown vor dem Start
- Sensoren: Verbindung, Trainingsstatus, Countdown, Benutzer, Trainingszeit, Geschwindigkeit, Durchschnittsgeschwindigkeit, Strecke, Trittfrequenz, Leistung, Kalorien, Watt pro kg, Leistungszone, Ziel
- Mehrere Benutzer (und Gast) mit Größe, Gewicht, Geburtsjahr und Leistungs-Richtwert (FTP) für die Zonen Z1 bis Z7
- Ziele und Programme (bis zu 40 Stufen)
- Trainings werden beim Beenden gespeichert (ab 30 s), Verlauf als CSV unter `/config/indoor_bike_ble/trainings/`
- Kalorien aus Leistung × Zeit (Wirkungsgrad einstellbar, 15 bis 35 %)
- Die Karte registriert sich selbst, keine Dashboard-Ressource nötig
- Drei Layouts (Standard, Kompakt, Cockpit) und zwei Stile (Standard, Morph-Metall), pro Benutzer wählbar
- Instrumente und Kacheln per Drag & Drop umsortieren
- Visueller Editor, Deutsch und Englisch

## Installation

### MARKETPLACE (benutzerdefiniertes Repository)

[![Open your Home Assistant instance and open this repository in HACS.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=Schwippser&repository=indoor_bike_ble&category=integration)

1. MARKETPLACE → ⋮ → **Benutzerdefinierte Repositories**
2. Repository: `https://github.com/Schwippser/indoor_bike_ble`, Kategorie **Integration**
3. **HA Indoor Bike BLE** installieren. Vorab-Versionen werden nur angeboten, wenn für das Repository "Beta-Versionen anzeigen" aktiviert ist.
4. Home Assistant neu starten und den Browser neu laden (ggf. Cache leeren).

### Manuell

1. Den Ordner `custom_components/indoor_bike_ble` nach `/config/custom_components/` kopieren
2. Home Assistant neu starten

### Einrichtung

Einstellungen → Geräte & Dienste → Integration hinzufügen → **Indoor Bike BLE**. Der Trainer muss eingeschaltet und in Bluetooth-Reichweite sein (vorher vom Handy trennen). Home Assistant braucht Bluetooth (eigener Adapter oder Bluetooth-Proxy).

## Verwendung

Karte im Dashboard hinzufügen:

```yaml
type: custom:ha-heimtrainer-card
```

Nach einem Update im Browser Strg+F5 drücken. Das Menü ☰ neben dem Benutzernamen öffnet Trainings, Benutzer und die Darstellung (Stil, Layout, große Uhr).

![Diagramm](docs/diagramm.png)

Das Layout passt sich der Breite an, auch auf dem Handy:

![Handy](docs/handy.png)

## Unterstützte Geräte

| Profil | Geräte | Stand |
| --- | --- | --- |
| JC30x | Crosstrainer JC303, JC308, JC309, JC312 | getestet |
| Automatisch erkennen | Jedes Gerät mit FTMS (Crosstrainer oder Indoor-Bike) | ungetestet |
| FTMS Crosstrainer / FTMS Indoor-Bike | generisch, feste Datenart | ungetestet |
| Domyos | Domyos-EL… und Domyos-Bike… | ungetestet |
| Domyos EL500 | eigenes Protokoll | geht nicht |

Manche Hersteller halten sich nicht strikt an FTMS. Eigene Profile lassen sich in `/config/indoor_bike_ble/manufacturers.json` ergänzen (gleiche `id` überschreibt ein eingebautes Profil).

## Tester gesucht

Du hast einen Crosstrainer oder ein Indoor-Bike mit Bluetooth? Bitte melde per [Issue](https://github.com/Schwippser/indoor_bike_ble/issues):

1. Bluetooth-Name des Geräts (so wie er in Home Assistant erscheint)
2. Hersteller und Modell
3. Ob es sich verbindet und ob die Werte stimmen (Protokolleintrag anhängen, falls es nicht klappt)

## Helfer gesucht

- Bluetooth-Namen und Datenpakete weiterer Geräte mitschneiden (z. B. mit nRF Connect)
- Hersteller-Profile schreiben und am Gerät prüfen
- Neue Gerätearten (Laufband, Rudergerät)
- README, Übersetzungen, Screenshots

## Bekannte Einschränkungen

- Der Knopf ⟳ in der Karte lädt die Integration neu. Home Assistant erlaubt das nur Administratoren; ein Neuladen beendet auch ein laufendes Training.
- Zonen-Anzeige und das Pulsieren der Leistungs-Anzeige brauchen einen FTP-Wert im Benutzerprofil.
- Der JC30x liefert keinen Widerstand und keinen Puls.
- Benutzerrechte werden noch nicht durchgesetzt: Jeder Benutzer, der die Karte bedienen kann, kann Benutzer, Trainings und Programme anlegen oder löschen.

## Entwicklung

`python3 tests/test_parser.py` prüft die Datenpakete der Geräte.

## Lizenz

MIT, siehe [LICENSE](LICENSE).
