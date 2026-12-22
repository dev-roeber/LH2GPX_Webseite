# LH2GPX Atlas – Web-Redesign

**Stand 22.12.2026:** Live seit 21.12.2026 (PR #145). Seitdem kamen Atlas 2.0 und neue Seiten dazu, siehe [Umsetzungsstand](ATLAS-2-STATUS.md). Die Kartenengine ist inzwischen erweitert.

Neue visuelle Richtung vom 21.12.2026: Kartenbühne zuerst, technische Oberfläche in tiefem Blau/Graphit mit Türkis-Akzenten, zusätzlich kontrastreiches helles Theme. Bestehende Kartenengine und Datenverarbeitung unverändert.

- Desktop: linke, größere Karte und rechte Datenleiste; optionaler Kartenfokus (Schalter und Escape, bei Wechsel zu Mobile automatisch zurückgesetzt).
- Mobile: bestehende Karte in voller Breite, bestehende HUD-Positionen und untere Navigation bleiben, keine fachlichen Controls entfernt.
- Landingpage: acht benannte Kapitelaktionen, bestehende simulierte Flug-/Wettersequenzen, schnellerer Übergang vom Globus zur 3D-Stadt. Keine neuen Kartenanbieter.
- Webkonto, Statistik, Importzentrum, Admin, Anmeldung, Demo, Freigaben, SEO- und Rechtstexte: einheitliche Palette und Oberflächen auf gemeinsamen Tokens. Keine neuen Zugangsdaten, APIs, Datenbankmigrationen oder Abhängigkeiten.
- Die Designänderung steigert nicht automatisch die tatsächliche räumliche Auflösung; bestehende DEM/DGM-, LoD2- und Luftbildquellen bleiben maßgeblich.
- Tests: vorhandene Browser-Suite unverändert weiterführen; zusätzliche Smoke-Prüfungen für den Kartenfokus, responsive Rückkehr, Karten-/Sidebar-Position und Kapitel-Bedienelemente.

Visuelle Abnahme mit echten Geräten und großen Kartenbeständen ist weiterhin erforderlich.

Visuelle Prüfung mit Demo-Daten: die erste Ansicht verwendet das vorhandene 3D-Kartenposter, solange die interaktive Karte lädt; bei WebGL-Bereitschaft ersetzt die echte Kartenbühne das Poster. Desktop-Zeitachse bietet mehr Platz für Länge und Streckentitel.

## Ausbau

[Atlas 2.0 – Cinematic 3D Experience](ATLAS-2-ROADMAP.md): A01–A10 als Unterpakete von O07, erste Ausbaustufe seit 22.12.2026 live.
