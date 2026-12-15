# Die Innenstadt als Papiermodell

## Ausschnitt

Die Übersicht zeigt 1.240 × 1.120 Meter vom Bahnhof bis zum Schlossstadion.
Die Auswahl orientiert sich am [Rahmenplan Innenstadt der Stadt Grevenbroich](https://www.grevenbroich.de/fileadmin/Strukturwandel/Rahmenplan-Innenstadt_2025_06_10_Praesentation_Beteiligung_web.pdf#page=14).
Die rechteckige Begrenzung ist eine gestalterische Wahl. Sie hat keine administrative Bedeutung.
Am Rand bleiben angeschnittene Gebäude weg. Innerhalb des Ausschnitts bleiben die
horizontalen Entfernungen zwischen den Orten maßstäblich.

| ETRS89 / UTM 32N (EPSG:25832) | West | Süd | Ost | Nord |
| --- | ---: | ---: | ---: | ---: |
| Papiermodell | 330420 | 5661920 | 331660 | 5663040 |
| Abfrage der Katasterdaten mit Rand | 330220 | 5661850 | 331880 | 5663080 |
| Luftbildvergleich Schloss | 331044 | 5662104 | 331194 | 5662224 |

## Quellen

Geobasis NRW, [Datenlizenz Deutschland – Zero – Version 2.0](https://www.govdata.de/dl-de/zero-2-0).
Der Abruf erfolgte am 15. Dezember 2026. Die zugrunde liegenden Vermessungen
und Fortführungen stammen aus unterschiedlichen Zeitpunkten.

| Daten | Verwendung |
| --- | --- |
| [3D-Gebäudemodell LoD2, CityGML](https://www.opengeodata.nrw.de/produkte/geobasis/3dg/lod2_gml/lod2_gml/) | Sechs Kacheln mit Ostwert 330 oder 331 und Nordwert 5661, 5662 oder 5663. Grundflächen, Wände und Dachflächen. |
| [ALKIS vereinfacht](https://www.wfs.nrw.de/geobasis/wfs_nw_alkis_vereinfacht?SERVICE=WFS&REQUEST=GetCapabilities) | Flächennutzung aus `ave:Nutzung`, unter anderem Straßen, Wege, Grünflächen und Erft. |
| [ALKIS im AAA-Modell](https://www.wfs.nrw.de/geobasis/wfs_nw_alkis_aaa-modell-basiert?SERVICE=WFS&REQUEST=GetCapabilities) | Gleise und Brücken aus `adv:AX_Gleis` und `adv:AX_BauwerkImVerkehrsbereich`. |

Das Modell umfasst 2.353 Gebäudeobjekte. Vier davon bilden gemeinsam das
[Alte Schloss](schloss.md). Ihre Umringe dienen der Schattenberechnung.
An ihre Stelle tritt in der Ansicht das eigene Papierschloss mit Fenstern,
Kaminen und gefalteten Bäumen. Das Stadion erhält eine gezeichnete Laufbahn.

Alle Gebäude stehen auf einem ebenen Untergrund. Ihre Höhen beziehen sich
jeweils auf den tiefsten Punkt der Grundfläche. Die Farben, Fenster,
Baumarten und Standorte der 1.449 automatisch verteilten Bäume sind
gestalterische Annäherungen. Am Schloss kommen neun von Hand gesetzte Bäume
hinzu. Das Modell eignet sich zum Erkunden, für Vermessungen sind die
Originaldaten maßgeblich.

## Daten neu aufbereiten

Für einen neuen Import werden Python 3, lxml, NumPy, Shapely ab 2,
mapbox-earcut und Pillow benötigt. Der Import ist unabhängig vom normalen
Build. Aus dem Projektverzeichnis unter Debian mit den passenden Paketversionen
genügen folgende Befehle.

```sh
sudo apt-get install python3-lxml python3-numpy python3-shapely python3-mapbox-earcut python3-pil
python3 tools/import-city.py
npm run build
npm run profile
```

Das Skript speichert die Originalantworten unter
`node_modules/.cache/grevenbroich/nrw`. Ein Pfad als erstes Argument wählt
ein anderes Verzeichnis. Ein leeres Verzeichnis erzwingt einen neuen Abruf.
Die Dienste werden fortgeschrieben. Für einen identischen Datenstand sollten
die Originalantworten aufbewahrt werden. Vor der Übernahme neuer Daten die
vier Schlosskennungen, die Höhenbegrenzung der räumlichen Auswahl und die
Blickpunkte in der Vorschau prüfen.

Der Import schreibt vier Dateien nach `public/innenstadt/`.

- `stadt.bin` enthält die gzip-komprimierten Geometrieblöcke.
- `boden.webp` enthält den Plan mit Kontakt- und Schlagschatten bei 2,5 Pixeln je Meter.
- `druck.png` enthält die gedruckten Fassadenelemente.
- `schatten.png` enthält den weichen Schatten der gesamten Unterlage.
