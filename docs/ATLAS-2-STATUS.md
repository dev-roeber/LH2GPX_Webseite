# Atlas 2.0 · Umsetzungsstand

Plan: [ATLAS-2-ROADMAP.md](ATLAS-2-ROADMAP.md) (PR 147). Hier steht nur, was wirklich gebaut und wie es geprüft ist.

| Paket | Stand | Umgesetzt | Offen |
|---|---|---|---|
| A10 | teilweise | `motion.js`: eine Regel für reduzierte Bewegung auf allen Seiten, gemeinsame Bildschleife mit Pause im Hintergrund. `tier.js`: laufende Anpassung im Modus „Automatisch“ mit Hysterese und Grund. `scene3d.js`: Puffer werden freigegeben, Wiederherstellung nach Kontextverlust, Drosselung auf schwachen Geräten. Messmodus `?perf=1`. | Messwerte auf iPhone, Android und schwachem Gerät; übrige Schleifen auf `Motion.loop` umstellen |
| A05 | teilweise | Bewegungs-Tokens im Zielbereich, Seitenwechsel mit Richtung, kein Abfotografieren der laufenden Karte, Aufklappen/Schließen animiert, Lichtkegel, Aufsteigen beim Scrollen ohne Transparenz | Abnahme mit Screenreader, 200 % Zoom und echten Geräten |
| A01–A04, A06–A09 | geplant | – | alles |

Messung 22.12.2026 (Chromium, Software-GL, kein Ersatz für echte Geräte):

| Prüfung | vorher | nachher |
|---|---|---|
| GPU-Puffer nach 10 Geländewechseln einer Szene | 43 → 223 | 43 → 43 |
| Steuerung nach Kontextverlust und Wiederherstellung (5 Zyklen) | 0 von 5 | 5 von 5 |

`Alle Effekte` bleibt Standard. Die laufende Anpassung greift nur, wenn „Adaptive Qualitätsstufe“ an ist, und schaltet nie von selbst auf „Flach“.
