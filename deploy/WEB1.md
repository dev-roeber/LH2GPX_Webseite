# Web1 auf devroeber

## Produktiver Release-Nachweis · 02.01.2027, 17:43 MEZ (Website `140c7ce`, Backend `2570046`)

Nur lesend geprüft, nichts am Betrieb verändert.

- **Website.** Version 2.55.0, `/var/www/lh2gpx/current` zeigt auf `releases/140c7ce2e87cf8421ca7a34b760a6aab8bfe83ae` (Merge von PR #271), live seit 17:16 MEZ. Alle 372 Dateien sind bytegleich mit `dist/` auf `main`.
- **Backend.** Version 2.54.0: API, Datenbank, Import, Export und Vorschau laufen seit 13:27 MEZ auf `2570046427f10f1fc87cd5b2403e8bc3fc9a8681` (PR #270). Gegenüber `main` fehlt nur die neue Versionsnummer. `GET /api/v1/ready` intern 200. Ortssuche und Straßenabgleich unverändert.
- **Datenbank.** Migrationsstand 39 per SQL gelesen. 53.037 von 313.187 Punkten gelten als Stillstand.
- **Caddy.** Caddyfile unverändert, SHA-256 `857b41e5…`.
- **Sicherungen.** Dump 02.01., 13:26 MEZ, letzter WAL-Versand 17:40 MEZ, Basissicherung 27.12.2026. Kein neuer Wiederherstellungstest.
- **Fehler-Monitoring.** 10 Gruppen in 7 Tagen, letzte Meldung 01.01., 20:46 MEZ (Wetter, langsam). Zu kurz für eine Aussage.
- **CI.** Alle Prüfungen sind auf `140c7ce` und `2570046` grün, beide Versionen haben Tag und GitHub-Release.
- **Nicht geprüft.** Alles hinter der Anmeldung mit echtem Konto und echte Geräte, auch der neue Live-Modus und der Kalender.

## Produktiver Release-Nachweis · 02.01.2027, 01:27 MEZ (Website und Backend `93818bf`, historisch)

Nur lesend geprüft, nichts verändert.

- **Website.** `/var/www/lh2gpx/current` zeigt auf `releases/93818bf45671e8d24e1066951028ef660ed81d18` (Merge von PR #265), live seit 01.01.2027, 23:44 MEZ. Alle 142 HTML-, CSS-, JS- und JSON-Dateien aus `dist/` waren öffentlich bytegleich mit `main`.
- **Backend.** API, Datenbank, Import, Export und Vorschau laufen seit 01.01.2027, 23:24 MEZ auf demselben Commit. Kein Rückstand zu `main`. Der Server läuft seit 29.12.2026, 15:22 MEZ. `GET /api/v1/ready` intern 200.
- **Höhen und Luftbilder.** Der Zwischenspeicher `~/.local/share/lh2gpx-ground` ist aktiv und belegt 9,7 GB, frei sind 161 GB. Regeln unter [Zwischenspeicher für Gelände und Luftbilder](#zwischenspeicher-für-gelände-und-luftbilder).
- **Ortssuche.** `lh2gpx-web1-places` läuft weiter auf dem Image `8cc6785`. Das ist gewollt.
- **Straßenabgleich.** Neuer Dienst `lh2gpx-web1-roads` (Valhalla, ohne Netzwerk) seit 29.12.2026, Straßennetz vom 29.12.2026, 8 GB auf der Platte. 39.065 Teilstücke in `web1.road_pieces` (gezählt am 29.12.). Einzelheiten unter [Wege an Straßen anpassen](#wege-an-straßen-anpassen).
- **Datenbank.** Migrationsstand 39 per SQL gelesen. 037: gemeinsame Mitteilungen, 038: Streckennamen, 039: Stillstand (`points.still`). 52.572 von 311.850 Punkten gelten als Stillstand, sie bleiben gespeichert.
- **Wikipedia.** `deploy/apply-csp-wikipedia.sh` lief am 29.12.2026, 12:07 MEZ. Die öffentliche CSP erlaubt `de.` und `en.wikipedia.org` in `connect-src`. Caddyfile SHA-256 `857b41e5…`, Sicherung `Caddyfile.before-lh2gpx-wikipedia-20261229-120717`.
- **Regenradar.** Timer für Europa (`lh2gpx-web1-radar`, letzter Lauf 01:25 MEZ) und die übrige Welt (`lh2gpx-web1-worldradar`, letzter Lauf 01:27 MEZ) sind aktiv.
- **Sicherungen.** Dump vom 01.01.2027, 23:23 MEZ, letzter WAL-Versand 02.01.2027, 01:10 MEZ, Basissicherung 27.12.2026, 03:10 MEZ. Kein neuer Wiederherstellungstest. Straßennetz und Zwischenspeicher liegen nicht in der Sicherung, beides lässt sich neu aufbauen.
- **Fehler-Monitoring.** 13 aktive Gruppen in 7 Tagen, keine Meldung seit dem Release vom 01.01., 23:24 MEZ (zu kurz für eine Aussage). Der `TypeError` in `wxfx.js` (zuletzt 31.12., 17:49 MEZ) ist mit #264 behoben. Langsam waren zuletzt: Luftbilder über `/api/v1/map/tiles` (786 Meldungen, zuletzt 31.12., 22:50 MEZ), Wegekacheln (28, 31.12., 21:30 MEZ), `/api/v1/weather/day` (45, 01.01., 20:46 MEZ) und `/api/v1/sync/stats` (38, 31.12., 10:31 MEZ). Gegen die Ursachen bei Luftbildern, Wetter und Statistik gehen #264 und #265, ihre Wirkung ist nicht gemessen. Ein `TypeError` ohne Ort (5, zuletzt 31.12., 18:25 MEZ) und `UnknownError` sind ungeklärt.
- **CI.** Alle Prüfungen sind auf `93818bf` grün.
- **Hinweis.** Zwei fehlgeschlagene Einträge `run-p….service` stammen von abgebrochenen SQL-Abfragen bei Prüfungen, kein Dienst ist betroffen.
- **Nicht geprüft.** Alles hinter der Anmeldung mit echtem Konto, echte Geräte, die angepassten Wege auf der echten Karte, die Ladezeit eigener Wege nach PR #253 im echten Konto, die Bildrate der 3D-Karte auf echten Geräten, das Sichern des Lebensfilms in „Fotos“ auf dem iPhone.

## Produktiver Release-Nachweis · 29.12.2026, 07:34 MEZ (Website `b25fc70`, Backend `b7979f8`, historisch)

Nur lesend geprüft, nichts verändert.

- **Website.** `/var/www/lh2gpx/current` zeigt auf `releases/b25fc7088f65a899118fa4d54250ab23c500725b` (Merge von PR #209), live seit 07:20 MEZ. Alle 118 HTML-, CSS-, JS- und JSON-Dateien aus `dist/` waren öffentlich bytegleich mit `main`.
- **Backend.** API, Datenbank, Import, Export und Vorschau laufen seit 29.12.2026, 05:46 MEZ auf `b7979f811cef3faab5e30f5448d5c7f0da1fe7d3` (PR #208). PR #209 ändert am Backend nichts. `GET /api/v1/ready` intern 200.
- **Ortssuche.** `lh2gpx-web1-places` läuft seit 23.12.2026 auf dem Image `8cc6785`. Das ist gewollt, `places.py` ist seitdem unverändert.
- **Deploy-Timer.** Prüft seit 28.12.2026, 20:05 MEZ alle 2 Minuten (`OnCalendar=*:0/2`, PR #198).
- **Wetterdienst.** Deutsches Regenradar und Warnungen lädt der Browser direkt von `maps.dwd.de`. Kein Schlüssel, kein Serverschritt, die CSP war schon passend. Warnungen: etwa 50 kB alle 5 Minuten bei sichtbarer Karte, Antwortzeit des DWD zwischen 1 und 14 s gemessen.
- **Serverkacheln.** Ab 100.000 Punkten kommen Wege als Vektorkacheln (`backend/app/tiles.py`) aus der Tabelle `web1.ways` mit fertigen Linien je Zoomstufe, aufgefrischt alle 60 s nach Änderungen. Gemessen an einer Wegwerfkopie der echten Daten: Aufbau 7 s, je Kachel 0,13 bis 0,45 s und höchstens 380 kB (Grenze 512 kB). Neue Abfragen immer an echten Daten messen, künstliche täuschen.
- **Wetterspeicher.** `web1.weather` hält vollständige vergangene Tage, Ort auf etwa 1 km gerundet, ohne Bezug zum Konto.
- **Europaradar.** Aktiv seit 29.12.2026, Einzelheiten unten bei `backend/ops/radar.py`.
- **Datenbank.** Migrationsstand 33 per SQL gelesen. 033: vorberechnete Wege `web1.ways` und Wetterspeicher `web1.weather`. Reihenfolge beim Release: Migration von Hand, dann Backend, dann Website.
- **Sicherungen.** Dump vom 29.12.2026, 05:45 MEZ, WAL 07:05 MEZ, Basissicherung 27.12.2026, 03:10 MEZ. Kein neuer Wiederherstellungstest.
- **Fehlerseite aktiv.** `deploy/enable-404.sh` lief am 23.12.2026, 06:40 MEZ. Eine unbekannte Adresse liefert Status 404 mit Inhalt. Caddyfile seitdem unverändert, SHA-256 `538e35a6…`.
- **Fehler-Monitoring.** 10 aktive Gruppen in 7 Tagen. Keine Meldung seit 28.12.2026, 17:46 MEZ, der Zeitraum ist zu kurz für eine Aussage.
- **CI.** Die fünf Pflichtprüfungen sind auf `b25fc70` grün.
- **Nicht geprüft.** Alles hinter der Anmeldung mit echtem Konto, echte Geräte.

## Produktiver Release-Nachweis · 23.12.2026, 00:25 MEZ (`7988379`, historisch)

Nur lesend geprüft, nichts verändert.

- **Website.** `/var/www/lh2gpx/current` zeigt auf `releases/798837972bc6ee47b4081b29692d353bc4b4b117` (Merge von PR #180), live seit 00:20 MEZ. Alle 108 HTML-, CSS-, JS- und JSON-Dateien aus `dist/` waren öffentlich bytegleich mit `main`.
- **Backend.** Alle fünf Dienste laufen seit 00:04 MEZ auf demselben Commit, `GET /api/v1/ready` intern 200. Von außen antwortet der Pfad absichtlich mit 404.
- **Datenbank.** Migrationsstand 32 per SQL gelesen. 031: Versionen je Jahr für den Zwischenspeicher, doppelter Index `points_time` entfernt. 032: Privatzonen-Markierung `points.hidden`, Importe in Blöcken, `web1.backups`.
- **Sicherungen.** `web1.backups` meldet Dump und WAL vom 22.12.2026, 23:46 MEZ, letzte Basissicherung 20.12.2026, 03:10 MEZ. Kein neuer Wiederherstellungstest.
- **Fehler-Monitoring.** Letzte Meldung 22.12.2026, 21:37 MEZ, also keine seit den Releases von PR #175 bis #180. Der Zeitraum ist zu kurz für eine Aussage.
- **Fehlerseite nicht aktiv.** `/404.html` ist veröffentlicht, unbekannte Adressen liefern aber weiter eine leere 404-Antwort. Der Caddy-Schritt `sudo bash deploy/enable-404.sh` steht aus (Caddyfile unverändert, SHA-256 `d8556214…`).
- **CI.** Die fünf Pflichtprüfungen sind auf `7988379` grün.
- **Nicht geprüft.** Alles hinter der Anmeldung mit echtem Konto, echte Geräte.

Datenverkehrsmessung, `/geo/` und Anmeldeanbieter sind seit dem folgenden Nachweis unverändert.

## Produktiver Release-Nachweis · 22.12.2026, 21:25 MEZ (`a93d08d`, historisch)

Nur lesend geprüft, nichts verändert.

- **Website.** `/var/www/lh2gpx/current` zeigt auf `releases/a93d08ddf25d06d3f754125c684c8edd2d27e9bf` (Merge von PR #172), live seit 21:10 MEZ. Alle 104 HTML-, CSS-, JS- und JSON-Dateien aus `dist/` waren öffentlich bytegleich mit `main`.
- **Backend.** Die Images von API, DB, Import, Export und Vorschau tragen denselben Commit, alle fünf Dienste laufen seit 21:00 MEZ. `GET /api/v1/ready` intern 200.
- **Datenbank.** Migrationsstand 30 per SQL gelesen. 030 legt `web1.traffic` an.
- **Datenverkehr.** Messung läuft (`WEB1_TRAFFIC_PORT=8001`, Caddy-Log `lh2gpx_traffic`), erste Stunde ist 21 Uhr MEZ am 22.12.2026. Davor gibt es keine Werte. `/api/v1/admin/traffic` antwortet ohne Sitzung mit 401.
- **Amtliche Geodaten.** `/geo/` liefert 20.118 Geländekacheln und 2.963 Gebäudekacheln, 298 MB, außerhalb von Git unter `/var/www/lh2gpx/geo`. Sie sind in keiner Sicherung dieses Projekts nachgewiesen, lassen sich aber mit `tools/ni_geo.py` neu erzeugen.
- **Anmeldung.** `/auth/providers`: Google, Apple, Passwort, Passkey und Registrierung an, `"reset": false` (kein Mail-Zugang, siehe [MAIL.md](../docs/MAIL.md)).
- **Sicherungen.** Verschlüsselter Dump vom 22.12.2026, 20:58 MEZ. WAL-Versand läuft alle 5 Minuten, letzte Basissicherung 20.12.2026, 03:10 MEZ. Kein neuer Wiederherstellungstest.
- **CI.** `api`, `postgis`, `checks`, `lighthouse` und `mobile` auf `a93d08d` grün. `main` ist geschützt und verlangt diese fünf Prüfungen, für Admins nicht erzwungen.
- **Nicht geprüft.** Anmeldung mit echtem Konto, Geräte, große echte Konten.

## Produktiver Release-Nachweis · 21.12.2026, 12:42 MEZ

- PR #126 (inkl. #127): `acd4200b5375af012e10af0738776a28a3670ca0` produktiv. Isolierter Build und Smoke-Test auf exakt diesem Tree erfolgreich; 37 lokale Node-Tests und beide Main-CI-Workflows grün.
- Verschlüsseltes Produktivbackup erfolgreich; aktive Import-/Exportaufträge vor Migration geprüft. SQL 028/029 atomar angewendet: Schema 29, Import-Qualität und optionale GPS-Genauigkeitsspalten. Fünf Dienste aktiv, Readiness HTTP 200.
- Frontend atomar veröffentlicht, vollständiger Dist-Abgleich und public SW-/web.js-Abgleich erfolgreich. Hauptseite HTTP 200, unauthentifizierte Tracks HTTP 401. SW `lh2gpx-web-4ddfc5e3a4e3bc44b91f756e`. Deploy-Timer wieder aktiv.
- Bei schemaabhängigen Releases: Timer gezielt pausieren, Backup und Live-Abgleich, geprüften Commit isoliert bauen/testen, Migrationen und Backend vor Frontend aktivieren, Readiness/Abgleich, Timer wiederherstellen. Keine neuen Deployment-Regeln oder automatisch angewendete Migrationen. Historische Nachweise unten.

## Betriebsnachweis vom 20.12.2026 · 10:50 MEZ (`61ed0bb`)

- Laufende Container-Images (`api`, `db`, `stage`) auf `61ed0bbb5723166d845223dcb5d6ad4b5bf4316b` (Apple-OIDC-`form_post`-Callback ohne `python-multipart` via `urllib.parse.parse_qs`, inkl. Unit-Test in `tests/test_auth_system.py`; `cabdc43` statisches Frontend unverändert unter `/var/www/lh2gpx/current`).
- Live-Datenbank `web1` ist auf Migrationsstand **25** (`backend/db/025.sql`, lokal vorab gegen PostGIS via `backend/db/check.sh` geprüft). Das bestehende Konto `a71a440d-3ff7-4e2c-a377-d09b32c83010` wurde mit `email=devroeber@icloud.com`, `role=admin` und dem bisherigen `scrypt`-Passwort-Hash in `web1.auth_identities` übernommen.
- `/etc/devroeber-caddy/Caddyfile` wurde (mit Backup `Caddyfile.bak-20261220-auth`, SHA-256 `87ed27c326a7684ffe23c074bf6953b18f249d0dbd98d6717199107583850b98`) für `/auth/*` und `/api/v1/{account,admin}/*` auf `127.0.0.1:18761` umgestellt, mit `/usr/local/libexec/devroeber-caddy/caddy validate` geprüft und über `caddy-devroeber-public.service` neu geladen.
- API-Container mountet `~/.config/lh2gpx-auth` read-only als `/run/lh2gpx-auth` (`LH2GPX_OIDC_CONFIG=/run/lh2gpx-auth/config.json`). Google-OIDC (PKCE S256) und Apple-OIDC (`de.devroeber.lh2gpx.web`, ES256-JWT + `form_post`) sind live aktiv (`GET /auth/providers` → `{"providers":["google","apple"],"password":true,"passkey":true,"registration":true}`, `GET /auth/oidc/{google,apple}/start` → `302`).
- Live-Prüfungen: `http://127.0.0.1:18762/api/v1/ready` (`200`), `https://lh2gpx.devroeber.de/{login,account,admin}.html` (`200`), `/auth/me` und `/api/v1/admin/users` ohne Sitzung (`401`), Apple-Login live im Browser durch Sebastian bestätigt (10:51 MEZ). Unit-Tests: Frontend `npm run check && npm test` (31/31), Backend `tests/test_auth_system.py` (5/5). Offen: interaktive End-to-End-Abnahme von Google-Login, Passkey-Registrierung und Admin-Ansicht im Browser.

## Betriebsnachweis vom 20.12.2026 · 01:05–01:09 MEZ

- GitHub `main` und das Ziel von `/var/www/lh2gpx/current` entsprachen `5026836ca30ee882e6ff1dfc9c6a017f3f4d8107`. Der Vergleich mit `dist/` war ohne Abweichung. Für `index.html`, `sw.js`, `web.js` und `live.js` stimmten auch die öffentlichen SHA-256-Prüfsummen mit Git überein.
- Die Images für DB, API, Import, Export und Vorschau trugen denselben Commit. Alle 26 Python-Module in `/srv/app` des API-Containers entsprachen Git. DB und API meldeten sich als gesund. Import und Export liefen, ein echter Auftrag wurde hier nicht ausgelöst.
- `GET /api/v1/health` antwortete intern auf Port 8000 mit 200 und über die öffentliche Domain mit 404. Für die Funktionsprüfung den internen Endpunkt verwenden. Die statische Vorschau ist keine vollständige Vorabumgebung.
- [Web-CI](https://github.com/dev-roeber/LH2GPX_Webseite/actions/runs/50553061154) und [Backend-CI](https://github.com/dev-roeber/LH2GPX_Webseite/actions/runs/50553061141) erfolgreich. Lokaler Chromium-Aufruf der Startseite und vier Ansichten bei 390 und 1280 Pixeln ohne beobachteten JavaScript- oder HTTP-Fehler. Keine Konto- oder Geräteabnahme.
- Beim isolierten PostGIS-Lauf aus dem Git-Archiv bestanden 55 von 56 Tests. In `test_consent` scheiterte die Gastvorschau. Der separate Parser lief auf dem instrumentierten Host beim Lesen unter dem 256-MiB-Limit in einen MemoryError. Ein separater Container aus dem API-Image lieferte für dieselbe synthetische Eingabe einen Punkt. Das belegt die Parserfunktion im Image, der vollständige Gastablauf bleibt separat zu prüfen.

Die folgenden datierten Abschnitte dokumentieren frühere Stände und Betriebsverfahren.

## Abgleich vom 17.12.2026

Vor der Vereinheitlichung lief die Website mit 3b325be (PR #32 und #35, Cache map-3), die API und der Import mit 0e67cde, der Export mit ba3b327. Die private Vorschau enthielt noch redesign-9. Die API verarbeitet auch Tiles. Der Anmeldedienst und der öffentliche Caddy laufen außerhalb der fünf Web1-Container. Die vorherigen Web1-PRs #13–21, #23–27 und #31 bilden eine zusammenhängende Historie bis 58dc95a. #22 war bereits gemergt. #34 enthält deren Backend samt Korrekturen und Migration 012. Das frühere dist/web1.js war ein Prototyp. Die aktuelle Oberfläche bleibt erhalten. Der Gast-Prototyp ist nicht öffentlich aktiviert.

## Hinweise aus dem Betrieb (18.12.2026)

- Migrationen vor dem Merge anwenden: `main` geht automatisch live, die Aktivierung führt keine Migrationen aus.
- In einer Shell ohne Benutzersitzung Podman über `systemd-run --user --wait --pipe --quiet podman …` aufrufen.
- Skripte aus einem Archiv mit `bash deploy/…` starten (kein Ausführungsrecht im Archiv).
- Der Speicherfortschritt wird seit #63 in der Datenbank geführt.

## Release auf dem bestehenden Host

Vorausgesetzt sind rootless Podman mit Quadlet, die OIDC-Konfiguration unter `~/.config/lh2gpx-auth`, die vorhandenen Podman-Secrets, Storage Box, private Socket- und Datenvolumes, web1-hba.conf und eine initialisierte Web1-Datenbank mit allen Migrationen bis zur neuesten nummerierten SQL-Datei dieses Releases (`7988379`: 032). Die Datenbank- und Staging-Basisimages sind in den Quadlets per Digest festgelegt. Sie müssen ebenso wie das Python-Basisimage vor dem Build lokal vorliegen. Kontodaten, Rasterdateien, Schlüssel und Backups gehören nicht ins Repository.

Nach grüner CI den vollständigen SHA von main prüfen. In einem sauberen Archiv dieses Commits als Dienstbenutzer ausführen. Die Befehle setzen ein Wartungsfenster für den kurzen API-Ausfall voraus. Der statische Webserver läuft weiter.

```bash
sha=$(git rev-parse origin/main)
dir=$(mktemp -d)
git archive "$sha" | tar -x -C "$dir"
cd "$dir"
bash deploy/web1-release.sh "$sha" build
bash deploy/web1-smoke.sh "$sha"
bash deploy/web1-release.sh "$sha" activate
bash deploy/web1-smoke.sh "$sha"
systemctl --user start lh2gpx-web-deploy.service
```

Der Publisher prüft den öffentlichen main-Stand und die Web-CI. Vorher fragt `~/.local/libexec/lh2gpx-web/ci-wait.sh` (ExecCondition, Kopie von `deploy/ci-wait.sh`), ob die Tests noch laufen, und überspringt dann die Runde ohne Fehler. Sind die Tests auf main fehlgeschlagen, schlägt der Dienst genau einmal fehl und pausiert dann still, bis ein neuer Testlauf oder ein neuer Commit vorliegt. Der Container-Build erzeugt ein Python-Image für API und beide Worker sowie Images für PostGIS und Staging mit unverändertem Basisdateisystem und Commit-Label. Die Aktivierung prüft Datenbankversion und Aufträge, sichert die Quadlets und die Vorschau, startet die Dienste und prüft Readiness. Sie führt keine Migrationen aus. Der isolierte Test verwendet die Loopback-Ports 18792 und 18793, eine temporäre Datenbank, eine Testsitzung, die versionierten API-Regeln und künstliche GPS-Punkte. Er prüft GPX, Export, Löschung sowie Kopplung und Live-Stream. Eine echte Anmeldung und ein iPhone-Test bleiben separate Abnahmeschritte.

## Caddy und Rückkehr zum vorherigen Stand

`subdomain.caddy` enthält nur die beiden öffentlichen LH2GPX-Blöcke. Beim Einrichten diese Blöcke einmalig auf oberster Ebene einsetzen. Niemals das gesamte gemeinsame Caddyfile ersetzen. Alle Freigaben einschließlich `/geo/` und Datenverkehrsmessung sowie die CSP der Kartendienste sind enthalten. Die historischen Skripte enable-elevation.sh, enable-tracker.sh, enable-live-storage.sh und enable-imports.sh sind für ihre jeweiligen Ausgangsstände mit Prüfsummen archiviert. Nicht erneut über die fertige Konfiguration laufen lassen. apply-csp-openfreemap.sh ist bei vorhandener Freigabe überflüssig.

Vor Änderungen die aktive Konfiguration sichern. Mit dem installierten Caddy und dem Adapter caddyfile validieren. Nach Freigabe den öffentlichen Dienst aktualisieren und HTTPS, CSP, OPTIONS /api/v1/uploads (204) und GET /api/v1/tracks mit X-Web1 gleich 1 ohne Sitzung (401) prüfen. Im Fehlerfall nur die LH2GPX-Blöcke aus der Sicherung zurücksetzen, erneut validieren und den Dienst aktualisieren.

Für die Container im Release-Verzeichnis einmalig `bash deploy/web1-release.sh "$sha" rollback` ausführen. Das stellt die vorherigen Quadlets und Staging-Dateien aus ~/.local/share/lh2gpx-web1-stage/before-SHA wieder her. Frühere Images behalten. Eine neue Aktivierung desselben SHA bei vorhandenem Sicherungsordner wird abgelehnt. Für das öffentliche Frontend den Publisher-Timer pausieren, den Link current atomar auf den geprüften Vorgänger setzen und main mit einem geprüften Revert-PR korrigieren, bevor der Timer wieder startet.

## Point-in-Time-Recovery

Zusätzlich zum nächtlichen verschlüsselten `pg_dump` (`backend/ops/backup.sh`, jetzt 30 Tage aufbewahrt) archiviert Postgres jedes WAL-Segment zstd-komprimiert in das Volume `web1-wal` (`archive_mode=on`, spätestens alle 15 Minuten). `backend/ops/pitr.sh` läuft als Benutzerdienst:

- `ship` alle 5 Minuten: verschlüsselt neue WAL-Dateien mit `recovery.pub` (age) nach `/mnt/storagebox/LH2GPX-Web/pitr/wal` und löscht sie erst danach lokal. Bricht ab, wenn sich über 300 Dateien stauen.
- `base` sonntags 03:10: `pg_basebackup` (tar, zstd, age) nach `pitr/base`, mit `.start`-Marke.
- `prune` sonntags 05:10: behält 5 Basissicherungen und alle WAL-Dateien seit der ältesten.
- `test KEY`: stellt die neueste Basis plus WAL in einem isolierten Wegwerf-Container wieder her (ohne Netz, ohne Zugriff auf die Live-Datenbank) und zählt Nutzer, Punkte und Migrationen. Der private Schlüssel `recovery.agekey` wird nur dafür angegeben.

Einrichtung als Dienstbenutzer: `bash deploy/enable-pitr.sh install` vor `web1-release.sh … activate` (kopiert die erweiterte `web1-hba.conf` mit lokaler Replikation für `postgres`, das Skript und die Units), danach `bash deploy/enable-pitr.sh start`.

Wiederherstellung auf einen Zeitpunkt: wie `pitr.sh test`, zusätzlich `-c recovery_target_time='2026-12-18 17:00:00+01'`; danach den Datenordner des Testcontainers in ein neues `web1-db-data`-Volume übernehmen und erst dann die Dienste starten.

Jede erfolgreiche Sicherung meldet sich in `web1.backups` (`dump`, `base`, `wal`; `wal` höchstens stündlich). Das Admin-Cockpit warnt ab 26 Stunden, 8 Tagen und 3 Stunden. Die Meldung ist nachrangig: Sie lässt eine Sicherung nie scheitern.

## Privatzonen und Importe (Migration 032)

`web1.points.hidden` markiert Punkte in Privatzonen. Trigger setzen es beim Einfügen von Punkten und beim Ändern von Zonen; `web1.visible` filtert nur noch danach. Punkte nie mit abgeschalteten Triggern einspielen, sonst wären sie sichtbar.

Importe speichert `backend/app/saving.py` in Blöcken von 50.000 Punkten, jeder in einer eigenen Transaktion. Während `imports.saving` gesetzt ist, verweigert `web1-release.sh activate` den Wechsel. Nach einem Absturz setzt die API den Import beim letzten Block fort.

## Fehler-Monitoring

`web1.errors` sammelt Browser- (`client`) und API-Fehler (`api`) zusammengefasst je Fingerabdruck aus festgelegten Fehlerkategorien und bekannten Codepositionen. Keine rohen Fehlermeldungen oder konkreten Request-Pfade, keine Konto-/GPS-Daten; Client-IP nur temporär im Prozessspeicher zur Ratenbegrenzung. Übersicht der letzten 7 Tage:

```sh
systemd-run --user --wait --pipe --quiet podman exec --user postgres systemd-lh2gpx-web1-db psql -d web1 -c "SELECT kind,count,last::timestamp(0),release,left(message,80),place FROM web1.errors WHERE last>now()-interval '7 days' ORDER BY last DESC LIMIT 30"
```

## Live-Notifications (Migration 022)
Ein dedizierter LISTEN-Kanal je API-Prozess, begrenzte Abonnements (3 je Konto/32 gesamt), keine GPS-Daten in NOTIFY, nur gehashter Routing-Schlüssel. SSE liefert den aktuellen sichtbaren Standort mit deduplizierten Updates, Auth-/Privatsphärenprüfung bei jedem Abruf und Heartbeat; bei LISTEN-Ausfall 4-Sekunden-Reconciliation. Reconnect mit Backoff. Migration 022 vor Merge anwenden; alte Clients erhalten unverändert JSON-Array/null.

## Ortsnamen (Photon)

`backend/ops/radar.py` (Nutzer-Timer alle 5 Minuten, `deploy/enable-radar.sh`) holt das Europabild von EUMETNET OPERA (kostenlos, ohne Schlüssel, etwa 3 MB je Abruf) und legt es als Kacheln unter `/var/www/lh2gpx/geo/radar` ab, gut 3 Stunden, etwa 50 MB. Kein Teil der Sicherung. Fällt es aus, zeigt die Karte nach 40 Minuten wieder nur das deutsche Radar.

`backend/ops/worldradar.py` (Nutzer-Timer alle 5 Minuten, `deploy/enable-worldradar.sh`) legt unter `/var/www/lh2gpx/geo/world` den Regen der ganzen Welt ab. Alle Quellen sind kostenlos, ohne Schlüssel und auch für bezahlte Angebote frei: Satellitenschätzung der NOAA (Enterprise Rain Rate, 2 km, alle 10 Minuten, etwa 20 Minuten alt), Radar der USA (NOAA MRMS), Niederschlagsart in Deutschland (DWD HymecNG, CC BY 4.0) sowie Art und Vorhersage weltweit (NOAA GFS, 0,25°, stündlich). Neun Stunden Verlauf, zusammen einige hundert MB, kein Teil der Sicherung. Netz: etwa 1 GB am Tag. Anders als `radar.py` braucht es numpy, h5py und eccodes, die in einer eigenen Umgebung unter `~/.config/lh2gpx-web1/worldradar-venv` liegen (feste Prüfsummen in `backend/ops/worldradar.txt`). Fällt es aus, zeigt die Karte nach 75 Minuten wieder nur Europa.

Alte Regenbilder (NASA GPM IMERG über GIBS, CC0, halbstündlich seit Juni 2000) liefert die API unter `GET /api/v1/weather/day?rain=<Minuten seit 1970>&z=&x=&y=`. Sie nutzt absichtlich die schon freigegebene Wetteradresse, Caddy bleibt unverändert. Je Adresse höchstens 240 neue Abrufe in der Minute, Bilder liegen nur im Speicher.

`backend/ops/geonames.sh` (Timer alle 15 Minuten, `deploy/enable-geonames.sh`) fragt für neue Aufenthaltsorte (auf ~100 m gerundet) den lokalen Photon-Container `dawarich-photon` (Deutschland-Extrakt) und speichert den Namen in `web1.geonames` (Migration 023, ohne Nutzerbezug). Die Statistik nimmt für Lieblingsorte ohne Namen oder mit reinem Typ (HOME, UNKNOWN …) den nächsten Namen im Umkreis von ~150 m. Es gehen keine Koordinaten an Dritte.

## Wege an Straßen anpassen

`lh2gpx-web1-roads` (`backend/ops/roads.py` im Valhalla-Abbild, ohne jedes Netzwerk) legt Punkte auf das Straßennetz und antwortet auf einem Unix-Socket, den die API nur lesend einbindet. `app/roads.py` prüft einmal je Minute, welche Jahre neue Punkte haben, und schreibt das Ergebnis nach `web1.roads` (Migration 036). `web1.ways` und `GET /api/v1/tracks/{id}/points?roads=true` nehmen es von dort. `web1.points`, Strecken und Export ändern sich nie. Fehlt der Dienst, bleiben die Wege wie aufgezeichnet.

- Einrichten oder Straßennetz erneuern (Stunden, niedrige Priorität, etwa 40 GB freier Platz nötig): `systemd-run --user -p Nice=15 bash deploy/enable-roads.sh build`. Danach wird alles neu angepasst.
- Nur den Dienst neu einspielen: `bash deploy/enable-roads.sh`
- Länder stehen in `countries` in diesem Skript. Außerhalb davon bleibt der Weg wie aufgezeichnet.
- Einstellung je Konto: `"roads": false` schaltet es aus.

## Sicherungen des Live-Empfängers

Der Live-Empfänger hat ein eigenes Repo (`dev-roeber/lh2gpx-live-receiver`) und eigene Sicherungen. Stand 30.12.2026:

- **Auf dem Server.** `lh2gpx-backup.timer` sichert alle 6 Stunden nach `~/ki-backups/lh2gpx-live-receiver`. Am 29.12. wurden einmalig 387 von 457 Ständen gelöscht (72,9 GB), 70 bleiben. Gelöscht wird bewusst nichts automatisch, der Ordner wächst um knapp 1 GB am Tag.
- **Außerhalb.** `lh2gpx-offsite.timer` kopiert täglich um 01:45 Uhr die neueste Sicherung verschlüsselt nach `/mnt/storagebox/LH2GPX-Receiver/backups` (Skript `~/.config/lh2gpx-offsite/offsite-copy.sh`) und löscht dort nie. Der erste Lauf am 30.12.2026 endete ohne Fehler, die Datei liegt dort. Eine am 29.12. von Hand angestoßene Kopie wurde zurückgeholt und testweise wiederhergestellt (712.535 Punkte).
- **Öffnen.** `age -d -i recovery.agekey DATEI.age > DATEI`, dann `scripts/test-lh2gpx-restore.py DATEI` aus dem Repo des Live-Empfängers. Schlüsselpaar wie bei der Webseite: `~/.config/lh2gpx-web1/recovery.pub` und `recovery.agekey`. Der private Schlüssel gehört zusätzlich außerhalb des Servers aufbewahrt, nie auf die Storage Box und nie ins Repo.
- **Offen.** Skript und Units liegen nur auf dem Server, die Sicherungsdoku im Repo des Live-Empfängers ist veraltet.

## Ortssuche

`GET /api/v1/tracks?place=…` (Anmeldung nötig) sucht Orte und Adressen. Die API hat keinen Weg in das Netz des Photon-Containers. Deshalb läuft `lh2gpx-web1-places` (`python -m app.places`, gleiches Image) in `dawarich.network` und reicht Photon über den Unix-Socket `~/.local/share/lh2gpx-places/photon.sock` an die API weiter. `deploy/enable-places.sh` richtet ihn ein und stellt ihn auf das laufende API-Image um; das ist nur nach Änderungen an `backend/app/places.py` nötig. Ohne den Container antwortet die Suche mit 503, alles andere läuft weiter.

Mit `wide=true` fragt die API `photon.komoot.io` (Deutschland-Extrakt reicht nicht für die Welt): nur der Suchtext, höchstens 40 Anfragen je Minute für den ganzen Server, Antworten einen Tag im Speicher. Bei mehr Nutzung einen eigenen weltweiten Photon betreiben.

## Vorbereitung W2 am 20.12.2026

Migration 024 ersetzt die Triggerfunktion für neue Zonenänderungen. Die Prüfung verwendet denselben geographischen Abstand wie die Sicht der sichtbaren Punkte. Bestehende Geräte-Caches können einen Vollabgleich erfordern. Vor der Aktivierung muss die Migration in der Zieldatenbank bestätigt sein. Das Skript prüft Version 24. Hinweise zur optionalen regionalen 3D-Vorschau stehen in [REGIONAL-3D](../docs/REGIONAL-3D.md).

## Zwischenspeicher für Gelände und Luftbilder

`backend/app/ground.py`, Ordner `~/.local/share/lh2gpx-ground` (höchstens 5 GB Höhen und 20 GB Luftbilder). Abruf über
`/api/v1/map/tiles/{z}/{x}/{y}?ground=dem|photo|photo256`, ohne Konto. Fehlt der Ordner oder antwortet die Quelle nicht,
holt der Browser die Kachel selbst dort. Höhen werden wöchentlich mit der Quelle verglichen, Luftbilder beim Ansehen nach
einem Tag. Oldenburg, Ammerland und Wesermarsch (Zoom 12 bis 17) lädt die API vorab, Bild für Bild, und erneuert sie
monatlich. Der Ordner darf jederzeit geleert werden und gehört nicht in die Sicherung.
