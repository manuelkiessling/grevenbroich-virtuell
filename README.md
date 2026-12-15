# Grevenbroich virtuell

[Die Grevenbroicher Innenstadt im Browser öffnen](https://manuelkiessling.github.io/grevenbroich-virtuell/)

Die Papierstadt reicht vom Bahnhof bis zum Schlossstadion. Die Erft, die
Straßen und 2.353 Gebäudeobjekte folgen den offenen Geodaten von Geobasis NRW.

## Vom Stadtmodell ins Alte Schloss

1. Drehe die Stadt und wähle **Zeitreise · Altes Schloss** oder den orangefarbenen
   Punkt am Dach. Liegt das Schloss außerhalb des Bildes, führt **Zum Schloss**
   wieder dorthin.
2. Die Kamera fliegt zum Schloss. Blickrichtung und Neigung bleiben erhalten.
   Die Stadt blendet aus. Jetzt lässt sich das Ensemble allein erkunden.
3. Wähle **Hof** und bewege den Zeitregler vom Ensemble zum Palas und zurück.
   Die Westflügel wachsen aus dem Boden, Dächer falten sich auf und Kamine
   folgen. Der Gegenpfeil kehrt die Bewegung auch unterwegs um.
4. **Foto-3D** eröffnet 19 Zeitstände von 1909 bis 2025. Das Infosymbol neben
   dem Jahr erklärt die jeweilige Datengrundlage. Das **Detailmodell** hat
   zwei Bauzustände. Beim Wechsel der Darstellung bleiben Jahr und Blick erhalten.
5. **Bildvergleich** zeigt den Giebel 1909 und 2008 und vier Luftbilder zwischen
   1954 und 2025. Unter **Luftbilder → Papiermodell** lässt sich der
   maßstäbliche Stadtplanausschnitt mit dem Luftbild von 2025 vergleichen.
6. **Papiermodell** oder Escape führt vom Schloss zur ursprünglichen Stadtansicht
   zurück. Bei reduzierter Bewegung entfallen die Kamerafahrten.

| Aktion | Bedienung |
| --- | --- |
| Drehen und neigen | Ziehen mit einem Finger, Maus oder Pfeiltasten |
| Zoomen | Mausrad, zwei Finger oder Plus und Minus |
| Verschieben | Rechte Maustaste, Umschalt und Ziehen oder zwei Finger |
| Einen Punkt heranholen | Doppelklick |
| Marktplatz, Bahnhof, Stadtpark, Stadion und Schlossansichten | Ortsauswahl unter der Stadt |
| Zur Übersicht | Haussymbol oder 0 |
| Aktiven Renderer, Gebäudezahl und Auflösung prüfen | Infosymbol |

## Lokal starten

Node.js ab 24 und npm genügen. Die aufbereiteten Stadtdaten sind im Repository
enthalten. Der erste Start berechnet die Beleuchtung der Schlossmodelle.

```sh
npm ci
npm run dev
```

## Backend und Veröffentlichung

```sh
npm run build
npm start
```

Der Server hört standardmäßig auf `127.0.0.1:4173`. `HOST` und `PORT` sind
konfigurierbar. Die Vorschau unter `npm run dev` nutzt dieselbe Katalog-API.
Der Build exportiert dieselben JSON-Dokumente nach `dist/api/v1/` für statisches
Hosting. GitHub Pages liefert den Inhalt des separaten Branches `gh-pages` aus.

## Entwicklung

- `npm run check` prüft Typen, Geometrie, Projektionen, Kamerafahrten und Datenmodell.
- `npm run bake` berechnet die Lichtatlanten für das Papierschloss sowie beide Detailmodelle mit ihren Materialien.
- `npm run build` erzeugt die statische Seite in `dist/` und prüft die Größenbudgets.
- `npm run preview` startet die gebaute Fassung.
- `npm run profile` prüft Bildtreue und Rechenzeit bei fester Auflösung.
- `npm run bench` testet die gebaute Fassung in Chrome mit CPU und WebGL 2.

Für die beiden letzten Befehle muss lokal Chrome vorhanden sein.
Mit `CHROME_BIN` lässt sich ein abweichender Pfad angeben.

[Stadtdaten und Import](docs/innenstadt.md) · [Architektur](docs/architektur.md) ·
[Backend und Datenpflege](docs/backend.md) · [Quellen und Rekonstruktion des Schlosses](docs/schloss.md)

Die Seite bezieht alle Daten und Schriften vom eigenen Server. Sie speichert
keine Einstellungen und sendet keine Messdaten. Die Lizenzen von Fraunces und
DM Sans liegen nach dem Build in `dist/licenses/`.
