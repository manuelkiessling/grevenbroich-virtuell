# Grevenbroich virtuell

Am **Alten Schloss am Grevenbroicher Schlossplatz** beginnt die erste Zeitreise.
Das Papiermodell basiert auf amtlichen Gebäudegrundrissen, Höhen und Fotografien.

1. Drehe die Papierplatte oder wähle den Schlosshof und den Südwestgiebel unten links.
2. **In die Realität** öffnet das **Detailmodell**. Per Doppelklick auf ein
   Fenster kannst du das Schloss um dieses Detail drehen. Der Regler wechselt
   zwischen dem frühen Palas und dem heutigen Ensemble. Wähle **Hof** und
   gehe zuerst zum Palas, dann zurück zum Ensemble. Links wachsen die
   Fachwerkwände empor, das Dach faltet sich auf und die Kamine folgen.
   Der Gegenpfeil kehrt die Bewegung auch unterwegs um.
3. **Foto-3D** zeigt denselben Blick mit den bisherigen Fototexturen. Hier
   gibt es 19 Zeitpunkte von 1909 bis 2025. Wähle zum Beispiel 2008 und
   wechsle zwischen den beiden Darstellungen. Jahr, Blickwinkel und Zoom
   bleiben erhalten. Nur für 2025 liegt ein aus Luftbildern abgeleitetes
   3D-Mesh vor. Das Infosymbol neben dem Jahr erklärt die Quellen und Annahmen.
4. **Bildvergleich** zeigt den Giebel 1909 und 2008 und vier Luftbilder zwischen
   1954 und 2025. Unter **Luftbilder → Papiermodell** lässt sich die nach Norden
   ausgerichtete Platte auf das Luftbild legen.

Die **Papierstadt** bleibt eine frei gestaltete Testwelt aus 1.000 Varianten der
Studie **An der Erft**. Über **Zum Schloss** geht es zum real verorteten Schauplatz.

## Lokal starten

Node.js ab 24 und npm genügen. Der erste Start berechnet das Licht.

```sh
npm ci
npm run dev
```

| Aktion | Bedienung |
| --- | --- |
| Alle 1.000 Platten einblenden | Rastersymbol oder W |
| Eine Platte heranholen | Doppelklick in der Übersicht |
| Drehen und neigen | Ziehen mit einem Finger, Maus oder Pfeiltasten |
| Zoomen | Mausrad, zwei Finger oder Plus und Minus |
| Verschieben | Rechte Maustaste, Umschalt und Ziehen oder zwei Finger |
| Startansicht des jeweiligen Modus | Haussymbol oder 0 |
| Zeitreise oder Bildvergleich verlassen | Zurück oder Escape |
| Einzelstudie und Nahansichten | Auswahl unten links |
| Aktiven Renderer, sichtbare Platten, Detailstufe und Auflösung prüfen | Info-Symbol |

## Backend und Veröffentlichung

```sh
npm run build
npm start
```

Der Server hört standardmäßig auf `127.0.0.1:4173`. `HOST` und `PORT` sind
konfigurierbar. Die Vorschau unter `npm run dev` nutzt dieselbe Katalog-API.
Der Build exportiert dieselben JSON-Dokumente nach `dist/api/v1/` für statisches
Hosting. [Backend und Datenpflege](docs/backend.md) beschreibt den Vertrag,
[Quellen und Rekonstruktion](docs/schloss.md) erklärt Herkunft und Grenzen der Daten.

## Entwicklung

- `npm run check` prüft Typen, Geometrie, Projektion, Weltaufteilung und Datenmodell.
- `npm run bake` berechnet nach Änderungen am Modell die Lichtatlanten für die drei Stufen der Testwelt und die separate Schlossplatte sowie beide Detailmodelle mit ihren Materialien. Danach die Vorschau neu laden.
- `npm run build` erzeugt eine statische Seite in `dist/` und prüft die Budgets.
- `npm run preview` startet die gebaute Fassung.
- `npm run profile` vergleicht sechs Kamerafahrten bei fester Auflösung und prüft die Schatten.
- `npm run bench` testet die gebaute Fassung im Browser mit adaptiver Auflösung.

Für die beiden letzten Befehle muss lokal Chrome vorhanden sein.
Mit `CHROME_BIN` lässt sich ein abweichender Pfad angeben.
[Architektur und Messergebnisse](docs/architektur.md) beschreiben die Grenzen der Studie.

Die Seite bezieht alle Daten und Schriften vom eigenen Server. Sie speichert
keine Einstellungen und sendet keine Messdaten. Die Lizenzen von Fraunces und
DM Sans liegen nach dem Build in `dist/licenses/`.
