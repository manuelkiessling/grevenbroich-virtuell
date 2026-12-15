# Grevenbroich virtuell

Ein begehbares Modell aus Papier. In der ersten Studie „An der Erft“ lassen sich
ein Haus, eine Brücke, sechs Bäume und ein Papierboot von allen Seiten betrachten.
Die Szene ist frei gestaltet. Sie zeigt weder ein vermessenes Gebäude noch eine
historische Situation.

## Lokal starten

Node.js ab 24 und npm genügen. Der erste Start berechnet das Licht.

```sh
npm ci
npm run dev
```

Ziehen dreht und neigt die Platte. Das Mausrad zoomt zur Mausposition, mit der
rechten Maustaste lässt sich die Welt verschieben. Auf dem Touchscreen reicht ein
Finger zum Drehen, zwei verschieben und zoomen. Mit der Taste 0 kommt man zurück.
Über das Info-Symbol sieht man den aktuellen Renderer und die Dreieckszahl.

## Entwicklung

- `npm run check` prüft die Typen und führt die Tests aus.
- `npm run bake` berechnet nach Änderungen am Modell die drei Detailstufen und Lichtatlanten. Danach die Vorschau neu laden.
- `npm run build` erzeugt eine statische Seite in `dist/` und prüft die Budgets.
- `npm run preview` startet die gebaute Fassung.
- `npm run bench` testet diese Fassung mit lokalem Chrome. Ein abweichender Pfad kann über `CHROME_BIN` angegeben werden.

Die Seite bezieht alle Daten und Schriften vom eigenen Server. Sie speichert
keine Einstellungen und sendet keine Messdaten. Die Lizenzen von Fraunces und
DM Sans liegen nach dem Build in `dist/licenses/`.
