# Grevenbroich virtuell

[Die Grevenbroicher Innenstadt im Browser öffnen](https://manuelkiessling.github.io/grevenbroich-virtuell/)

Die Papierstadt reicht vom Bahnhof bis zum Schlossstadion. Die Erft, die
Straßen, das Gelände und 2.353 Gebäudeobjekte folgen den offenen Geodaten
von Geobasis NRW. Die Höhen haben denselben Maßstab wie die Entfernungen.
Die einfachen Häuser bestehen aus unbedrucktem Karton. Am Schloss sind
auch Fenster und Läden aus einzelnen Papierstücken zusammengesetzt.

## Vom Stadtmodell ins Alte Schloss

1. Wähle die kleine Uhr am Schloss. Beim Näherkommen öffnet sich daraus
   das Schild **Zeitreise · Altes Schloss**. Liegt das Schloss außerhalb des Bildes, führt **Zum Schloss**
   wieder dorthin.
2. Die Kamera fliegt zum Schloss. Blickrichtung und Neigung bleiben erhalten.
   Die Stadt blendet aus. Jetzt lässt sich das Ensemble allein erkunden.
3. Wähle **Hof** und bewege den Zeitregler vom Ensemble zum Palas und zurück.
   Die Westflügel wachsen aus dem Boden, Dächer falten sich auf und Kamine
   folgen. Der Gegenpfeil kehrt die Bewegung auch unterwegs um.
4. Das Infosymbol neben dem Jahr erklärt die Vorlagen und Annahmen für den
   Palas von 1909 und das Ensemble von 2025.
5. **Bildvergleich** zeigt den Giebel 1909 und 2008 und vier Luftbilder zwischen
   1954 und 2025. Unter **Luftbilder → Papiermodell** lässt sich der
   maßstäbliche Stadtplanausschnitt mit dem Luftbild von 2025 vergleichen.
6. **Papiermodell** oder Escape führt vom Schloss zur ursprünglichen Stadtansicht
   zurück. Bei reduzierter Bewegung entfallen die Kamerafahrten.

| Aktion | Bedienung |
| --- | --- |
| Vorwärts und zurück in Blickrichtung | W und S oder ↑ und ↓ |
| Seitwärts fahren | A und D oder ← und → |
| Drehen und neigen | Strg halten und ziehen (Windows und Linux), ⌘ halten und ziehen (macOS). Auch mit Umschalt beim Ziehen oder mit Umschalt und Pfeiltasten bzw. WASD. |
| Drehen und neigen per Touch | Zwei Finger drehen oder parallel auf und ab streichen |
| Zoomen | Mausrad, zwei Finger oder Plus und Minus |
| Verschieben | Mit der Maus oder einem Finger ziehen |
| Einen Punkt heranholen | Doppelklick |
| Marktplatz, Bahnhof, Stadtpark, Erftufer, Stadion und Schlossansichten | Ortsauswahl unter der Stadt |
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
