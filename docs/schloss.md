# Altes Schloss am Schlossplatz

## Lage und Genauigkeit

Die Platte liegt in ETRS89 / UTM 32N (EPSG:25832). Ihr Mittelpunkt ist
E 331117, N 5662166. Eine Papiereinheit entspricht acht Metern. Die
perspektivische Ansicht arbeitet direkt in Metern, mit +X nach Osten, +Y nach
oben und +Z nach Süden. Die lokale Bezugshöhe liegt bei 51 Metern.

Die amtlichen Stützpunkte stammen aus der
[CityGML-Kachel LoD2 32 331 5662](https://www.opengeodata.nrw.de/produkte/geobasis/3dg/lod2_gml/lod2_gml/LoD2_32_331_5662_1_NW.gml)
vom 26. Mai 2026 (Geobasis NRW, [DL-DE Zero 2.0](https://www.govdata.de/dl-de/zero-2-0)).
SHA-256 der ausgewerteten Datei ist
`897ea6936300f26489e6a3ce208d0d1af7f995c403339cf7d6fdb7818029c00d`.

| CityGML-Gebäude | Umsetzung |
| --- | --- |
| DENW32AL0000rrif | Palas mit First bei rund 20,6 m über dem lokalen Niveau und quadratischem Treppenturm |
| DENW32AL0000rrid | Zwei westliche Flügel mit gemeinsamem Knick |
| DENW32AL0000rrig | Fachwerkanbau |
| DENW32AL0000rriB | Niedriger Anbau |

`src/world/rings.ts` enthält die von Hand vereinfachten Umringe. Der Bezugspunkt
der dortigen Zahlen liegt elf Meter östlich und sechzehn Meter nördlich des
Plattenmittelpunkts. Das Papiermodell begradigt die abgeschrägte Ecke am
Südwestgiebel. Wege, Bäume, Fenster und Farben sind gestalterische Annäherungen.

## Drei unterschiedliche Arten von Belegen

1. **3D-Mesh vom 6. April 2025.** Der [Dienst von Geobasis NRW](https://www.bezreg-koeln.nrw.de/geobasis-nrw/produkte-und-dienste/luftbild-und-satellitenbildinformationen/aktuelle-luftbild-und-5)
   liefert die aus Luftaufnahmen abgeleiteten Dreiecke und ihre Fototexturen.
   Die [Blockmetadaten](https://www.opengeodata.nrw.de/produkte/geobasis/lusat/akt/3dmesh/3dmesh/mesh_meta.zip)
   weisen den Standort dem Block `Mesh_DD1442T23_nw_2025` zu.
   `tools/import-mesh.ts` liest aus der I3S-Ebene 0 fünf Blattknoten,
   rechnet die relativen Koordinaten auf die lokale Bezugshöhe um und
   reduziert die Geometrie auf den Schlosskomplex samt schmalem Rand.
   Die Umgebung ist ein ebenes Orthophoto. Steile Flächen, Vegetation und
   verschattete Fassaden bleiben unschärfer als die Dächer.
2. **Historische Aufnahmen.** 1909 und 1954 teilen sich dieselbe vereinfachte
   Geometrie und dasselbe Bildmaterial. Das Foto von 1909 belegt den Giebel.
   Die Rückseite ist ergänzt. Zwischen 1954 und 1968 kommen die Westflügel
   hinzu. Die [Baugeschichte](https://de.wikipedia.org/wiki/Altes_Schloss_(Grevenbroich))
   beschreibt die Erweiterungen bis 1958. Ab 1968 dient die heutige
   Grundform als Näherung. Die Zwischenjahre zeigen vor allem Veränderungen
   des Umfelds und der Dachflächen. Die Anwendung stellt keine lückenlose
   historische Vermessung dar.
3. **Bildvergleich.** Die Giebelfotos sind am Baukörper ausgerichtet. Wegen
   verschiedener Standpunkte fallen ihre Perspektiven auseinander. Die
   Luftbilder nutzen denselben 150 × 120 Meter großen Ausschnitt, Norden
   oben, Begrenzung `331044,5662104,331194,5662224`, 1100 × 880 Pixel.
   Die Aufnahmedaten stammen aus GetFeatureInfo der Ebenen
   `nw_hist_dop_info` und `nw_dop_utm_info`. Für 1968 ist nur das Jahr belegt.
   Die Ansicht „Papiermodell“ berechnet die senkrechte Projektion aus dem
   geografischen Anker und dem Raster.

## Quellen und Bildrechte

Der [vollständige Quellenkatalog](../server/data/schloss.ts) enthält
die Bild-URLs, konkreten Daten, Zuordnungen und Lizenzlinks. Alle Bilddateien
werden lokal ausgeliefert. Die Anwendung verknüpft jeden Zeitstand mit seinen
Quellen. Die vorbereiteten Bilder sind unter `public/schloss/` abgelegt.

- [Historische Orthophotos](https://www.bezreg-koeln.nrw.de/geobasis-nrw/produkte-und-dienste/luftbild-und-satellitenbildinformationen/historische-luftbild-1)
  von 1954 und 1968 stammen von Geobasis NRW, Urheber Hansa Luftbild AG,
  Eigentümer Landesarchiv NRW, Bestand RW 0230,
  [DL-DE BY 2.0](https://www.govdata.de/dl-de/by-2-0). Bildausschnitte über WMS.
  Spätere Luftbilder und das 3D-Mesh stammen von Geobasis NRW,
  [DL-DE Zero 2.0](https://www.govdata.de/dl-de/zero-2-0).
- [Giebel 1909](https://commons.wikimedia.org/wiki/File:5722433.Erwin_Quedenfeldt.jpg),
  Erwin Quedenfeldt, ULB Düsseldorf, Nr. 5722433, gemeinfrei.
- [Fachwerkanbau 2006](https://commons.wikimedia.org/wiki/File:Grevenbroich_Am_alten_Schloss.jpg),
  Kateer, Nutzung mit Namensnennung.
- [Giebel](https://commons.wikimedia.org/wiki/File:AltesSchlossGrevenbroichPalasSW.jpg),
  [Palas](https://commons.wikimedia.org/wiki/File:AltesSchlossGrevenbroichPalasN.jpg),
  [Nordwestflügel](https://commons.wikimedia.org/wiki/File:AltesSchlossGrevenbroichNWAnbau.jpg)
  und [Fachwerkanbau](https://commons.wikimedia.org/wiki/File:AltesSchlossGrevenbroichNordanbau.jpg),
  MFSG, 14. September 2008, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/deed.de).
- [Hofansicht 2012–2013](https://commons.wikimedia.org/wiki/File:23_Altes_Schloss_%28Grevenbroich%29_v2.jpg),
  Foto von Käthe und Bernd Limburg, [www.limburg-bernd.de](http://www.limburg-bernd.de),
  Ausschnitt Sir Gawain, [CC BY-SA 3.0 DE](https://creativecommons.org/licenses/by-sa/3.0/de/deed.de).

Die Bodenfotos wurden als WebP gespeichert, zum Teil verkleinert und für
die 3D-Darstellung ausschnittweise auf Wandflächen projiziert. Der Renderer
passt Helligkeit und Farbwirkung an. Die bearbeiteten Fotoanteile stehen
weiter unter der jeweils genannten Lizenz. Der Bildvergleich greift auf
die separat gespeicherten Aufnahmen ohne die Lichtberechnung des Modells zu.
