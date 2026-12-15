# Altes Schloss am Schlossplatz

## Lage und Genauigkeit

Das Schloss liegt in ETRS89 / UTM 32N (EPSG:25832). Sein Modellursprung ist
E 331117, N 5662166. Eine Papiereinheit entspricht acht Metern. Die
perspektivische Ansicht arbeitet direkt in Metern, mit +X nach Osten, +Y nach
oben und +Z nach Süden. Die Papierplatte hat ihre Bezugshöhe bei 51,5 Metern über NHN.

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
Modellursprungs. Das Papiermodell begradigt die abgeschrägte Ecke am
Südwestgiebel. Wege, Bäume, Fenster und Farben sind gestalterische Annäherungen.

## Das Detailmodell

Im **Detailmodell** liefern die Gebäudeumringe den Maßstab. Die Fotos dienen
als Vorlagen für Proportionen, Öffnungen und Materialien. Über den
Bildvergleich lassen sich die Originalaufnahmen ansehen.

| Modell | Referenzjahr | Was belegt und was ergänzt ist |
| --- | --- | --- |
| Palas | 1909 | Das Foto von 1909 zeigt den Giebel und einen Teil der Seitenwand. Farbgebung und Rückseite sind geschätzt. Frühere Anbauten fehlen. |
| Ensemble | 2025 | Der heutige Grundriss und Fotos von 2008 bis 2013 bestimmen die Baukörper und Fassaden. |

Die Fensterteilungen,
Laibungstiefen und Anordnung der Bauteile sind von Hand angenähert. Der
Schlossplatz mit Bäumen, Leuchten und Sitzgelegenheiten ist eine frei
gestaltete Umgebung. Die Schirme im Hof sind dem Foto der Nordfassade
nachempfunden. Die Darstellung umfasst die Außenansicht. Sie erlaubt keine
Rückschlüsse auf Innenräume oder ein genaues Aufmaß der historischen Anlage.

### Zeitwechsel

Der Palas bleibt beim Zeitwechsel stehen. Die Anbauten steigen leicht versetzt
aus dem Boden. Aus dem Hof lassen sich die Türen und die drei Kamine auf dem
Fachwerkanbau besonders gut beobachten. Am Südwestgiebel öffnen sich die
rot-weißen Läden. Die Reihenfolge ist eine gestalterische Entscheidung.
Sie gibt keinen historischen Bauablauf wieder.

Der Wechsel der Detailmodelle dauert 2,35 Sekunden. Die Kamera lässt sich
währenddessen frei bewegen. Ein Klick in die Gegenrichtung kehrt die Bewegung
an der aktuellen Position um. Wer im Betriebssystem reduzierte Bewegung
gewählt hat, springt unmittelbar zum Ziel.

### Umsetzung und Prüfung

- `src/architecture/` baut das Schloss in Metern. Die Wände werden an
  Fenster- und Türöffnungen ausgespart. Laibungen, Stürze, Rahmen,
  Fensterläden, Bogenfries, Dachrinnen und Treppen stehen räumlich vor oder
  hinter der Fassadenebene. Die Baumkronen bestehen aus räumlich verteilten
  Flächen mit ausgeschnittenen Blattgruppen.
- `tools/design/` erzeugt wiederholbare Materialkacheln und berechnet statisches
  Tageslicht aus 20 Sonnen- und 48 Himmelsrichtungen. Ein Farbatlas je
  Bauzustand speichert Helligkeit und Grundfarbe. Das Licht durch die Lücken
  im Laub wird beim Berechnen der Schatten berücksichtigt.
- `src/real/architecture.ts` lädt erst beim Öffnen die kompakte Geometrie,
  den Farbatlas und die benötigten Kacheln. Die Koordinaten für Licht und
  Material sind getrennt. WebGL 2 und der CPU-Renderer nutzen dieselbe
  Perspektive. Auf Glas bewegt sich ein vereinfachtes Reflexionsmuster mit
  dem Blickwinkel. Die [Animation der Bauteile](architektur.md#zeitwechsel-in-3d)
  korrigiert die Helligkeit gekippter Flächen. Schlagschatten bleiben
  vorberechnet und werden zwischen den beiden Zuständen überblendet.
- `npm run build` begrenzt den Transfer je Modell einschließlich Materialien
  auf 5.500 KiB. Der frühe Stand hat 18.348 Dreiecke und benötigt 3.439 KiB,
  der heutige 32.865 Dreiecke und 5.347 KiB. Die Messung zählt Dateien vor
  HTTP-Kompression und ohne Wiederverwendung gemeinsamer Kacheln.
- `npm run bench` prüft unter anderem die Rückkehr zum gleichen Bildausschnitt,
  die Auswahl der Bauzustände, die Umkehr und den Abbruch im laufenden
  Übergang sowie das Ausbleiben von Fotoanfragen beim ersten Öffnen der
  Detailmodelle.

## Bildbelege

1. **Historische Aufnahmen.** Das Foto von 1909 belegt den Giebel.
   Die Rückseite ist ergänzt. Zwischen den Luftbildern von 1954 und 1968
   kommen die Westflügel hinzu. Die [Baugeschichte](https://de.wikipedia.org/wiki/Altes_Schloss_(Grevenbroich))
   beschreibt die Erweiterungen bis 1958.
2. **Bildvergleich.** Die Giebelfotos sind am Baukörper ausgerichtet. Wegen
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
  Spätere Luftbilder stammen von Geobasis NRW,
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

Die Bodenfotos wurden als WebP gespeichert und zum Teil verkleinert.
Die Bilddateien stehen unter der jeweils genannten Lizenz.
