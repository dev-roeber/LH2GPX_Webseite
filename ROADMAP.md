# LH2GPX Web · Roadmap

Stand: 18.12.2026, aktualisiert auf main `2ed455f` (0.6.0-beta.5). Ausführlicher Bericht mit Begründungen: Claude-Doc „LH2GPX Web: Prüfbericht und Ausbauplan“.

Regel: Jeder erledigte Punkt wird hier abgehakt (`- [x]`), mit PR-Nummer dahinter, z. B. `(#52)`.

## Phase 0 · Stabilität

### Kritisch (P1)
- [x] 1. Desktop-Karte leer: `geo.js:33` ruft `mapBase()` auf, bevor `mapx.js` geladen ist (`pageerror: mapBase is not defined`) (#49)
- [x] 2. Rate-Limit pro echter Client-IP statt Proxy-Adresse (`guard()` in `accounts.py`, `throttle()` in `shares.py`; uvicorn `--proxy-headers`), Tracker-Ingest pro Gerät limitieren (#49)
- [x] 3. Freigabe-Limiter `seen` in `shares.py` regelmäßig aufräumen (in `cleanup()` aufnehmen) (#49)

### Wichtig (P2)
- [x] 4. Datenbank-Verbindungspool (`psycopg_pool`) (#49)
- [x] 4b. Live-Stream per `LISTEN/NOTIFY` (Migration 022), Heartbeat, begrenzte Abonnements, Fallback und Reconnect; reale Geräte-/Langzeitabnahme separat.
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
- [ ] Google `Timeline.json` vom Handy (`semanticSegments`) mit echten Testdateien absichern
- [x] Fotos ins Webkonto, per EXIF-Zeit an Strecken hängen (#56)
- [x] Lieblingsorte (Clustering der Aufenthalte, ~120 m) und Verkehrsmittel-Erkennung für GPS-Strecken nach Geschwindigkeit (#62)
- [ ] Ortsnamen für unbenannte Orte über selbst gehostetes Photon (Server-Dienst, ca. 10 GB Index Deutschland/Europa)
- [x] Export GPX/KML/GeoJSON pro Zeitraum (im Browser aus Webkonto-Daten, Privatzonen beachtet) (#50)
- [x] Import-Checkpoints und Fortsetzen nach Abbruch (siehe Punkt 6) (#63)

## iOS-App-Sync mit dem Webkonto (entschieden 18.12.2026)
Tracker-App, eigenes Modul. Beide Richtungen, der Server ist die Quelle der Wahrheit. Anmeldung über das QR-Pairing (Sync pro Gerät auf der Website erlauben), ab Phase 4 über das Konto. iCloud vorerst nicht, später möglich. Vertrag: `docs/SYNC-API.md`.
- [x] Backend: Änderungsfeed mit Löschmarkern, Upload von Strecken, Fotos mit Ort, Privatzonen, Einstellungen, Statistik für die App, Schalter pro Gerät (#58)
- [x] Caddy-Freigabe `/api/v1/sync/*` (live 18.12.2026, Backend 1210535)
- [x] Höheres Limit für den ersten Abgleich (#67)
- [ ] iOS: lokaler Speicher, Warteschlange offline, Abgleich beim Öffnen, per Knopf und im Hintergrund; große Mengen nur im WLAN, Mobilfunk als Einstellung
- [ ] iOS: Fotos in der App aufnehmen, auf der Karte am Aufnahmeort, Ebene ein- und ausschaltbar
- [ ] iOS: Statistik aus dem Webkonto anzeigen
- [ ] Website: App-Fotos auf der Karte am Aufnahmeort (Ebene schaltbar)

## Phase 2 · Einheitliche UI/UX
- [x] Design-Tokens aus iOS-Designsystem „Gelände“ als CSS-Variablen (PR 51)
- [x] Komponenten-Basis: Buttons, Sheets, Toasts, leere Zustände, Ladeskelette, Fehlerkarten (PR 51, Umstellung bestehender Ansichten folgt)
- [ ] Build-Schritt (esbuild): ES-Module statt Globals, Minify, Cache-Busting — zurückgestellt (18.12.): gemessen spart Minify nur 7 % (index-Skripte gzip 105 → 97 kB, Code ist schon kompakt), Cache-Busting läuft über die SW-Version. Eine Bündelung würde jeden Beitrag (Codex, Phase 1) zu einem Build-Schritt zwingen, da der Server-Publisher nur committete dist-Dateien ausliefert. ESM-Umstellung zusammen mit MapLibre v6.
- [x] MapLibre v6 (ESM) — 6.22.0 als ES-Modul ohne Build-Schritt: maplibre.js lädt das Modul und stellt maplibregl global bereit, Worker selbst gehostet (PR phase2-maplibre6)
- [x] Barrierefreiheit WCAG 2.2 AA, `prefers-reduced-motion` überall (PR 53: axe im CI, Skip-Links, Fokus nicht verdeckt, JS-Animationen; Tastaturprüfung der Karte: alle Bedienelemente und Orte per Tab erreichbar und benannt, Kartenfläche mit deutscher Beschreibung, PR 75)
- [x] Leistungsbudget mit Lighthouse im CI (PR 55: A11y ≥ 0,95, Best Practices ≥ 0,9, CLS ≤ 0,1, JS ≤ 1,1 MB, CSS ≤ 200 kB als Fehler; Performance/LCP/TBT als Warnung)
- [x] Gast-Erlebnis ohne leere Flächen (PR 54: Gast-Karte unter „Mehr“ mit Anmelden/Demo; PR 78: Konto-Werkzeuge wie Import, Export, Sicherung, Tracker für Gäste ausgeblendet)

## Landingpage (nach Phase 2, parallel zu Phase 3, ca. 2–3 Tage)
- [ ] 3D-Hero mit Gelände und animierter Demo-Tour beim Scrollen
- [ ] Scroll-Story: Importieren → Karte → Tage → Statistik/Rückblick → Teilen
- [ ] Datenschutz-Abschnitt, Formate, FAQ
- [ ] Handlungsaufrufe „Demo ansehen“, „Anmelden“
- [ ] Hell/Dunkel, Standbild-Fallback, LCP < 2,5 s mobil, SEO + Open-Graph

## Phase 3 · 3D und Animation
- [ ] Animierte Wiedergabe mit deck.gl `TripsLayer` (interleaved), Farbe nach Tempo oder Höhe
- [ ] Realistische Karte: LGLN LoD2-Gebäude + DOP20 (Niedersachsen), weltweit OpenFreeMap-Gebäude
- [ ] Himmel, Nebel, Schummerung
- [ ] Globus (`atlas.js`) optisch an 3D-Szenen angleichen
- [ ] Kamera-Flüge über Touren, Video-Export (WebCodecs)
- [ ] Jahresrückblick als 3D-Story (H3-Hexagon-Heatmap, Höhenprofil als 3D-Band)
- [ ] Übergänge mit View Transitions API
- [ ] Geräte-Stufen: volle Effekte nur auf starken Geräten

## Phase 4 · Betrieb und Sicherheit
- [ ] Fehler-Monitoring: technischer Entwurf #70, nur erlaubte Fehlerkategorien und bekannte Codepositionen; CI/Release-Abnahme vor Aktivierung.
- [x] Postgres-Backups mit Point-in-Time-Recovery: WAL-Archiv + wöchentliche Basis, age-verschlüsselt auf Storage Box, Restore-Test (#68, #69)
- [ ] Staging-Umgebung vor main
- [ ] Lizenzen (Open-Meteo, Kartendienste) vor Bezahlfunktionen klären

### Kontoverwaltung (Teil von Phase 4, ca. 6–9 Tage)
- [ ] Ein Kontosystem in der Datenbank statt Zugangsschutz-Konfigdatei + separatem Webkonto
- [ ] Anmeldung mit Google und Apple (Clients legt Sebastian an)
- [ ] E-Mail + Passwort oder Magic Link, Passkeys, optional TOTP
- [ ] E-Mail bestätigen, Passwort zurücksetzen, E-Mail ändern, Hinweis bei neuem Gerät (SMTP)
- [ ] Profil und Einstellungen (Name, Avatar, Sprache, Zeitzone, Einheiten, Privatzonen, Freigabedauer)
- [ ] Sitzungen und Geräte: Liste, einzeln oder alle abmelden (ersetzt 30-Tage-Cookie)
- [ ] Mehrere Anmeldewege verknüpfen und trennen
- [ ] Kontoseite mit Export, Löschen (7 Tage Bedenkzeit), Speicher und Kontingent
- [ ] Admin-Ansicht: Nutzer, Speicher, sperren, Kontingente, Einladungen, Audit-Log (ohne Standortdaten)
- [ ] Rate-Limits pro Konto und IP, Sperre nach Fehlversuchen, Datenschutzerklärung anpassen
- [ ] Später: Tarife und Bezahlung
