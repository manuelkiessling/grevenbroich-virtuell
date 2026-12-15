# Von einer Papierplatte zur Stadt

## Modell und Quellen

Die ursprüngliche [Einzelstudie](https://github.com/manuelkiessling/grevenbroich-virtuell/commit/c2055e0cf2dfda8c12a086e7043cdd987ea0eb0b)
ist der gestalterische Bezugspunkt. Ein Baum besteht aus einem Rechteck und einer
einmal gefalteten Scheibe. Licht, Fasern und feine Knicke erzeugen den übrigen
Materialeindruck. Die Knicke in `tools/creases.ts` haben 51 % der ersten Breite und
60 % der ersten Kontraststärke. Sie brauchen keine weitere Geometrie.

`src/world/plate.ts` trennt Studien und Quellenbelege. Der Typ für belegte Angaben
enthält URL, Lizenz, Stand und Fundstelle. Für künftige Importe sollen Rohdaten
und Prüfungen wie bei [Grevenbroich in Zahlen](https://github.com/manuelkiessling/interaktive-zahlen-grevenbroich)
und [Haushalt Grevenbroich](https://github.com/manuelkiessling/haushalt-grevenbroich)
nachvollziehbar bleiben.

Ein reales Objekt kann über einen Anker in ETRS89 / UTM 32N auf die zugehörige
Platte abgebildet werden. Ost entspricht +X, Nord entspricht −Z, Höhe entspricht +Y.
Der Platz der Platte im Modell ist eine eigene Verschiebung. Dadurch bleiben
geografische Abstände für Auswertungen erhalten, wenn die Platten näher
zusammenrücken. Zeitintervalle beginnen einschließlich und enden ausschließlich.
Die jetzige Studie hat weder einen geografischen Anker noch eine Datierung.

## Bau und Laufzeit

1. **Schneiden.** `src/model/` beschreibt ebene Papierflächen. Der Build extrudiert
   nur die Teile, deren Dicke im Bild wichtig ist. Jede Fläche erhält einen Platz
   mit Rand im Lichtatlas. Die beiden letzten Dreiecke sind der Schattenempfänger.
2. **Beleuchten.** `tools/light.ts` projiziert die Flächen aus mehreren Richtungen
   des Himmels und einer großen Lichtquelle. Aus den Tiefenbildern entsteht mit
   dem Faltenrelief eine Graustufentextur pro Stufe. Die Fasern haben eigene
   Koordinaten und bleiben beim Drehen am Papier. Das Licht ist statisch und fest
   mit der Platte verbunden. Nachbarplatten werfen keine Schatten aufeinander.
3. **Anordnen.** `src/world/grid.ts` setzt 32 × 32 Plätze abzüglich sechs Plätzen
   an jeder Ecke. Jede der 1.000 Instanzen enthält Position, Ausrichtung und eine
   von acht Farbpaletten. Die beiden Ausrichtungen und die Paletten ergeben 16
   Kombinationen. Ein fester Startwert macht die Verteilung reproduzierbar.
4. **Auswählen.** Die orthografische Kamera bildet weit entfernte Objekte gleich
   groß ab. Deshalb entscheidet die projizierte Größe über die Detailstufe der
   gleich großen Platten. Unterschiedliche Schwellen beim Ein- und Auszoomen
   vermeiden Flackern. Platten außerhalb des Bilds einschließlich Schattenrand
   entfallen. Die nächste Stufe ersetzt die alte erst nach dem Laden.
5. **Zeichnen.** WebGL 2 nutzt einen gemeinsamen Geometriepuffer, eine Farbtabelle
   und je einen instanzierten Zeichenaufruf für das Modell und die Schatten.
   Treffen mehrere Schatten auf dieselbe Tischfläche, gewinnt der stärkste.
   Die Schatten schreiben nicht in den Tiefenpuffer. Sonst wechseln sich nahezu
   identische Tiefenwerte ab und bilden Streifen.
6. **Ruhen.** Nur Eingaben, geladene Daten und Änderungen des Fensters lösen Bilder
   aus. Während einer Kamerafahrt passt die Anwendung die Puffergröße an.
   175 ms nach der letzten Eingabe folgt ein scharfes Bild mit bis zu 3,1 Millionen
   Pixeln. Danach läuft keine Zeichenschleife.

### CPU-Pfad

Auf Geräten ohne WebGL 2 und bei erkanntem SwiftShader, llvmpipe oder softpipe
zeichnet die Anwendung selbst in ein Canvas. `?renderer=cpu` und `?renderer=gl`
erlauben einen gezielten Vergleich. Die Messwerte unter dem Info-Symbol geben
Auskunft über den tatsächlich genutzten Pfad.

Der CPU-Renderer projiziert die Eckpunkte einmal pro Ausrichtung. Pro Bildzeile
berechnet er den vom Dreieck bedeckten Abschnitt und führt Texturkoordinaten und
Tiefe schrittweise fort. Bei Bewegung in der Fernansicht mit mindestens 140
Platten und weniger als fünf Pixeln pro Modelleinheit berechnet er zwei
höher aufgelöste Farb- und Tiefenbilder. Jede Instanz erhält ihre Palette und
ihren Tiefenversatz. Bei reiner Verschiebung bleiben diese Bilder gültig. Eine
Änderung von Winkel oder Maßstab löst die Neuberechnung aus. Im Stand kommt immer
die direkte Dreiecksberechnung zum Einsatz.

## Wie wir messen

Die folgenden Messungen stammen vom 15. Dezember 2026 aus einer Linux-Umgebung
mit zwei zugewiesenen CPU-Kernen und Chrome 159.0.8154.58. Die Werte hängen vom
Gerät und der Auslastung ab. Auf dem Testgerät gibt es keine Hardware-GPU.

`npm run profile` misst den CPU-Pfad bei **640 × 400 Pixeln** mit festen
Detailstufen. Pro Kamerafahrt werden fünf Bilder zum Aufwärmen und 24 Messbilder
berechnet. Die Zeit umfasst die Sichtbarkeitsprüfung und den Aufruf des
Renderers bis einschließlich `putImageData`. Zusammensetzen und Präsentieren
durch den Browser kommen hinzu.

| Kamerafahrt | Platten im Mittel | Vor Optimierung¹ | Fertige Fassung | 95. Perzentil |
| --- | ---: | ---: | ---: | ---: |
| Einzelplatte drehen | 1 | 27,1 ms | 7,7 ms | 14,1 ms |
| Einzelplatte verschieben | 1 | 28,9 ms | 8,1 ms | 13,4 ms |
| Papierstadt drehen | 47 | 56,1 ms | 23,8 ms | 27,8 ms |
| Papierstadt verschieben | 48 | 52,6 ms | 23,5 ms | 29,5 ms |
| Übersicht drehen | 1.000 | 49,7 ms | 8,6 ms | 26,3 ms |
| Übersicht verschieben | 1.000 | 48,9 ms | 2,3 ms | 2,7 ms |

¹ Die erste Messung verwendete bereits die korrigierten Schatten, aber noch die
vollständige Rasterisierung je Instanz. Sie gibt den oberen der beiden mittleren
Werte an. Die fertige Fassung gibt den Mittelwert dieser beiden Werte an.
Die Zahlen sind Richtwerte aus einzelnen Durchläufen. Alle sechs Kamerafahrten
verwenden vor und nach der Optimierung dieselben Modelle und Lichttexturen.

Die Zwischenstufe mit gemeinsamer Projektion und zeilenweiser Rasterisierung lag
beim Drehen der Übersicht bei rund 30 ms. Erst die Wiederverwendung von
Tiefenbildern brachte die Übersicht unter 10 ms im Median.

Der Bildvergleich prüft das letzte Bild jeder Kamerafahrt mit und ohne Cache,
mit unveränderter Auflösung. Der mittlere absolute Unterschied je Farbkanal auf
hellem Grund lag in der Übersicht bei 2,43 bzw. 2,61 von 255. In den übrigen
Ansichten war er null. Der Test begrenzt diese Abweichung auf unter vier Stufen
und vergleicht den Alphakanal des ruhenden Bildes mit dem Ergebnis bei
umgekehrter Zeichenreihenfolge. Jede Änderung der Schattendeckkraft lässt ihn
fehlschlagen. Mit `IMAGES=/tmp/papierstadt npm run profile` lassen sich die
sechs ruhenden Referenzansichten als PNG ausgeben.

`npm run bench` prüft die gebaute Seite mit einem Fenster von 1.024 × 720
CSS-Pixeln, danach mit 390 × 844. Die Zeitmessung verwendet 80 Drehschritte
über `requestAnimationFrame` und verwirft die ersten 16 Intervalle. Die
Renderauflösung passt sich dabei an. Die ausgegebene Bildrate ist daher nicht
direkt aus der obigen Tabelle ableitbar. Der Test prüft auch den Wechsel der
Detailstufe, die Rückkehr zur Startansicht und den Sprung von der Übersicht auf
eine ausgewählte Platte. Für einen zusätzlichen Zeitvergleich unter erzwungenem
Software-WebGL kann man `BENCH_GL=1 npm run bench` ausführen.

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

## Grenzen und nächster Ausbau

Die 1.000 Platten testen Sichtbarkeit, Wiederverwendung und Kameraführung. Der
Test deckt weder 1.000 verschiedene Stadtausschnitte noch das Nachladen vieler
unterschiedlicher Lichtatlanten ab. Der nächste aussagekräftige Test sollte
mehrere geometrisch verschiedene Platten enthalten. Dann bekommen die Platten
eigene Modellschlüssel und ein gemeinsames Speicherbudget für geladene Daten.
Die bisherige Studie kann als Referenz für Material, Beleuchtung und Leistung
erhalten bleiben.

Das [Alte Schloss](schloss.md) ist der erste geografisch verortete Ausschnitt.
Sein eigener perspektivischer Renderer unterstützt zwei räumliche Detailmodelle,
historische Fotoprojektionen und das amtliche 3D-Mesh von 2025. Fachliche
Ebenen wie Unfallstellen sollen eigene Daten mit Quellenbezug und Gültigkeit
mitbringen. Das Modell bestimmt nur, wo sie erscheinen. Historische Bilder und
Minispiele können später beim Öffnen eines Orts geladen werden.
