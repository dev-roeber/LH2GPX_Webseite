# LH2GPX Web · Roadmap

Stand: 18.12.2026, geprüft auf main `dcee093` (0.6.0-beta.5). Ausführlicher Bericht mit Begründungen: Claude-Doc „LH2GPX Web: Prüfbericht und Ausbauplan“.

Regel: Jeder erledigte Punkt wird hier abgehakt (`- [x]`), mit PR-Nummer dahinter, z. B. `(#52)`.

## Phase 0 · Stabilität

### Kritisch (P1)
- [ ] 1. Desktop-Karte leer: `geo.js:33` ruft `mapBase()` auf, bevor `mapx.js` geladen ist (`pageerror: mapBase is not defined`)
- [ ] 2. Rate-Limit pro echter Client-IP statt Proxy-Adresse (`guard()` in `accounts.py`, `throttle()` in `shares.py`; uvicorn `--proxy-headers`), Tracker-Ingest pro Gerät limitieren
- [ ] 3. Freigabe-Limiter `seen` in `shares.py` regelmäßig aufräumen (in `cleanup()` aufnehmen)

### Wichtig (P2)
- [ ] 4. Datenbank-Verbindungspool (`psycopg_pool`), Live-Stream per `LISTEN/NOTIFY` statt Polling alle 2 s
- [ ] 5. Tracker-Ingest: Punkte gebündelt einfügen, Duplikate bei überlappenden Batches vermeiden
- [ ] 6. Import-Speichern mit Checkpoints pro Batch, Fortschritt in `imports.phase/progress` statt nur im RAM
- [ ] 7. `cloud.js`: Ladefehler älterer Jahre anzeigen, „Erneut laden“
- [ ] 8. HSTS-Header in Caddy
- [ ] 9. Wetter über eigenen Server mit Cache statt direkt an Open-Meteo (429, Lizenz)
- [ ] 10. `/api/v1/tracks` mit Paging statt hartem Limit 100

### Kleinigkeiten (P3)
- [ ] 11. iPhone: Kopfzeile zu breit, „Importieren“ abgeschnitten
- [ ] 12. Desktop als Gast: leere Seitenleiste, Demo-Hinweis oder Anmelde-Aufruf zeigen
- [ ] 13. Demo: MapLibre-Warnung „Expected number, found null“
- [ ] 14. Jahreswechsel: Strecken an lokaler statt UTC-Jahresgrenze trennen
- [ ] 15. `/records` zählt Punkte in Privatzonen mit (`web1.visible` nutzen)
- [ ] 16. Lint: ungenutzte Imports, `zip(strict=…)`
- [ ] 17. Toten Code entfernen: `guest-expiry.js`, `tour-ui.js`, `terrain-gpu.js`
- [ ] 18. „Teilen“-Knopf direkt in Karte und Tage (verlinkt `freigaben.html`)

### Absicherung
- [ ] Playwright-Smoke im CI, rot bei Konsolenfehlern
- [ ] PostGIS als CI-Service, DB-Tests laufen automatisch
- [ ] Branch-Schutz für main (main deployt automatisch)

## Kontoverwaltung (direkt nach Phase 0, ca. 6–9 Tage)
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

## Phase 1 · Daten vollständig verarbeiten
- [ ] Statistik und Rückblick komplett auf dem Server (Tage, Wochen, Jahre, Rekorde, Serien, Regionen)
- [ ] Formate: KML/KMZ, GeoJSON, FIT, TCX, Apple-Health-Export, Strava-Massenexport
- [ ] Google `Timeline.json` vom Handy (`semanticSegments`) mit echten Testdateien absichern
- [ ] Fotos ins Webkonto, per EXIF-Zeit an Strecken hängen
- [ ] Lieblingsorte (Clustering), Ortsnamen über selbst gehostetes Photon/Nominatim, Verkehrsmittel-Erkennung
- [ ] Export GPX/KML/GeoJSON pro Zeitraum oder Auswahl (serverseitig)
- [ ] Import-Checkpoints und Fortsetzen nach Abbruch (siehe Punkt 6)

## Phase 2 · Einheitliche UI/UX
- [ ] Design-Tokens aus iOS-Designsystem „Gelände“ als CSS-Variablen
- [ ] Komponenten-Basis: Buttons, Sheets, Toasts, leere Zustände, Ladeskelette, Fehlerkarten
- [ ] Build-Schritt (esbuild): ES-Module statt Globals, Minify, Cache-Busting
- [ ] MapLibre v6 (ESM) nach Build-Schritt
- [ ] Barrierefreiheit WCAG 2.2 AA, `prefers-reduced-motion` überall
- [ ] Leistungsbudget mit Lighthouse im CI
- [ ] Gast-Erlebnis ohne leere Flächen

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
- [ ] Fehler-Monitoring (z. B. GlitchTip selbst gehostet)
- [ ] Postgres-Backups mit Point-in-Time-Recovery
- [ ] Staging-Umgebung vor main
- [ ] Lizenzen (Open-Meteo, Kartendienste) vor Bezahlfunktionen klären
