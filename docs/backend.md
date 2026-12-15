# Ortskatalog und HTTP-API

Die Anwendung bezieht alle Informationen zu den Zeitständen eines Ortes mit
einer Anfrage. Bilder und Detailmodelle fordert sie erst an, wenn die Ansicht sie
braucht. Alle URLs im Client sind relativ, damit auch eine Installation unter
einem Unterpfad funktioniert.

## Zuständigkeiten

- `src/domain/catalog.ts` definiert den gemeinsamen Vertrag für Orte, Quellen,
  Zeitstände, Vergleichsreihen und die Zuordnung lokaler Dateien.
- `server/data/schloss.ts` beschreibt die Beobachtungen und die redaktionellen
  Entscheidungen zum Schlossplatz. Datum einer Quelle und dargestelltes Jahr
  sind getrennte Angaben. Änderungen durchlaufen den Git-Verlauf.
- `server/catalog.ts` prüft die Eingaben und erzeugt die lesbaren Dokumente.
  Der Dienst bekommt die Orte und eine Funktion zur Dateiprüfung injiziert.
  Er benötigt weder einen HTTP-Server noch ein bestimmtes Speichersystem.
- `server/http.ts` bindet das Dateisystem an und stellt die Dokumente als
  JSON über GET und HEAD bereit. Der ETag ist der SHA-256 der Antwort.
  Ein passendes `If-None-Match` liefert 304. Unbekannte Orte und Jahre
  liefern 404, Schreibversuche 405.
- `server/start.ts` liefert das gebaute Frontend und die API unter demselben
  Ursprung. Das Vite-Plugin bindet dieselbe API in Entwicklung und Vorschau
  ein und schreibt beim Build alle Dokumente in den statischen Export.
  Bei rein statischem Hosting bestimmt der jeweilige Webserver HTTP-Fehler
  und Cache-Header.
- `src/catalog.ts` lädt den Katalog und zeigt die tatsächlich verwendeten
  Quellen an. Die Renderer lesen gemeinsame Weltkoordinaten und Bilddaten.
  Die Kamera und die aktuelle Auswahl gehören zur lokalen Sitzung.

## Beispiele für Abfragen

| GET | Ergebnis |
| --- | --- |
| `/api/v1/places.json` | Orte mit Anker, Koordinatenbezug sowie Bildjahren und Modelljahren |
| `/api/v1/places/altes-schloss.json` | Vollständiger Ort mit Quellen, Kartenausschnitt, Jahren und Bildreihen |
| `/api/v1/places/altes-schloss/years/1909.json` | Giebelfoto mit Quellenangabe |
| `/api/v1/places/altes-schloss/years/2025.json` | Luftbild mit Quellenangabe |
| `/api/v1/places/altes-schloss/models/palas.json` | Früher Bauzustand mit Referenzjahr und Vorlagen |
| `/api/v1/places/altes-schloss/models/castle.json` | Heutiges Ensemble mit denselben Angaben |
| `/api/v1/places/altes-schloss/comparisons.json` | Zwei zeitlich geordnete Bildreihen mit Quellen |

## Detailmodelle und Vergleichsjahre

Die Ortsübersicht trennt `years` (Bildarchiv) und `modelYears` (Bauzustände).
In den Jahresressourcen enthält `moment` das Bildjahr und die zugehörigen
Quellenkennungen in `images`. In `moments` des vollständigen Orts stehen
dieselben Einträge aufsteigend sortiert. Alle 19 Bildjahre bleiben abrufbar.
Die Vergleichsansicht nutzt je eine Auswahl von Giebel- und Luftbildern.

Die Zeitachse der 3D-Ansicht liest ausschließlich `models`. Jeder Bauzustand
hat sein eigenes Referenzjahr. Zwischen zwei Zuständen liegt genau ein
Schritt auf dem Schieberegler. Die Jahre 1909 und 2025 bezeichnen den
Palas und das heutige Ensemble.

`references` verweist auf mindestens ein Fassadenfoto und eine Geodatenquelle.
Die Modellkennung bezeichnet auch die beim Build erzeugten Dateien unter
`generated/`. Der Build prüft ihre Lesbarkeit, Abmessungen und Gesamtgröße.
So kann die API die redaktionellen Angaben auch vor dem ersten Build prüfen.

## Daten ändern

1. Original, Aufnahmedatum, Lizenz, Urheber und dauerhafte Fundstelle prüfen.
   Medien unter `public/` ablegen. Dateien mit unklaren Rechten bleiben außen vor.
2. Im Quellenbestand des Ortes eine stabile Kennung vergeben. Bei
   Näherungen die verwendeten Bildjahre und unbekannten Flächen nennen.
3. Für neue Orte eine eigene Datenquelle unter `server/data/` anlegen und
   beim Zusammensetzen in `application()` ergänzen. Die Gebäudemodelle sind ortsspezifisch. Der Client bietet derzeit
   genau einen realen Schauplatz an.
4. `npm run check` und `npm run build` prüfen unter anderem doppelte Schlüssel,
   Sortierung, fehlende Dateien, Bildrechtefelder, falsche Quellentypen,
   Rastermaß, zeitliche Konsistenz und Transferbudgets. `npm run bench`
   öffnet den Build in Chrome, schaltet zwischen den Bauzuständen um und prüft die
   Rückkehr in die Papierstadt.

Veröffentlicht wird jeweils ein gemeinsamer Stand von Code und Daten. Der
Server liest den Katalog beim Start und bietet keine Schreibschnittstelle.
Für einen neuen Datenstand werden Build und Serverstart wiederholt.
