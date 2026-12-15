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
| [Digitales Geländemodell DGM1](https://www.opengeodata.nrw.de/produkte/geobasis/hm/dgm1_tiff/dgm1_tiff/) | Sechs GeoTIFFs von 2022 im gleichen Kachelraster. Höhe in Metern über NHN. |
| [ALKIS vereinfacht](https://www.wfs.nrw.de/geobasis/wfs_nw_alkis_vereinfacht?SERVICE=WFS&REQUEST=GetCapabilities) | Flächennutzung aus `ave:Nutzung`, unter anderem Straßen, Wege, Grünflächen und Erft. |
| [ALKIS im AAA-Modell](https://www.wfs.nrw.de/geobasis/wfs_nw_alkis_aaa-modell-basiert?SERVICE=WFS&REQUEST=GetCapabilities) | Gleise und Brücken aus `adv:AX_Gleis` und `adv:AX_BauwerkImVerkehrsbereich`. |

Das Modell umfasst 2.353 Gebäudeobjekte. Vier davon bilden gemeinsam das
[Alte Schloss](schloss.md). Ihre Umringe dienen der Schattenberechnung.
An ihre Stelle tritt in der Ansicht das eigene Papierschloss mit Fenstern,
Kaminen und gefalteten Bäumen. Alle weiteren Häuser bestehen aus schlichten
Wänden und Dachflächen. Die Farben und Standorte der 1.401 automatisch
verteilten Bäume sind gestalterische Annäherungen. Am Schloss kommen neun
von Hand gesetzte Bäume hinzu.

## Höhen und Papierlagen

Im Ausschnitt liegen 1.388.800 Höhenwerte im Meterabstand zwischen 45,49
und 57,87 Metern über NHN. Die Höhen verwenden denselben Maßstab wie der
Grundriss. Das Kartenmodell ist zum Erkunden gedacht. Für Vermessungen sind
die Originaldaten maßgeblich.

`tools/terrain.py` glättet das DGM mit einem Gaußfilter (σ = 1,8 m), tastet
das Ergebnis alle vier Meter ab und ebnet den 80 × 60 Meter großen
Schlossplatz mit einem zehn Meter breiten Übergang ein. Beim Vereinfachen
bleiben die Abweichungen an den geglätteten Rasterpunkten vor dem Zuschnitt
auf 18 Zentimeter begrenzt. Die Gebäude stehen auf der mittleren Geländehöhe
(Median) ihrer Grundrissecken. Ihre Wände reichen etwas in den Boden.

Straßen, Grün, Wasser und Gleise sind farbige Zuschnitte. Auch die Laufbahn
und die Spielfeldlinien im Stadion sind eigene Flächen. Die Papierstärken
sind gestalterisch gewählt. Die Lage der 31 Brücken folgt dem Kataster.
Der Import schätzt die Deckhöhe aus den Ufern, eine angeschnittene Querung
am Rand ist vereinfacht.

## Daten neu aufbereiten

Für einen neuen Import werden Python 3, lxml, NumPy, SciPy, Shapely ab 2,
mapbox-earcut, Pillow und das Node-Paket `cdt2d` benötigt. Der Import ist unabhängig vom normalen
Build. Aus dem Projektverzeichnis unter Debian mit den passenden Paketversionen
genügen folgende Befehle.

```sh
sudo apt-get install python3-lxml python3-numpy python3-scipy python3-shapely python3-mapbox-earcut python3-pil
npm ci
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

- `karton.bin` enthält Häuser, Bäume, Brücken und Plattenrand.
- `gelaende.bin` enthält den triangulierten Boden mit den Schnittkanten der Papierlagen.
- `licht.webp` enthält die Beleuchtung des Bodens und seine Schatten bei 2,5 Pixeln je Meter.
- `schatten.png` enthält den weichen Schatten der gesamten Unterlage.
