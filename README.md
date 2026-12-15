# Grevenbroich virtuell

Ein drehbares Modell aus Papier. In der Studie **An der Erft** stehen ein Haus,
sechs Bäume und eine kleine Brücke. Unterhalb der Brücke liegt ein gefaltetes Boot.
Die **Papierstadt** setzt 1.000 Varianten dieser Szene zu einer Testwelt zusammen.

Die Motive sind frei gestaltet. Die Anordnung dient der Leistungsmessung. Sie trifft
keine Aussage über die tatsächliche Lage von Gebäuden oder über frühere Zustände
Grevenbroichs.

## Lokal starten

Node.js ab 24 und npm genügen. Der erste Start berechnet das Licht.

```sh
npm ci
npm run dev
```

| Aktion | Bedienung |
| --- | --- |
| Alle 1.000 Platten einblenden | Rastersymbol oder W |
| Eine Platte heranholen | Doppelklick in der Übersicht |
| Drehen und neigen | Ziehen mit einem Finger, Maus oder Pfeiltasten |
| Zoomen | Mausrad, zwei Finger oder Plus und Minus |
| Verschieben | Rechte Maustaste, Umschalt und Ziehen oder zwei Finger |
| Zur Papierstadt zurückkehren | Haussymbol oder 0 |
| Einzelstudie und Nahansichten | Auswahl unten links |
| Aktiven Renderer, sichtbare Platten, Detailstufe und Auflösung prüfen | Info-Symbol |

## Entwicklung

- `npm run check` prüft Typen, Geometrie, Projektion, Weltaufteilung und Datenmodell.
- `npm run bake` berechnet nach Änderungen am Modell die drei Detailstufen und Lichtatlanten. Danach die Vorschau neu laden.
- `npm run build` erzeugt eine statische Seite in `dist/` und prüft die Budgets.
- `npm run preview` startet die gebaute Fassung.
- `npm run profile` vergleicht sechs Kamerafahrten bei fester Auflösung und prüft die Schatten.
- `npm run bench` testet die gebaute Fassung im Browser mit adaptiver Auflösung.

Für die beiden letzten Befehle muss lokal Chrome vorhanden sein.
Mit `CHROME_BIN` lässt sich ein abweichender Pfad angeben.
[Architektur und Messergebnisse](docs/architektur.md) beschreiben die Grenzen der Studie.

Die Seite bezieht alle Daten und Schriften vom eigenen Server. Sie speichert
keine Einstellungen und sendet keine Messdaten. Die Lizenzen von Fraunces und
DM Sans liegen nach dem Build in `dist/licenses/`.
