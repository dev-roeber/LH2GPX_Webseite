# Atlas 2.0 · Umsetzungsstand

Plan: [ATLAS-2-ROADMAP.md](ATLAS-2-ROADMAP.md) (PR 147). Hier steht nur, was wirklich gebaut und wie es geprüft ist.

Stand 02.01.2027, 17:43 MEZ: Alles in dieser Tabelle ist live (`140c7ce`, Version 2.55.0). Die 3D-Seite öffnet auch am Jahresanfang den letzten eigenen Weg (#266). Die 3D-Kamera bleibt zwischen Hochhäusern ruhig und kippt nicht mehr in die Draufsicht, Häuser laden in kleinen Schritten (#264). Der Wald hat keine Löcher mehr, Teiche sind blau, die Nacht ist heller (#255). Die 3D-Karte hat Bäume, Fassaden und Dächer weltweit (#252), plastische Wolken, Sternenhimmel und eine Wetter-Vorschau über 72 Stunden (#241, #244, #245, #249). Regenradar gibt es weltweit, mit Niederschlagsarten und Regen auf alten Reisen (#240, #242). Der Lebensfilm hat Gelände, Flugbögen und Musik und sichert sein Video laufend (#246, #250). Höhen und Luftbilder kommen vom eigenen Server (#253). Reliefs tragen Ortsnamen, Gewässer und Grenzen (#238), haben die Sonne zur Aufnahmezeit und zeigen die anderen eigenen Wege der Gegend (#239). Der Reisen-Globus zeigt Tag und Nacht und fliegt alle Reisen ab (#239). Die Übersicht zeigt das Jahr als 3D-Gebirge (#233, #235), Reisen-Karten zeigen echtes Gelände (#235), und die Kamera hält den Weg in 3D im Bild (#233 bis #235). Reliefs sind feiner und zeigen Schnee nach echter Höhe und Breite (#228), „Reisen“ beginnt mit einem 3D-Globus (#229). Am 29.12. kamen Kartenwerkzeuge mit Vergleichsregler, Messen, Steilheit und Freiflug dazu (#218). Seit dem 23.12. bauen Lebensfilm (#192), Reisebuch (#191), Rückblick (#188) und geteilte Links als 3D-Flug (#190) auf Atlas 2.0 auf. „Teilweise“ bleibt stehen, bis die offenen Punkte erledigt und auf echten Geräten abgenommen sind. Reliefs nehmen Meer, Flüsse und Seen seit PR #195 aus OpenStreetMap, Marsch unter 0 m bleibt Land.

| Paket | Stand | Umgesetzt | Offen |
|---|---|---|---|
| A10 | teilweise | `motion.js`: eine Regel für reduzierte Bewegung auf allen Seiten, gemeinsame Bildschleife mit Pause im Hintergrund. `tier.js`: laufende Anpassung im Modus „Automatisch“ mit Hysterese und Grund. `scene3d.js`: Puffer werden freigegeben, Wiederherstellung nach Kontextverlust, Drosselung auf schwachen Geräten. Messmodus `?perf=1`. | Messwerte auf iPhone, Android und schwachem Gerät |
| A05 | teilweise | Bewegungs-Tokens im Zielbereich, Seitenwechsel mit Richtung, kein Abfotografieren der laufenden Karte, Aufklappen/Schließen animiert, Lichtkegel, Aufsteigen beim Scrollen ohne Transparenz. Auswahlfelder gleiten, Farbwechsel als Kreis auf allen Seiten mit Umschalter, weicher Wechsel zwischen Textseiten, Kennzahlen zählen nur vom letzten echten Wert statt von 0. Bei 200 % und 400 % Zoom (640 × 400 und 320 × 568) in Chromium geprüft: kein Querscrollen, alle Bedienelemente benannt | Abnahme mit Screenreader und echten Geräten |
| A01 | teilweise | Amtliches DGM1 (LGLN, 1 m) für 16 km² um Wurmberg/Braunlage, weiter Übergang ins weltweite Modell, feineres Netz im Streckenlabor, Werkzeug „Höhe & Schnitt“, vier Szenen, 0–3× Überhöhung mit „Naturgetreu“. Zwei Fehler behoben: Schummerung fehlte in der 3D-Karte ganz, Höhenanzeige zeigte die verstärkte statt der echten Höhe. „Höhe & Schnitt“ erklärt, ob die GPS-Höhen zum Ellipsoid oder zur Meereshöhe passen (Geoid EGM96, 1°-Raster, NGA, gemeinfrei). Es wird nichts korrigiert. Stadt Oldenburg, Wesermarsch und Ammerland sind seit 22.12.2026 live (20.118 Kacheln, `tools/ni_geo.py`, eigener Server unter `/geo/`). | Messung auf echten Geräten |
| A02 | teilweise | 707 amtliche Gebäude mit echten Dachformen (LoD2, LGLN) in Braunlage und Umgebung, gleicher Höhenbezug wie das Gelände, OSM-Blöcke dort ausgeblendet, Auskunft beim Antippen, Kameraschutz kennt die Gebäude. Kamera hob bei Überhöhung doppelt ab, behoben. OSM-Gebäude zeigen die eingetragene Farbe, wo OSM eine kennt. Wald und Wasser stammen aus OSM. Für Oldenburg, Wesermarsch und Ammerland (348.575 Gebäude, live seit 22.12.2026) lädt die Karte bis zu neun Gebäudekacheln rund um die Kartenmitte. | Farben der amtlichen Gebäude sind illustrativ (LoD2 enthält keine), Messung auf echten Geräten |
| A03 | teilweise | Sonnenstand für „Jetzt“, „Morgen“ und freie Uhrzeit mit Zeitzone, weicher Lichtwechsel an Gebäuden, angenäherte Hausschatten aus Sonnenstand, Hausform und Gefälle am Haus, vier Stärken. `shade.js`: Berge und OSM-Gebäude werfen Schatten auf das Gelände, Berge und Nachbarn auch auf amtliche Häuser. Gerechnet mit echten Höhen ohne Überhöhung, ab Zoom 9,5, Gebäude ab 4 m Rasterweite. Im Ruhezustand wird nicht neu gezeichnet. | OSM-Gebäude werfen Schatten, empfangen aber keine (die Kartenebene lässt das nicht zu), Bäume werfen keine, Messung auf echten Geräten |
| A04 | teilweise | `camera.js`: geglättete Kamerafahrt mit Vorausblick, Abstand nach Tempo, Schnitt statt Flug bei GPS-Lücken, Datumsgrenze. Vier Kameras (Folgen, Seitlich, Umkreisen, Von oben), Pause, Regler, Tempo, eigene Kamerapunkte je Weg (nur im Browser, als Versatz statt Koordinaten). Eingreifen von Hand hält die Fahrt an. Anflug vom Globus, abschaltbar, auch im Film. Landeseite und Weltreise fahren mit demselben Motor. Mit reduzierter Bewegung acht Standbilder. | Sprünge zwischen den Stationen der Weltreise nutzen weiter den MapLibre-Flug, Abnahme auf echten Geräten |
| A07 | teilweise | `wxsky.js`: Regen, Schnee und Wolken stehen im Raum und drehen sich mit der Karte (eigenes WebGL2-Bild, die Karte wird dafür nicht dauernd neu gezeichnet, flache Darstellung als Rückfall). Berge verdecken Tropfen und Flocken einzeln. Schalter für Regen und Schnee, Wind, Wolken, Nebel, Himmel, Blitze und Bewegung. Fehlende Werte heißen „unbekannt“ statt 0. Vorhersage, letzte Tage und Archiv sind benannt, mit Abrufzeit. Bei Datenfehler neutraler Himmel. Regenradar mit zwei Stunden Vorhersage, Verlauf am Ort, Zugrichtung, Blitzen und Film über vier Stunden (#197). Amtliche Wetterwarnungen des DWD (#199). Wetter und Tageslicht folgen der Kartenmitte (#201). Regenradar für Europa ohne Vorhersage und weißer Boden bei Schnee vor Ort (#208). | Wolken werden nur als Ganzes verdeckt, Wolkenform ist gestaltet, Messung auf echten Geräten |
| A06 | teilweise | `statlab.js`: Verlauf für sechs Werte nach Tag, Woche, Monat oder Jahr, Zeitraum mit zwei Reglern, Vorjahr, Tabelle, CSV, Sprung in die Tagesliste, Tastatur. 3D-Kalender in Parallelprojektion (gleiche Höhe = gleicher Wert). „Keine Daten“ und 0 getrennt. Rechnet nur mit vorhandenen Tageswerten. `tripcmp.js`: zwei Wege im Vergleich (Höhe, Tempo, Zeit über der Strecke), Zeitraum und Stelle im Weg öffnen Karte und Player. `journey.js`: zwei mehrtägige Reisen im Vergleich (Reisetag gegen Reisetag, je Tag oder aufsummiert, Wege im selben Maßstab, neun Kennzahlen). Reisen werden an Nächten ab 30 km vom häufigsten Ort erkannt, eigene Zeiträume sind möglich. | Abgleich gegen echte Serverantworten eines Kontos |
| A09 | teilweise | `playback.js`: Aufenthalte ab 3 Minuten im Zeitraffer (abschaltbar, Uhrzeit bleibt echt), Tempo nur aus Zeit und Strecke, keine Linie über GPS-Lücken. Wiedergabe nutzt die gemeinsame Uhr und springt nach Tabwechsel nicht. Film: Quer, Hochkant, Quadrat, 720p oder 1080p, 30 oder 60 Bilder, Überblick am Anfang und Ende, Messwerte und Höhenprofil im Bild, Quellen immer sichtbar, Fortschritt mit Restzeit, Abbruch, Vorschau, Teilen. Fotos vom Weg erscheinen an ihrer Stelle, das Wetter läuft im Takt der Bilder. Entsteht auf dem Gerät, nichts wird hochgeladen; dabei bleibt es (Sebastian, 22.12.2026), ein Export über den Server entfällt. | Test auf echten Geräten |
| A08 | teilweise | Zwei neue Kapitel: Statistik (Beispielwoche als antippbare Balken, hebt den Tag auf der Karte hervor) und Gelände (Wurmberg mit amtlichem DGM1 und Luftbild, Sonne zieht über den Berg). Bedienung für Pause, vor und zurück. Wetterkapitel nutzt den räumlichen Regen aus A07. Die acht bisherigen Kapitel bleiben. | Test auf echten Geräten |

Messung 22.12.2026 (Chromium, Software-GL, kein Ersatz für echte Geräte):

| Prüfung | vorher | nachher |
|---|---|---|
| GPU-Puffer nach 10 Geländewechseln einer Szene | 43 → 223 | 43 → 43 |
| Steuerung nach Kontextverlust und Wiederherstellung (5 Zyklen) | 0 von 5 | 5 von 5 |

Abschlussmessung 22.12.2026, Stand vor Atlas 2.0 gegen Stand mit A01 bis A10 (Chromium 390 × 844, lokaler Server, Median aus 3 Läufen, ohne Kartenkacheln, kein Ersatz für echte Geräte):

| Seite | Erster Inhalt | Geladen | Übertragen (gzip) | Verschiebung (CLS) |
|---|---|---|---|---|
| Landingpage | 132 → 124 ms | 100 → 93 ms | 863 → 915 KB | 0,000 → 0,000 |
| App | 68 → 84 ms | 231 → 265 ms | 749 → 802 KB | 0,005 → 0,010 |
| Anmeldung | 60 → 96 ms | 53 → 83 ms | 407 → 412 KB | 0,000 → 0,000 |

`Alle Effekte` bleibt Standard. Die laufende Anpassung greift nur, wenn „Adaptive Qualitätsstufe“ an ist, und schaltet nie von selbst auf „Flach“.

A01-Pilot, Prüfung gegen die Originalraster (4.000 zufällige Punkte, Kachel Zoom 16 bilinear gegen DGM1-Zelle):

| Größe | Wert |
|---|---|
| Mittlere Abweichung (Median) | 0,00 m |
| RMSE | 0,09 m |
| 95 % der Punkte | ≤ 0,19 m |
| Größte Abweichung | 0,76 m (Geländekanten) |
| Weltweites Modell minus DGM1 (Median) | +10,35 m, es enthält Baumkronen |
| Umfang | 186 Kacheln, 3,7 MB, geladen wird nur der sichtbare Ausschnitt |

A02-Pilot: 23.252 Dreiecke in einem Zeichenaufruf, 1,4 MB GPU-Puffer, 388 KB Datei (137 KB komprimiert), geladen erst ab Zoom 13,5 im Gebiet. Antippen findet das vorderste Gebäude in rund 13 ms (Software-GL).
