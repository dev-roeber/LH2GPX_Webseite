# LH2GPX Web · Roadmap

## Release-Programm 1.0 – zwölf Ausbaupakete (bestätigt am 20.12.2026)

**Planungsauftrag:** Sebastian hat die Aufnahme aller zwölf Pakete aus dem technischen Audit in die Roadmap bestätigt. Dies ist keine Freigabe zur Implementierung, zum Merge oder Deployment. Die nachfolgenden R01–R12 sind eine ergänzende Release-Sicht, keine Ablösung oder Neunummerierung der bisherigen Architekturpakete, P0-Liste oder Phasen. Bereits implementierte Teilfunktionen und laufende Arbeiten bleiben erhalten; offene Restarbeiten und Abnahmen werden beim Start jedes Pakets gegen aktuellen Code, Live-Stand, CI und Vault abgeglichen. Der Audit-Bezug ist der geprüfte Stand `90e6887` (20.12.2026); durch parallele Weiterentwicklung können Einzelbefunde inzwischen behoben sein.

### R01 – Sicherheit und Authentifizierung · Release-kritisch
- [ ] Vollständige OIDC-Validierung (Apple/Google: Signatur, Aussteller, Audience, Ablaufzeit, Nonce/State), sichere Kontoverknüpfung mit verifizierter E-Mail und erneuter Authentifizierung; negative Tests.
- [ ] E-Mail-Verifikation, Passwort-Wiederherstellung, bestätigter E-Mail-Wechsel, Schutz vor automatisierten Registrierungen, Sicherheitsbenachrichtigungen bei neuen Anmeldungen, verbesserte Sitzungsverwaltung und Schutz des letzten nutzbaren Anmeldewegs.
- [ ] Sicherheits-Score auf nachvollziehbare tatsächliche Schutzmerkmale umstellen; Autorisierung, RLS/Mandantentrennung, Abhängigkeiten und Secret-Scan einschließlich Git-Historie prüfen.

### R02 – Importzentrum 2.0 · Release-kritisch
- [ ] Persistentes Importjournal und Auftragsübersicht; Upload fortsetzen, pausieren und abbrechen; serverseitige Hintergrundverarbeitung bei geschlossenem Browser; Checkpoints und idempotente Wiederaufnahme.
- [ ] Phasen, MB/s, Punkte/s, ETA, gültige/ungültige/doppelte Punkte, Vorschau, Bestandsvergleich und verständliche Fehlerdiagnostik.
- [ ] Reale, datenschutzgerecht bereitgestellte Google-Timeline-Exporte (Android/iOS) und weitere zugesagte Formate testen; synthetische Lasttests bis zur vorgesehenen Obergrenze von zehn Millionen Punkten, einschließlich Speichergrenzen, Abbrüchen und parallelen Jobs.

### R03 – App- und Web-Synchronisierung · Release-kritisch
- [ ] W3/W4 und aktuelle Main-Änderungen konfliktarm konsolidieren; konkurrierende Migrationen 025/026 anhand des dann aktuellen Schemas auf die nächste freie Version umnummerieren und separat testen.
- [ ] Inkrementeller und fortsetzbarer Abgleich, Netzwechsel, Offline-Puffer, Retry/Backoff, Konfliktbehandlung, Fotos, Privatzonen, Einstellungen, Sync-Journal und API-Versionskompatibilität.
- [ ] Mehrere reale Geräte (iPhone/iPad/Apple Watch/Android je nach verfügbarer App) mit Live-Versand, Widerruf, Offline-Abgleich und Privatzonen testen; bestehende App-Repos/Verträge berücksichtigen; keine stillen Datenübertragungen.

### R04 – Performance und serverseitige Kartenengine · Hohe Priorität
- [ ] Serverseitige Vector Tiles, zoom- und ausschnittsabhängige Geometrien und Heatmaps, Zeitfilter, progressive Darstellung; Nutzer-/Filter-/Privatzonencaches sicher invalidieren.
- [ ] Statistik-Cache, weniger Neuberechnungen, adaptive Grafikqualität, WebGL-/2D-Fallback; große Konten, Netz- und Gerätebudgets messen.
- [ ] Verbindliche mobile Performance-Grenzen (LCP, CLS, TBT/Interaktion, Übertragungsgröße); Cold/Warm Cache und reale Safari-/iOS-/Android-Hardware prüfen.

### R05 – Hochwertige 3D-Kartenwelt · Produktdifferenzierung
- [ ] Echte regionale DGM1-/LoD2-Daten und Luftbilder mit Abdeckung, Quellenangaben, Lizenzen und Hardwareabnahme integrieren; Kamera-Kollisionsschutz auf realen Gebäuden und Terrain.
- [ ] Interaktive 3D-Höhenreliefs/-profile, realistische Sonnen-/Schatten-, Wetter-, Jahreszeiten- und Tag-/Nachtübergänge; animierte Tracks, Globus und hochwertiger Videoexport.
- [ ] Höhenband und interaktiven 3D-Jahresrückblick ausbauen; bestehende Grafikfunktionen und reduzierte Bewegung erhalten, Datenschutz und Performance prüfen.

### R06 – Live-Tracking-Cockpit · Kernfunktion
- [ ] Live-Position und bisherige Strecke, Empfangsqualität, GPS-Genauigkeit, Akkustand (sofern verfügbar), Latenz, letzte Übertragung, Offline-Erkennung, mehrere Geräte und gerätebezogene Statistik.
- [ ] Automatische Wiederverbindung, verständlicher Privatzonenstatus, historische Live-Strecken abspielen; Tests mit Netzwechsel, Tokenwiderruf und mehreren Geräten.

### R07 – Statistik und persönliche Entdeckungen · Produktqualität
- [ ] Jahres-/Monatsvergleich, besuchte Städte/Länder/Regionen, Rekorde, Lieblingsorte, häufige Strecken, Verkehrsmittel, Bewegungsmuster, Höhenmeter, Wetterstatistik und interaktive Kalender-Heatmaps.
- [ ] Automatische Tages-, Monats-, Jahresberichte und persönliche Reisechronik; einheitliche serverseitige Statistik, keine Doppelzählung, konsistente Zeitzonen/Privatzonen.

### R08 – Datenschutz und Freigaben · Release-kritisch
- [ ] Vorschau exakt wie öffentliche Freigabe, Ablauf/Widerruf, optionaler Passwortschutz, Tage/Strecken/Zeiträume, Start/Ziel verbergen und sensible Streckenabschnitte serverseitig ausschließen.
- [ ] Race Condition zwischen Privatzonenänderung und Freigabeerstellung beheben und gleichzeitige Anfragen testen; betroffene Freigaben automatisch entziehen/invalidieren; vorhandenen W4-Ansatz abgleichen.
- [ ] Vollständiger Datenexport einschließlich neuer Profilinformationen ohne Secrets, Löschprozesse und Backup-Aufbewahrung prüfen; strikte Kontentrennung, keine Standortdaten in Admin-/Monitoring-Logs.

### R09 – Admin- und Monitoring-Cockpit · Betriebsqualität
- [ ] API-Latenzen/Fehlerquoten, CPU/RAM/Speicher, Datenbankzustand, Import-/Export-Queues, Live-Verbindungen, Sync-Fehler, Backups, Release-Versionen, Fehlergruppierung und Alarmierung.
- [ ] Bestehendes Admin-Cockpit gezielt erweitern; Netdata/Datadog datensparsam anbinden und sensible Daten/Koordinaten ausschließen.
- [ ] Älteren SQLite-Sicherungsdienst (`quick_check`-Fehler im Audit) getrennt vom erfolgreichen Web1-Backup/PITR diagnostizieren; Relevanz, Recovery und Alarmierung klären.

### R10 – Einheitliches Design und Bedienbarkeit · Produktqualität
- [ ] Konsistentes Designsystem, Dialoge/Buttons/Status, Dark Mode, iPhone/iPad/Desktop, 320-px-Login-Überlauf nachprüfen und beheben, größere Schrift, Tastatur/Screenreader, reduzierte Bewegung.
- [ ] Onboarding, interaktive Produkttouren, Hilfecenter/Importanleitungen; verständliche API-Fehlercodes und lokalisierte Rückmeldungen statt generischem Fehlertext.
- [ ] Live- und synthetische eingeloggte Browserabnahme (Chromium/WebKit/Firefox, reale Geräte) aller Kernabläufe.

### R11 – SEO, Reichweite und datenschutzfreundliches Webtracking · Produktqualität
- [ ] Search Console, indexierbare URLs, Metadaten/strukturierte Daten, Deutsch/Englisch, eigenständige SEO-Landingpages zu Timeline-Import, GPX, Heatmap und 3D.
- [ ] Datenschutzfreundliche Besucherstatistik und aggregierte Conversion-Messung für Demo, Registrierung und erfolgreiche Importe; keine persönlichen GPS-Koordinaten oder Auth-Secrets erfassen.

### R12 – Produktionsreife und Deployment · Release-kritisch
- [ ] Isoliertes vollständiges Staging, versionsgebundenes Frontend-/Backend-Deployment, Branch-Schutz nach Freigabe, CI mit Regressionen und Migrationstests; kompatible Rollbacks.
- [ ] Backup und Restore praktisch abnehmen, Langzeit-/Lasttests, Quoten und Kontentrennung, echte Geräteabnahme, Release-Versionierung und aktualisierte Repository-/Vault-Dokumentation.
- [ ] Jede Änderung über Branch/PR, geprüfte Tests und gesonderte Produktionsfreigabe; keine ungeprüften Merges oder produktiven Migrationen. Aktuellen Stand und mögliche Paralleländerungen erneut abgleichen.

**Vorgeschlagene Reihenfolge:** zuerst R01/R08/R12 und kritische Auditbefunde (Sicherheit, Migration, Backups); danach R02/R03/R06/R04 (Kernfunktionen); anschließend R05/R07/R09/R10/R11 (Produktqualität, Betrieb, Reichweite); zum Schluss gesamtheitliche Release-Candidate-Abnahme in R12. KI, Zahlungsabonnements, soziale Funktionen und weitere komplexe Erweiterungen können nach einem stabilen ersten Release folgen. Keine Termine oder Fertigstellungsquoten ohne Prüfung.

---

Geprüft am 20.12.2026 (10:52 MEZ) gegen `61ed0bb`. [Betrieb und Tests](deploy/WEB1.md) · [Änderungen](CHANGELOG.md). Abgehakte Funktionen können weiterhin offene Abnahmepunkte haben.

### Entwicklungsstand auf `fix/lh2-20261220-w2` vom 20.12.2026

Diese Punkte beschreiben den Branch vor Merge und Freigabe. Der oben genannte Betriebsstand bleibt getrennt.

- [x] Identische Kreise im Web und Geräteabgleich je Konto zusammenführen. Ein wiederholter Aufruf verwendet die bestehende ID.
- [x] Migration 024 für die räumliche Prüfung von Privatzonen, mit Regressionstests am Äquator und Datumswechselmeridian.
- [x] Live-Abfrage auf letzte Sequenz je Strecke umgestellt. Punkte gebündelt einfügen, NDJSON bei passendem Accept-Encoding komprimieren.
- [x] Einstellungen je Schlüssel in Reihenfolge speichern, vorübergehende Fehler einmal wiederholen und Misserfolg anzeigen.
- [ ] Migration 024 vor dem produktiven Einsatz prüfen und gesondert freigeben. Auf Geräten auch ältere Caches nach Zonenänderungen kontrollieren.
- [ ] Datenvolumen, Laufzeit und Speicher großer Konten nach dem Update erneut messen.
- [ ] Reale Timeline-Dateien von Android und iOS sowie die Gerätekopplung mit Live-Versand, Widerruf, Offline-Abgleich und Privatzonen abnehmen.
- [ ] Fehlerberichte auswerten und Alarmierung festlegen. Die Erfassung ist vorhanden.

Die Detailplanung unten enthält Überschneidungen bei Kamera und Dächern. Die vorhandene statische Vorschau deckt die geplante Vorabprüfung vor `main` nur teilweise ab. Bestehende Geräteverwaltung, Einstellungen, Export und Kontolimits sind Teilfunktionen der geplanten Kontoverwaltung. Die öffentliche Anbieterabfrage meldete Passwortanmeldung und keine externen Anbieter. Branch-Schutz war laut GitHub für `main` deaktiviert.

Regel: Jeder erledigte Punkt wird hier abgehakt (`- [x]`), mit PR-Nummer dahinter, z. B. `(#52)`.

## Phase 0 · Stabilität

### Kritisch (P1)
- [x] 1. Desktop-Karte leer: `geo.js:33` ruft `mapBase()` auf, bevor `mapx.js` geladen ist (`pageerror: mapBase is not defined`) (#49)
- [x] 2. Rate-Limit pro echter Client-IP statt Proxy-Adresse (`guard()` in `accounts.py`, `throttle()` in `shares.py`; uvicorn `--proxy-headers`), Tracker-Ingest pro Gerät limitieren (#49)
- [x] 3. Freigabe-Limiter `seen` in `shares.py` regelmäßig aufräumen (in `cleanup()` aufnehmen) (#49)

### Wichtig (P2)
- [x] 4. Datenbank-Verbindungspool (`psycopg_pool`) (#49)
- [x] 4b. Live-Stream per `LISTEN/NOTIFY` (Migration 022), Heartbeat, begrenzte Abonnements, Fallback und Reconnect; reale Geräte-/Langzeitabnahme separat. (#73)
- [x] 5. Tracker-Ingest: Punkte gebündelt einfügen, Duplikate bei überlappenden Batches vermeiden (#49)
- [x] 6. Import-Prüfung mit Checkpoints pro Batch (100 000 Punkte), Fortsetzen nach Abbruch, Grenze 10 Mio. Punkte; Speicher-Fortschritt in `imports.phase/progress` statt im RAM (#63)
- [x] 7. `cloud.js`: Ladefehler älterer Jahre anzeigen, „Erneut laden“ (#49)
- [x] 8. HSTS-Header in Caddy (#49, live seit 18.12.2026)
- [x] 9b. Google-Linien (Timeline-Pfade) als Kartenschalter (#65)
- [x] 9. Wetter über eigenen Server mit Cache (`/api/v1/weather/day`, ~1 km gerundet, 60 Abrufe/min je IP), Datenschutzerklärung ergänzt (#65)
- [x] 10. `/api/v1/tracks` mit Paging statt hartem Limit 100 (#49)

### Kleinigkeiten (P3)
- [x] 11. iPhone: Kopfzeile zu breit, „Importieren“ abgeschnitten (#49)
- [x] 12. Desktop als Gast: leere Seitenleiste, Demo-Hinweis oder Anmelde-Aufruf zeigen (#49)
- [x] 13. Demo: MapLibre-Warnung „Expected number, found null“ — eigene Ausdrücke abgesichert (Heatmap-Gewicht, Säulenhöhe, Tempo-Farbe); verbleibende Meldungen stammen aus dem OpenFreeMap-Stil und verschwinden ohne dessen Kacheln (#65)
- [x] 14. Jahreswechsel: Strecken an lokaler statt UTC-Jahresgrenze trennen (#49)
- [x] 15. `/records` zählt Punkte in Privatzonen mit (`web1.visible` nutzen) (#49)
- [x] 16. Lint: ungenutzte Imports, `zip(strict=…)` (#49)
- [x] 17. Toten Code entfernen: `guest-expiry.js`, `tour-ui.js`, `terrain-gpu.js` (#49)
- [x] 18. „Teilen“-Knopf direkt in Karte und Tage (verlinkt `freigaben.html`) (#49)

### Absicherung
- [x] Playwright-Smoke im CI, rot bei Seitenfehlern (`tests/smoke.cjs`) (#49)
- [x] PostGIS im CI, DB-Tests laufen automatisch (war schon vorhanden: `backend/integration.sh`, Workflow Backend)
- [ ] Branch-Schutz für main (main deployt automatisch) – Einstellung in GitHub durch Sebastian

## Vorbereitung für die Kontoverwaltung (gilt ab sofort)

Entscheidung Sebastian, 18.12.2026: Die Kontoverwaltung kommt in Phase 4. Bis dahin wird alles so gebaut, dass sie sauber andocken kann:
- Daten immer an die interne Nutzer-ID (`web1.users.user_id`) hängen, nie an Login-Name, E-Mail oder Anbieter-Kennung.
- Anmeldung nur über eine Schnittstelle nutzen (`account()`/`identity()` im Backend, `/auth/me` im Frontend), keine neuen direkten Abhängigkeiten vom Zugangsschutz-Cookie `lh2gpx_session` oder der Konfigdatei.
- Sitzungen serverseitig speichern und widerrufbar halten (wie `web1`-Sitzungen), keine neuen langlebigen, nicht widerrufbaren Tokens.
- Keine Annahmen über das alte Datei-Login (feste Nutzerliste, Passwort in Konfig) in neuem Code.

## Phase 1 · Daten vollständig verarbeiten
- [x] Statistik und Rückblick auf dem Server: lokale Tage, Wochen, Wochentage, Rekorde, Serien, Quellen, Aktivitäten, Regionen; geteilter Rückblick nutzt dieselbe Engine (#52)
- [x] Formate: KML/KMZ, GeoJSON, FIT, TCX, gz, Apple-Health-Export (Workout-Routen), Strava-Massenexport (#50)
- [x] Google `Timeline.json` (Android, iOS) und `Records.json` mit formatgetreuen Testdateien abgesichert (Fixtures in backend/tests/fixtures) (#77); echte Handy-Exporte noch nicht geprüft
- [x] Fotos ins Webkonto, per EXIF-Zeit an Strecken hängen (#56)
- [x] Lieblingsorte (Clustering der Aufenthalte, ~120 m) und Verkehrsmittel-Erkennung für GPS-Strecken nach Geschwindigkeit (#62)
- [x] Ortsnamen für unbenannte Orte über selbst gehostetes Photon (vorhandener Deutschland-Index, Migration 023, Timer `lh2gpx-web1-geonames` aktiv) (#77)
- [x] Export GPX/KML/GeoJSON pro Zeitraum (im Browser aus Webkonto-Daten, Privatzonen beachtet) (#50)
- [x] Import-Checkpoints und Fortsetzen nach Abbruch (siehe Punkt 6) (#63)

## iOS-App-Sync mit dem Webkonto (entschieden 18.12.2026)
Tracker-App, eigenes Modul. Beide Richtungen, der Server ist die Quelle der Wahrheit. Anmeldung über das QR-Pairing (Sync pro Gerät auf der Website erlauben), ab Phase 4 über das Konto. iCloud vorerst nicht, später möglich. Vertrag: `docs/SYNC-API.md`.
- [x] Backend: Änderungsfeed mit Löschmarkern, Upload von Strecken, Fotos mit Ort, Privatzonen, Einstellungen, Statistik für die App, Schalter pro Gerät (#58)
- [x] Caddy-Freigabe `/api/v1/sync/*` (live 18.12.2026, Backend 1210535)
- [x] Höheres Limit für den ersten Abgleich (#67)
- [x] iOS: lokaler Speicher, Warteschlange offline, Abgleich beim Öffnen, per Knopf und im Hintergrund; große Mengen nur im WLAN, Mobilfunk als Einstellung (iOS PR 57, 58)
- [x] iOS: Fotos in der App aufnehmen, auf der Karte am Aufnahmeort, Ebene ein- und ausschaltbar (iOS PR 57, 58)
- [x] iOS: Statistik aus dem Webkonto anzeigen (iOS PR 57, 58)
- [x] Website: App-Fotos auf der Karte am Aufnahmeort (Ebene schaltbar) (PR 74)

## Phase 2 · Einheitliche UI/UX
- [x] Design-Tokens aus iOS-Designsystem „Gelände“ als CSS-Variablen (PR 51)
- [x] Komponenten-Basis: Buttons, Sheets, Toasts, leere Zustände, Ladeskelette, Fehlerkarten (PR 51; Ansichten umgestellt in PR 80 und PR 81: Buttons in Karte, Tage, Statistik, Import, Live, Tour, Login, Ladeskelette für Webkonto-Statistik und Freigabe)
- [ ] Build-Schritt (esbuild): ES-Module statt Globals, Minify, Cache-Busting — zurückgestellt (18.12.): gemessen spart Minify nur 7 % (index-Skripte gzip 105 → 97 kB, Code ist schon kompakt), Cache-Busting läuft über die SW-Version. Eine Bündelung würde jeden Beitrag (Codex, Phase 1) zu einem Build-Schritt zwingen, da der Server-Publisher nur committete dist-Dateien ausliefert. ESM-Umstellung zusammen mit MapLibre v6.
- [x] MapLibre v6 (ESM) — 6.22.0 als ES-Modul ohne Build-Schritt: maplibre.js lädt das Modul und stellt maplibregl global bereit, Worker selbst gehostet (PR 79)
- [x] Barrierefreiheit WCAG 2.2 AA, `prefers-reduced-motion` überall (PR 53: axe im CI, Skip-Links, Fokus nicht verdeckt, JS-Animationen; Tastaturprüfung der Karte: alle Bedienelemente und Orte per Tab erreichbar und benannt, Kartenfläche mit deutscher Beschreibung, PR 75)
- [x] Leistungsbudget mit Lighthouse im CI (PR 55: A11y ≥ 0,95, Best Practices ≥ 0,9, CLS ≤ 0,1, JS ≤ 1,1 MB, CSS ≤ 200 kB als Fehler; Performance/LCP/TBT als Warnung)
- [x] Gast-Erlebnis ohne leere Flächen (PR 54: Gast-Karte unter „Mehr“ mit Anmelden/Demo; PR 78: Konto-Werkzeuge wie Import, Export, Sicherung, Tracker für Gäste ausgeblendet)
- [x] Tagesauswahl auf der Karte: seitlich wischbare Tagesleiste (Wochentag, Datum, km; „Alle“ = Zeitraum) und Monatskalender zum Springen, nur Tage mit Daten wählbar (`daybar.js`/`daybar.css`) (PR 90)

## Landingpage (nach Phase 2, parallel zu Phase 3, ca. 2–3 Tage)
- [x] 3D-Hero: echte 3D-Karte mit animierten GPS-Tracks der Demo-Woche (3D-Stadt, Wiedergabe, Woche, Heatmap) (PR 82)
- [x] Abschnitte: Zeitachse → Touren in 3D → 3 Schritte → iPhone-App → Datenschutz → Pro-Hinweis (PR 82)
- [x] Datenschutz-Abschnitt, Formate, FAQ (PR 82)
- [x] Handlungsaufrufe „Demo ansehen“, „Anmelden“ (PR 82)
- [x] Landingpage 2.0: Karte als Bühne mit Globus-Anflug, Scroll-Kapiteln, Bento, FAQ; Standbild-Fallback (Stufe 0/ohne WebGL 2), reduzierte Bewegung; SEO + Open-Graph (`og.png`, JSON-LD, Canonical, `robots.txt`) (PRs 91, 92)
- [x] Kapitel „Wetter“: Weltreise zu 9 Orten mit passender Wetterlage auf echten Straßen (vorberechnet, `demo-world.json`) (PR 97)
- [x] Alle Kapitel wie das Wetterkapitel (Verfolgerkamera, Wetter je Kapitel), Demo-Woche auf echten Wegen (`demo-week-routes.js`), neue Strecken-Darstellung mit Kontur, Pfeilen, Namen; Strecke bleibt bei Regen/Schnee/Nebel sichtbar (PR 102)
- [ ] Kameraschutz für App und Landingpage auf realen Geräten abnehmen. Am 20.12. wieder aufgenommen und im Entwicklungszweig integriert.
- [ ] LCP < 2,5 s mobil im echten Gerät bestätigen (Lighthouse-CI läuft)

## Phase 3 · 3D und Animation
- [x] Animierte Wiedergabe als Kometenschweif (MapLibre `line-gradient`, liegt auf dem Gelände; statt deck.gl `TripsLayer`, spart ~300 kB), Farbe nach Tempo/Höhe wie bisher (PR 85)
- [x] Realistische Karte Teil 1: LGLN DOP20-Luftbilder (WMS, CC BY 4.0, „LGLN (Jahr)“) im 3D-Modus in Niedersachsen, weltweit OpenFreeMap-Gebäude (PR 88; CSP: `sudo bash deploy/apply-csp-lgln.sh`)
- [ ] Regionales DGM1 und LoD2 mit echten Daten abnehmen. [Werkzeug und Grenzen](docs/REGIONAL-3D.md) für die vorbereitete Verarbeitung von Höhenrastern und CityGML.
- [x] Himmel, Nebel, Schummerung (Karte nach Sonnenstand, jetzt auch Demo/Landing/Freigaben-Karte) (PR 85)
- [x] Globus (`atlas.js`) als MapLibre-Globus mit Atmosphäre und Flug zu den Wegen (PR 85)
- [x] Kamera-Flüge über Touren (Knopf „Flug“ in der Zeitachse), Video-Export als MP4 (WebCodecs + mediabunny, Namensnennung im Bild) (PR 85)
- [x] Jahresrückblick als 3D-Story: „Jahr in 3D“ in der Statistik (Globus → Hexsäulen-Heatmap → längste Tour pro Monat mit Kometenschweif → Abschluss), Privatzonen ausgeblendet, MP4-Export (PR 89). Offen: Höhenprofil als 3D-Band
- [x] Wetter in 3D ausgebaut: Sturm mit Laub und Böen, sichtbarer Wind, Gewitter mit Blitzen, Nebelbänke, Wolkenschatten, Schnee auf Dächern, Wetterkarte mit Windrose und Sturmhinweis, Vorschau-Lagen (PR 93)
- [x] Jedes echte Wetter in 3D: alle Open-Meteo-Wettercodes (Niesel, Eisregen, Hagel, Schneegriesel, Schauer, Raureif) plus Hitze, Frost, Nacht; Karte färbt sich passend ein; 21 Vorschau-Lagen; 3D-Karte standardmäßig an (PR 94)
- [x] Kartenfehler behoben (MP4 mit Wetter, Windrose, LGLN nur in Niedersachsen, Wolken/Nebel am Boden, Nacht-Vorschau) und 3D realistischer: Schummerung aus mehreren Richtungen, 3D-Wald, Fensterlicht bei Nacht (PR 96)
- [x] Neuladen der Karte behoben, 3D-Wald verschwindet mit 3D, Wasser mit Wellen und Glanz, Lichter bei Nacht (PR 98)
- [x] Kartenstil neu gegliedert mit Erklärungen, Effekte standardmäßig „Alle“, Anflug auf heute bzw. Live-Punkt (PR 100)
- [x] Automatische Nachtkarte, Jahreszeiten, echte Wolkendecke, Sonnenlauf im Zeitraffer, Wetterwechsel mit Wetterleiste, Mond mit Phase und Polarlicht (Kp, GFZ), DWD-Regenradar synchron zur Wiedergabe (PR 103, CSP maps.dwd.de)
- [x] Qualitäts- und Stabilitätsfixes: Waldflächen im 3D-Modus hangfolgend (`fill` statt `fill-extrusion`), Höhenkachel-Abbruch (`abortController` in `demterrain`/`lpdem`), Gäste ohne unnötige 401-Aufrufe, `wood-pattern`-Warnung behoben, `elevation` threadsicher parallelisiert (`332fddc`, `af08587`)
- [ ] Höhenband im Streckenlabor und Kameraführung auf Hardware prüfen. Integration des Höhenbands in den Jahresrückblick bleibt offen.
- [x] Übergänge mit View Transitions API: Seiten, Kartenstil-Tabs, Landing → App, Design-Wechsel als Kreis vom Knopf; Kopfzeile bleibt stehen (PR 87)
- [x] „Modern“ (OpenFreeMap) als Standardkarte, 3D-Einstellungen ausgebaut (Schummerung, Gebäudestil/-deckkraft, Dunst, Kameraflug-Länge/-Abstand), echtes Wetter im 3D-Modus (Himmel/Nebel/Licht nach Wetterlage, Regen/Schnee/Gewitter als Partikel, folgt der Wiedergabe) (PR 86)
- [x] Geräte-Stufen: `tier.js` (Auto/Alle/Reduziert/Flach unter Kartenstil → 3D), Pixeldichte gedeckelt (PR 85)

### Plan Phase 3 (historisch, Stand 18.12.2026)

Umgesetzt am 19.12.2026 bis auf LoD2 (Punkt 5, Teil 2) und das Höhenprofil-Band (Punkt 7). Abweichung: statt deck.gl `TripsLayer` MapLibre `line-gradient` (Punkt 3), kein H3/deck.gl im Jahresrückblick. Die Tabelle bleibt als Planungsstand erhalten.

Rahmen: nur kostenlose Quellen, Cesium ion ausgeschlossen (nicht kommerziell). Phase 3 startet erst, wenn Phase 2 MapLibre v6 + ES-Module in `mapx.js` gemergt hat (heute v5.24.2), sonst bauen beide an derselben Datei. Die Foto-Ebene des Sync-Threads bleibt eine eigene MapLibre-Ebene (Symbol/HTML-Marker) oberhalb aller 3D-Ebenen; jede neue Ebene wird mit `beforeId` darunter einsortiert. Neue Kachel-Hosts brauchen jeweils eine CSP-Erweiterung per Sudo-Skript (wie `deploy/apply-csp-*.sh`).

| # | Punkt | Ansatz | Quelle / Lizenz | Aufwand | Risiken |
|---|---|---|---|---|---|
| 1 | Geräte-Stufen | `tier.js`: WebGL2, `deviceMemory`, `hardwareConcurrency`, `prefers-reduced-motion`, Spar-Modus, kurze FPS-Messung → Stufe 0 (2D), 1 (3D ohne Effekte), 2 (alles). Manuelle Umschaltung in Kartenstil. | – | 1 Tag | Safari meldet kaum Gerätedaten → FPS-Messung entscheidet |
| 2 | Himmel, Nebel, Schummerung | MapLibre `setSky` (Himmel, Horizont-Nebel, `atmosphere-blend`), `hillshade` aus vorhandenem DEM, Farben aus `tokens.css` hell/dunkel; Tageszeit-Licht optional über `light`. | DEM wie bisher (AWS Terrain Tiles, frei) | 1–2 Tage | Teilweise schon in `mapx.js`; Kontrast der Strecke auf Schummerung prüfen |
| 3 | TripsLayer-Wiedergabe | `@deck.gl/maplibre` `MapLibreOverlay` `interleaved: true` (laut deck.gl-Doku für MapLibre v5/v6 inkl. Globus), `TripsLayer` mit Zeitstempeln aus `/api/v1/records`, Farbe nach Tempo/Höhe, Steuerung über die bestehende Zeitachse. deck.gl als ES-Modul vendoren (nur core+layers+geo-layers+maplibre, ~300 kB gz) und nur bei Stufe ≥ 1 nachladen. | deck.gl MIT | 3–4 Tage | Größe; Terrain wird im interleaved-Modus nicht berücksichtigt → Höhe selbst als z setzen oder Terrain während Wiedergabe flach; große Tage vorher vereinfachen |
| 4 | Globus angleichen | `atlas.js` durch MapLibre-Globus (`projection: globe`) mit gleichem Himmel/Stil ersetzen statt eigenem WebGL; Übergang Globus → Region per `flyTo`. | OpenFreeMap (frei, OSM ODbL) | 1–2 Tage | Kleines Risiko; altes `atlas.js` danach löschen |
| 5 | Realistische Karte Niedersachsen | DOP20 als Rasterquelle (WMS/WMTS des LGLN) ab Zoom 14 nur in NI-Grenze; LoD2: CityGML aus OpenGeoData.NI einmalig auf dem Server zu PMTiles mit Gebäudehöhen konvertieren (`fill-extrusion`), später optional echte Dachformen als 3D Tiles über deck.gl `Tile3DLayer`. Außerhalb NI: OpenFreeMap-Gebäude wie heute. | LGLN OpenGeoData.NI, CC BY 4.0, Namensnennung „LGLN (Jahr)“; DOP20-Verfügbarkeit, Endpunkt und Abrufgrenzen vor Start prüfen | 4–6 Tage | Datenmenge (Kreise Oldenburg/Umland zuerst), WMS-Last → eigener Kachel-Cache auf dem Server; CSP; Konverter-Pipeline pflegen |
| 6 | Kameraflüge + Video | Kamerapfad aus vereinfachter Strecke (Peilung geglättet, Höhe nach Tempo), `jumpTo` pro Frame im festen Takt; Export: Canvas-Frames → WebCodecs → MP4 mit `mediabunny` (MPL-2.0). Fallback ohne WebCodecs: `MediaRecorder` (WebM) oder Knopf ausblenden. | mediabunny MPL-2.0 | 3–4 Tage | Kacheln müssen vor jedem Frame geladen sein (`idle` abwarten → langsamer als Echtzeit); iOS Safari Encoder-Grenzen; Namensnennung im Video einblenden |
| 7 | 3D-Rückblick | Scroll-Story aus `/stats/{year}`: H3-Hexagon-Heatmap (`H3HexagonLayer`, `h3-js` Apache-2.0, Aggregation serverseitig), Höhenprofil als 3D-Band (`PathLayer` mit z), Kameraflug pro Monat, Export über Punkt 6. | eigene Daten | 4–5 Tage | Hängt an 3 + 6; Datenschutz: Privatzonen auch in Hexagons ausblenden |
| 8 | Übergänge | View Transitions API (same-document) zwischen Tabs/Ansichten, `prefers-reduced-motion` respektieren, ohne Unterstützung einfach sofort umschalten. | – | 1–2 Tage | WebGL-Canvas kann nicht weich überblendet werden → Karte per Screenshot-Standbild überblenden |

Reihenfolge: 1 Geräte-Stufen → 2 Himmel/Nebel → 4 Globus → 3 TripsLayer → 6 Kameraflüge/Video → 7 3D-Rückblick → 5 LGLN (parallel ab 3 möglich, braucht Server-Pipeline + CSP) → 8 Übergänge (jederzeit, unabhängig). Gesamt ca. 18–26 Tage. Vor 5 und vor Bezahlfunktionen: Lizenzen und Namensnennungen in Phase 4 „Lizenzen“ eintragen.

## Phase 4 · Betrieb und Sicherheit
- [x] Fehler-Monitoring, schlank: Migration 020 (`web1.errors`), `POST /api/v1/errors`, `dist/report.js`, nur erlaubte Fehlerkategorien und bekannte Codepositionen (#70; Route am 19.12.2026 öffentlich erreichbar geprüft). Offen: Auswertung/Alarmierung.
- [x] Postgres-Backups mit Point-in-Time-Recovery: WAL-Archiv + wöchentliche Basis, age-verschlüsselt auf Storage Box, Restore-Test (#68, #69)
- [ ] Staging-Umgebung vor main
- [ ] Lizenzen (Open-Meteo, Kartendienste) vor Bezahlfunktionen klären. Sentinel-2 cloudless: nur Ausgabe 2016 ist CC BY 4.0, ab 2018 nicht-kommerziell (NC)

### Kontoverwaltung (Teil von Phase 4, umgesetzt am 20.12.2026 in `18f824b` / `cabdc43`)
- [x] Ein Kontosystem in der Datenbank (`web1.accounts`, `web1.auth_identities`, `web1.auth_challenges`, `web1.audit_log`, Migration 025, live 20.12.2026) statt separater Zugangsschutz-Konfigdatei + Webkonto
- [x] Anmeldung mit Google (OIDC Code-Flow + PKCE S256, live aktiviert 20.12.2026) und Apple (OIDC + ES256-JWT + `form_post`, live aktiviert 20.12.2026)
- [x] E-Mail + Passwort (`scrypt`, Anmeldung & Registrierung) und Passkeys (WebAuthn ES256/RS256 Registrierung & Login)
- [ ] Magic Link, optional TOTP, E-Mail bestätigen, Passwort zurücksetzen, E-Mail-Wechsel per Bestätigungslink, Hinweis bei neuem Gerät (SMTP)
- [x] Profil und Einstellungen (Anzeigename, E-Mail, Passwortwechsel, Verknüpfung mit App-Einstellungen & Privatzonen unter `account.html` / `#mehr`)
- [x] Sitzungen und Geräte: Liste aktiver Sitzungen mit Browser & gekürztem IP-Hinweis (`/24`/`/48`), einzeln oder alle anderen abmelden (30-Tage-DB-Sitzung in `__Host-web1`)
- [x] Mehrere Anmeldewege verknüpfen und trennen (Passkey, Passwort, Google, Apple; letzter Anmeldeweg geschützt)
- [x] Kontoseite (`account.html`) mit JSON-Export, sofortiger Kontolöschung, Speicher und Kontingent; offen: 7 Tage Bedenkzeit vor endgültiger Löschung
- [x] Admin-Ansicht (`admin.html`): Nutzerliste, Suche, Speicher, Rolle (`user`/`admin`), Sperren/Entsperren, dynamische Kontingente (`quota_bytes`), Audit-Log (ohne Standortdaten); offen: Einladungs-Links
- [x] Rate-Limits pro Konto und IP (`ratelimit.py`), exponentielle Sperre nach Fehlversuchen, Datenschutzerklärung (`dist/datenschutz.html`) angepasst
- [ ] Später: Tarife und Bezahlung
