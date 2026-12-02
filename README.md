# Indoor Bike BLE für Home Assistant

Bluetooth-Integration und Karte für Crosstrainer und Indoor-Bikes (FTMS) in Home Assistant: Geschwindigkeit, Trittfrequenz, Leistung, Strecke, Kalorien, Watt pro kg, Trainingszeit, Leistungszonen, Benutzer, Ziele und Programme, gespeicherte Trainings mit Verlaufsdiagramm.

> **Vorab-Version (0.12.x).** Getestet ist bisher nur der Crosstrainer JC303/308/309/312. **Tester und Helfer gesucht**, siehe unten.

![Cockpit-Layout](docs/cockpit.png)

## Funktionen
- Verbindet sich per Bluetooth, mit automatischer Wiederverbindung und Countdown vor dem Start
- Sensoren: Verbindung, Trainingsstatus, Countdown, Benutzer, Trainingszeit, Geschwindigkeit, Durchschnittsgeschwindigkeit, Strecke, Trittfrequenz, Leistung, Kalorien, Watt pro kg, Leistungszone, Ziel
- Mehrere Benutzer (und Gast) mit Größe, Gewicht, Geburtsjahr und Leistungs-Richtwert (FTP) für die Zonen Z1–Z7
- Ziele und Programme (bis zu 40 Stufen)
- Trainings werden beim Beenden gespeichert (ab 30 s), Verlauf als CSV unter `/config/indoor_bike_ble/trainings/`
- Kalorien aus Leistung × Zeit (Wirkungsgrad einstellbar, 15–35 %)
- Karte `ha-heimtrainer-card` registriert sich selbst, kein Eintrag unter Ressourcen nötig

## Die Karte
Drei Layouts (Standard, Kompakt, Cockpit) und zwei Stile (Standard, Morph-Metall), pro Benutzer wählbar. Die Instrumente lassen sich per Drag & Drop umsortieren; im Cockpit steht das erste Instrument groß in der Mitte.

![Diagramm](docs/diagramm.png)

Das Layout passt sich der Breite an, auch auf dem Handy:

![Handy](docs/handy.png)

## Installation
**Über HACS (empfohlen):**
1. HACS → Integrationen → ⋮ → *Benutzerdefinierte Repositories*
2. Repository-URL `https://github.com/Schwippser/indoor_bike_ble` eintragen, Kategorie *Integration*
3. „Indoor Bike BLE“ installieren und Home Assistant neu starten

**Manuell:** Den Ordner `custom_components/indoor_bike_ble` nach `/config/custom_components/` kopieren und Home Assistant neu starten.

Danach: Einstellungen → Geräte & Dienste → Integration hinzufügen → „Indoor Bike BLE“. Der Trainer muss eingeschaltet und in Bluetooth-Reichweite sein (Handy-Verbindung vorher trennen). Dein Home Assistant braucht Bluetooth (eigener Adapter oder Bluetooth-Proxy).

Karte ins Dashboard: Karte hinzufügen → „Heimtrainer“ (`type: custom:ha-heimtrainer-card`). Nach einem Update im Browser einmal Strg+F5 drücken.

## Unterstützte Geräte
| Profil | Geräte | Stand |
|---|---|---|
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

## Hinweise
- Der Knopf ⟳ in der Karte lädt die Integration neu. Home Assistant erlaubt das nur Administratoren; ein Neuladen beendet auch ein laufendes Training.
- Zonen-Anzeige und das Pulsieren der Leistungs-Anzeige brauchen einen FTP-Wert im Benutzerprofil.
- Der JC30x liefert keinen Widerstand und keine Handpuls-Werte.
- **Bekannt:** Die Benutzerrechte (wer Benutzer, Trainings oder Programme löschen darf) werden noch nicht durchgesetzt; jeder Benutzer mit Zugriff auf die Karte kann sie nutzen.

## Entwicklung
`python3 tests/test_parser.py` prüft die Datenpakete der Geräte.

Lizenz: MIT
