# Architektur

## Papierstadt

Der [Import der Innenstadt](innenstadt.md) trennt die Aufbereitung der Geodaten
vom Betrieb im Browser. Das Gelände wird auf eine gemeinsame Ebene gelegt.
Im Modell zeigt X nach Osten, Y nach oben und Z nach Süden. Der Ursprung liegt
am Alten Schloss. Für Koordinaten in EPSG:25832 gilt
`x = (E − 331117) / 8` und `z = (5662166 − N) / 8`.
In der perspektivischen Nahansicht ist die Einheit ein Meter.

`tools/import-city.py` trianguliert Wand- und Dachumringe in ihrer jeweiligen
Ebene. Konvexe Vierecke bleiben bis zum Entpacken erhalten. Die Grundflächen
liefern Kontakt- und die erhöhten Flächen gerichtete Schlagschatten. Fenster
liegen auf einem gemeinsamen Druckbogen. Beim Schloss erstellt `tools/bake.ts`
stattdessen einen eigenen Lichtatlas. Die feinen Knicke verändern dort die
Helligkeit im Atlas. Sie benötigen keine zusätzlichen Dreiecke.

### Binärformat

`src/render/city.ts` entpackt das Stadtmodell einmalig in denselben
Vertexaufbau, den auch das Papierschloss nutzt. Die Datei enthält nach
gzip-Dekompression die folgenden Daten. Alle Zahlen sind Little Endian.

| Ebene | Inhalt |
| --- | --- |
| Kopf | Kennung `GVP1`, Anzahl der Gebäudeobjekte, Bäume und Blöcke als je ein Uint32 |
| Block | Grenzen X und Z als vier Int16, Kennzeichnung für kleine Objekte und Länge der Nutzdaten in Bytes als zwei Uint32 |
| Fläche | Anzahl der Ecken (3 oder 4) und RGB als vier Bytes |
| Ecke | X, Y, Z in Schritten von 1/32 Meter als Int16, anschließend zwei Bytes für den Druckbogen |

Die Zuordnung erfolgt in 80-Meter-Zellen. Jeder Block speichert die tatsächliche
Ausdehnung seiner Flächen, auch wenn sie in benachbarte Zellen reichen.
`ranges` projiziert die Umrisse samt Höhenreserve von 64 Metern auf beide
Bildachsen. Es verwirft Gruppen außerhalb des Bildes und fasst benachbarte
Zeichenbereiche zusammen. Gebäude unter 26 Quadratmetern Grundfläche bleiben
bei weniger als sechs Renderpixeln pro Papiereinheit ausgeblendet.

### Darstellung

`stage` wählt WebGL 2 oder den eigenen CPU-Rasterisierer. Beide zeichnen Schloss,
Stadt, Boden und Kanten in einen gemeinsamen Tiefenpuffer. Der Schatten unter
der Stadt wird zuletzt gezeichnet. Beide Renderer verwenden dieselben
Zuschnitte, Texturen und Papierfasern. Bei gängigen Software-GL-Treibern oder
zu kleinen Texturlimits übernimmt die CPU. Die URL-Parameter `?renderer=cpu`
und `?renderer=gl` helfen beim Vergleich der beiden Pfade.

Während einer Bewegung passt sich die Auflösung in Schritten an die gemessene
Bildzeit an. 175 Millisekunden nach der letzten Bewegung entsteht ein ruhendes
Bild mit bis zu 3,1 Millionen Pixeln. Im Stillstand ist keine Animationsschleife
aktiv. Die senkrechte Projektion für den [Luftbildvergleich](schloss.md)
verwendet dieselben Daten mit einer separaten Kamera.

## Vom Stadtmodell zum Schloss

`stage` projiziert den Zielpunkt am Dach mit der aktuellen Kamera in CSS-Pixel.
Außerhalb des Blickfelds ersetzt die Schaltfläche **Zum Schloss** den Marker.
`crossing` sichert beim Start die freie Kamera und berechnet aus beiden
Projektionen den gemeinsamen Maßstab in der Fokusebene. Richtung und Neigung
bleiben gleich. Aus der Ferne zielt die Kamera auf das Ensemble. Für nahe
Blicke am Schloss übernimmt sie den vorhandenen Drehpunkt.

Der Zoom verläuft exponentiell. Die Verschiebung berücksichtigt dabei den
jeweiligen Maßstab, damit das Ziel auf dem Weg im Bild bleibt. Parallel laden
Ortskatalog, perspektivischer Renderer und das aktuelle Detailmodell. Der
erste gezeichnete Schlossblick blendet über die Papieransicht. Die Perspektive
nimmt dabei über 620 Millisekunden zu. Bei reduzierter Bewegung entfallen
Fahrt, Überblendung und zeitliche Animation.

Beim Schließen fliegt die Kamera zur gesicherten Ausgangsposition zurück.
Ladefehler und Abbruch führen ebenfalls zurück. Ein verspätet eintreffendes
Modell kann die Ansicht nach einem Abbruch nicht mehr öffnen.

## Prüfen

`npm run build` prüft Typen, Tests und die Transferbudgets. Der Einstieg darf
einschließlich Stadt, Papierschloss, Oberfläche und Schriften maximal 2.550 KiB
umfassen. Modelle, Fotos und historische Geometrie werden bei Bedarf geladen.
Der [Ortskatalog](backend.md) ist für den HTTP-Server und den statischen
Export identisch.

`npm run profile` vergleicht auf der CPU bei 640 × 400 Pixeln die Ansichten
Innenstadt, Marktplatz und Altes Schloss. Es misst jeweils 24 Drehschritte nach
fünf Aufwärmbildern. Die Referenz zeichnet alle Blöcke derselben Detailstufe.
Kein Farbkanal darf durch die räumliche Auswahl abweichen.

`npm run bench` prüft die gebaute Seite in Chrome mit CPU und WebGL 2.
Der Test startet mit gedrehter und gezoomter Stadt und vergleicht nach
der Rückkehr denselben Bildausschnitt pixelgenau. Er prüft auch den
Mobilablauf, Abbruch, Ladefehler, Bildvergleich, Jahreswechsel und die
Umkehr der Animation. Die Messung beim Drehen verwendet 80 Schritte und
verwirft die ersten 16 Intervalle. Die Auflösung ist adaptiv. Mit
`BENCH_GL=1 npm run bench` wird die Geschwindigkeit auch bei erzwungenem
Software-WebGL gemessen.

## Zeitwechsel in 3D

Jeder unabhängig veränderliche Baukörper bekommt über `Site.building` einen
stabilen Schlüssel. Ein neues Geschoss, ein Anbau oder ein eigener Dachstuhl
mit anderer Traufhöhe kann so eine eigene Gruppe bilden. Innerhalb des
Baukörpers gehören Flächen standardmäßig zur Wand. `Site.element` fasst
zusammengehörige Teile über Materialgrenzen hinweg zusammen. So bewegen sich
Holz, Beschläge und Bemalung eines Ladens gemeinsam.

| Bauteil | Bezugspunkt im Modell | Bewegung beim Aufbau |
| --- | --- | --- |
| Wand | Unterkante und Traufe des Baukörpers | Aus dem Boden heben |
| Dach | Punkt an der Traufe | Mit dem Giebel entlang der halben Dachhöhe entfalten, flache Dächer kippen |
| Fenster | Mitte der Öffnung und Auswärtsrichtung | Rahmen und Sprossen nach Höhe und Lage versetzt aus der Laibung schieben |
| Fensterladen | Scharnier und Anschlagseite | Um die senkrechte Achse schwingen |
| Tür | Mitte der Schwelle und Auswärtsrichtung | Portal über der Schwelle aufrichten |
| Kamin | Ansatz am Dach | Zuletzt aus dem Dach schieben |
| Baum, Ausstattung | Fußpunkt | Aufrichten, dann seitlich ausbreiten |

`tools/design/mesh.ts` schreibt vor die Dreiecksdaten ein UTF-8-Verzeichnis
mit Bauteilen und Bereichen je Material. Ein Little-Endian-Uint32 gibt seine
Bytelänge an. Falls nötig folgt ein Füllbyte zur Ausrichtung der Int16-Daten.
Das Ensemble braucht 27.778 Byte für das Verzeichnis. Die Zahl der Dreiecke
und der Zeichenaufrufe je ruhendem Modell bleibt gleich.

`src/real/morph.ts` vergleicht Baukörperschlüssel, Bauteilart und den auf Zentimeter
gerundeten Bezugspunkt beider Zustände. Gleich zugeordnete Teile bleiben
stehen. Ihre Farb- und Geometrieunterschiede werden überblendet. Für einen
kompletten Ersatzbau am selben Ort vergibt der Modellierer einen neuen
Schlüssel. Überlappen die achsenparallelen Grundrissgrenzen zweier entfallender
und hinzukommender Baukörper, trennt der Ablauf Abbau und Aufbau zeitlich.
Dieser konservative Test kann auch bei benachbarten schrägen Bauten auslösen.

`src/real/fold.ts` teilt nur bewegte Dreiecke an den benötigten Faltlinien
und interpoliert beide Texturkoordinatenpaare. Jedes Bild entsteht aus den
unveränderten Ausgangskoordinaten. `src/real/transition.ts` steuert die Zeit
und zeichnet die bewegten Teile mit demselben Tiefentest wie die Umgebung.
Nur beim Überblenden der beiden Aufnahmen oder Lichtzustände ist ein zweiter
Zeichendurchlauf nötig. CPU und WebGL verwenden dieselben Zwischenstände.
Der Browser lädt das Modul erst beim ersten animierten Wechsel.

Bei unveränderter Kamera speichert der CPU-Renderer Farbe und Tiefe der
festen Teile je Bauzustand für die Dauer des Wechsels. Eine andere Kamerapose
oder Auflösung verwirft beide Bilder. `npm run profile` vergleicht zwölf
solcher Zwischenbilder pixelgenau mit einer vollständigen Neuberechnung,
einschließlich Kameraschwenk und Größenänderung.
