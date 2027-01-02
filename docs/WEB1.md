# Web 1.0 · Stand 17.12.2026

**Aktualisierung 02.01.2027:** Aktueller Produktivstand: Website 2.55.0 (`140c7ce`), Backend 2.54.0 (`2570046`), Schema 39, siehe [Betriebsnachweis](../deploy/WEB1.md) und [Teilumsetzung O01–O04](O01-O04.md). Die nachfolgenden historischen Abschnitte bleiben erhalten.

**Einordnung am 20.12.2026.** Die folgenden Abschnitte dokumentieren den damaligen Plan oder Verlauf. Für den aktuellen Betrieb gelten der [Betriebsnachweis](../deploy/WEB1.md), die [offenen Arbeiten](../ROADMAP.md) und die [Sync-API](SYNC-API.md). Der Tracker nutzt bereits Gerätekopplung, Live-Versand und Abgleich. Eine vollständige Geräteabnahme steht aus.

Aktueller Betrieb und Freigaben siehe [Release-Anleitung](../deploy/WEB1.md). Der folgende Projektverlauf beschreibt die jeweiligen Zwischenstände. Die Oberfläche aus Paket 11 wurde durch „Meine Daten“ ersetzt.

## Historischer Ausgangspunkt
Basis main 891cc5c, offener Plan #13 9b6ee09. Tracker #53 71f47d6 gegen d5b80cc, optional, keine App-Änderung. GitHub-Suche meldete trotz offener PRs keine Treffer. Web ohne AGENTS.md. Live-HTML bytegleich dist/index.html. Keine vollständige Geräteabnahme.

## Funktionsmatrix

|Status|Bestand und Übernahme|
|---|---|
|Vorhanden und funktionsfähig|Core/Engine, GPX, Timeline/Records, Deduplizierung, Lücken und Privatzonen laut Node-Tests. Als Referenzfälle bewahren.|
|Vorhanden, aber unvollständig|deploy/auth mit scrypt, Signaturen, Throttle, Provider-Anbindung. Keine Autorisierung für neue Kontodaten. Gast-TTL lokal 1 h ist keine serverseitige Löschgarantie.|
|Zu migrieren|web.js IndexedDB lh2gpx-web-v1 v3 mit routes, prefs, photos, pending, bridge, journal, gps, stats, geometry, gallery, queued. storage/import-worker ZIP, JSON, GPX und Journal, gps, insights, extras inklusive Medien und Exporte. Nur explizit gewählte Daten übertragen.|
|Zu überprüfen|MapLibre/CSP, geo, atlas, scene3d, terrain und GPU-Fallback, tour, Open-Meteo in weather3d, Live-Polling, Service Worker. Design, UI und Renderer erhalten. Private API vom Offline-Cache ausschließen.|
|Neu zu entwickeln|P1 Betriebs-API implementiert und lokal getestet. P2–12 geplant.|
|Veraltet|Annahme, dass lokale Gastlöschung und Login-Freischaltung für serverseitige Daten genügen. Keine Beta-Funktion entfernt.|

Reihenfolge gemäß Roadmap. P2 eigene PostGIS-Instanz mit RLS, GiST und transaktionalen Migrationen vor P3 Konten, Sitzungen, Quoten und Gastbereinigung. P4 tus, Streaming, XML-/ZIP-Limits und PostgreSQL-Jobs mit Leases vor P5 GPS-Regeln. Danach P6 Tiles, P7 DEM/Wetter, P8 Aggregate, P9 Exporte, P10 widerrufbare Geräte mit einmaliger Kopplung, P11 UI und P12 Opt-in-Migration, Last, Restore und Abnahme. Keine Fremdprojektanbindung. Preise und Limits offen.

## Entwicklung, API und Betrieb

In backend mit Python 3.12 ausführen

    python -m venv .venv
    . .venv/bin/activate
    pip install -r test.txt
    python -m pytest -q
    docker build -t web1 .
    sh smoke.sh
    docker run --rm -p 127.0.0.1:18761:8000 web1

LH2GPX_ENV erlaubt development (Standard, GET /api/v1/openapi.json), staging und production. GET /api/v1/health liefert 200 ok, /api/v1/ready 200 ready innerhalb der Lebensdauer, sonst 503. Noch keine Datenbank oder GPS-Endpunkte. JSON-Fehler mit error, X-Request-ID, no-store. Logs nur Ereignis, Umgebung, Zufalls-ID, Status und Dauer. Vor öffentlicher Anbindung Caddy-Logs, TLS, Auth und Rate-Limits prüfen.

Rootless Podman 5.7 auf Ubuntu 26.04, i7-6700 4C/8T, 62,57 GiB, etwa 163 GiB frei, 16 Container, Netdata aktiv. Vorschlag 10 GiB Gesamtbudget. P1 Quadlet 512 MiB und ein CPU-Kern. Weitere Worker erst mit Speicherwächter, Konto-Priorität, Backpressure und Crash-Tests. Bestehender Backup-Timer aktiv, Verschlüsselung, Abdeckung und Restore für neue DB offen.

Freigegebenen SHA separat mit podman build --format docker -t localhost/lh2gpx-web1-api:SHA backend bauen, isoliert prüfen, VERSION in Quadlet durch SHA ersetzen, unter ~/.config/containers/systemd installieren, systemctl --user daemon-reload und start lh2gpx-web1-api.service. Beide Checks prüfen. Rollback durch Stoppen und Entfernen des neuen Quadlets oder vorigen SHA wieder einsetzen und neu laden. Bestehendes publish.sh veröffentlicht nur dist aus main. Kein Caddy-Wechsel.

Cloud lokal 6 pytest bestanden (TestClient httpx Deprecation), Docker-Smoke bestanden, Syntax und 30 Node-Tests grün, 28 Benchmark-Tests mit POINTS=2000000 in 25,65 s. Keine Aussage über Serverkapazität. GitHub CI und Browser-Abnahme separat prüfen.

## Nachtrag P1 und P2

P1 edfb124 PR #14 intern produktiv, Backend-CI 49967920058 bestanden. OCI ignorierte HEALTHCHECK, daher Docker-Format. Alle 40 Live-Dateien bytegleich. P2 entwickelt auf feat/web1-postgis.

In backend/db mit sh check.sh isoliert testen. PostgreSQL 17/PostGIS 3.5. Nur leere eigene Instanz einsetzen. Eigenes Podman-Secret web1-db-admin zufällig erzeugen, Volume web1-db-data und Quadlet ohne Netzwerk. Unix-Socket nur innerhalb des Containers. Einmalig 001.sql mit psql -X -v ON_ERROR_STOP=1 als Administrator in web1 ausführen. Fehler rollen die Transaktion zurück. Bei Rücknahme Dienst stoppen, Volume erhalten. Kein automatischer Downgrade. Kein Nutzdatenbetrieb vor verifiziertem verschlüsseltem Restore.

users → tracks → segments → points über zusammengesetzte Schlüssel mit Löschkaskade. WGS84 Länge/Breite, Zeit mit Zone, optionale Höhe in Metern, GiST und Nutzer/Zeit-Index. Keine doppelten Koordinatenspalten. web1_runtime ohne Login, keine Kontenerstellung. Nur vertrauenswürdiger Server darf nach Autorisierung set_config('web1.user_id', gebundene_uuid, true) innerhalb einer Transaktion setzen. RLS schützt nicht vor beliebigem SQL mit frei wählbarem Kontext. Keine API-Verbindung bis P3. Fachmodelle für Konten, Jobs, Statistiken und Geräte folgen in den jeweiligen Paketen. Keine Freigabe für Bestandsdaten.

## P3 · Konten und Gäste

P2 3a8540a PR #15 intern produktiv. P3 ergänzt Migration 002. Nur der neue Dienst darf über ein isoliertes Socket-Volume mit SCRAM zugreifen. Administrativer Zugang im DB-Container als postgres über peer. Passwort und dauerhaften Identitäts-HMAC-Schlüssel als separate Podman-Secrets bereitstellen und verschlüsselt sichern. Bei Rollback vorherige Quadlets wieder einsetzen, additive Tabellen erhalten. sh integration.sh in backend mit aktivierter Testumgebung prüft ausschließlich eine temporäre Instanz mit simuliertem Login.

Unter /api/v1 benötigen Änderungen Origin der Website und X-Web1 mit Wert 1. POST auth/challenge, dann erneut anmelden und POST auth/link mit explizitem confirm=true. Bestehende signierte Sitzung über /auth/me prüfen, maximal fünf Minuten, einmalige Verwendung. GET auth/me, POST auth/logout. Eigenes Secure-HttpOnly-Cookie für 12 h. Keine Übernahme von Browserdaten. Nur Free mit 1 GiB und 3 Geräteslots. POST devices/pair erzeugt kurzlebige Challenge, DELETE devices/{slot} widerruft. Einlösung und Tracker folgen P10.

POST und DELETE guest/session. 5 MiB Eingang, 25 MiB entpackt, 25.000 Punkte, 120 s, ein paralleler Auftrag, zwei pro Stunde, absolute TTL 30 min. Single-Worker-RAM, Neustart verwirft auch die Ratenhistorie. Proxys teilen einen Bucket. Vor öffentlicher Freigabe vertrauenswürdige Quellzuordnung, persistente Missbrauchsgrenzen und echte Login-Abnahme prüfen. Streaming-Zähler, Abbruch, Datenlöschung für Importinhalte und Speicherreservierung pro Import folgen P4. Keine öffentlichen Routen freigeschaltet.

P3 intern produktiv ab 2e82168 (PR #16). 14 Tests inklusive DB, Podman-Socket-Staging und Backend-CI 49969234381 bestanden. HBA-Datei als 0444 in geschütztem Konfigurationsordner installieren. Direkter Zugriff aus Pasta auf die eigene öffentliche Hostadresse schlug fehl. Alias per --map-guest-addr und AddHost für den bestehenden HTTPS-Namen, TLS-Verifikation bleibt aktiv. Anonyme Probe erwartet 401.

## P4 · Upload und Import

Migration 003 und 004 und separates Import-Quadlet, gleicher Image-SHA wie API. 2 GiB MemoryMax, 1 CPU, temporäre Datei nur im tmpfs. Keine neuen Netzwerkports. Rollback durch Stoppen des Workers und vorherige API-Unit. Staging und CI mit sh integration.sh. 16 Tests lokal, inklusive simulierter abgelaufener Lease.

Unter /api/v1 mit Websitzung, Origin, X-Web1 und Tus-Resumable 1.0.0. POST uploads mit Upload-Length reserviert gegen 1 GiB. HEAD auf Location zum Fortsetzen. PATCH mit Upload-Offset, application/offset+octet-stream und 64 KiB bis 4 MiB je Block, letzter Block auch kleiner. DELETE bricht ab. GET imports/{id}/status liefert Bytes, Status und Vorschauanzahl. POST imports/{id}/commit übernimmt einmalig. Vorläufige Abrechnung maximaler Wert aus Uploadgröße und 256 Byte je Punkt, keine physische Belegungsmessung. POST guest/preview mit Gastcookie liefert nur Anzahl, keine persistente Speicherung.

Ein Worker beansprucht per SKIP LOCKED, maximal drei Verarbeitungsversuche bei Prozessabbruch. Block-Offsets sind persistent, der Parser startet nach einem Absturz neu. JSON mit Zeit und Koordinaten, Records, zeitgestempelte Timeline-Pfade, GPX und einfache ZIPs. Keine vollständige Takeout-Parität, keine globale Deduplizierung zwischen Importen. Vor öffentlicher Freigabe Datenträgergrenzen, Abbruch während Upload, TUS-Kompatibilität, verschlüsselte Backups und Last prüfen. Gastvorschau teilt aktuell das API-Speicherlimit. Keine echte Kundendatenfreigabe.

Migration 004 erweitert die Vorschau um Segment und Höhe. Gast- und Konto-Parser erkennen Timeline-Zeitversatz. Temporäre Konto-Uploads verfallen gemäß Sebastian nach sieben Tagen ohne Uploadfortschritt oder neue Vorschau. Worker prüft minütlich in Batches. Quota wird transaktional zurückgebucht, bestätigte Importe bleiben erhalten.

## P5 · GPS-Auswertung und Privatzonen

Migration 005. POST /api/v1/tracks/{id}/analysis mit zone (IANA) und optional area (lat, lon, radius in Metern). POST /api/v1/privacy legt Kreise an, DELETE /api/v1/privacy/{id} entfernt sie. PostGIS-Geodäsie, Lücken über 300 s, Sprünge über 1200 km/h, Tageswechsel zeitanteilig. Aufenthalte und Geschwindigkeitsklassen sind Heuristiken, keine erkannte Verkehrsmittelart. Synchron bis 50.000 Punkte. 18 lokale Tests bestanden, darunter eine kreuzende Privatfläche ohne innenliegende Endpunkte. P4 ab c0fe7a3 mit Migration 004 intern aktiv, Backend-CI 49970418480 grün.

## P6 · PostGIS Vector Tiles und Heatmap

Migration 006. GET /api/v1/map/tiles/{z}/{x}/{y} mit optional start und end (ISO mit Zone). MVT-Layer heat mit weight, 128 Rasterzellen pro Achse, Zoom 0–22. RLS und Privatzonen, nutzergebundener Cache mit Versionswechsel bei Punkt- und Zonenänderungen. Keine externen Kartenaufrufe. 18 lokale Tests. db/bench.sql nur in Wegwerfinstanz mit 001–006 ausführen. Noch keine Browserintegration oder garantierte Kapazität.

## P7 · Gelände, Höhenprofil und Wetter

GET /api/v1/tracks/{id}/profile. POST /api/v1/weather mit lat, lon und consent=true je Aufruf, Open-Meteo aktuell auf 0,1° gerundet. POST /api/v1/terrain mit z,x,y und separatem consent=true übermittelt Kacheln an AWS Terrarium. 32×32 Messwerte und 100-m-Konturen. Cache je Nutzer 15 min. 19 lokale Tests mit simulierten Anbietern. Keine echte Ortsübertragung getestet. P6 ab ab4019d intern aktiv. Benchmark mit 2 Mio. synthetischen Punkten, 2 CPU und 4 GiB, Insert 88,51 s, SQL-Weltkachel 10,24 s und Zoom 14 2,65 s. Vor öffentlichem Start Voraggregation erforderlich.

## P8 · Statistiken und Jahresrückblick

Migration 007. GET /api/v1/stats/{Jahr} liefert Tages-, Monats- und Jahreswerte UTC mit Vorjahr, Differenz, aktiven Tagen, längstem Tag und häufigsten 1°-Rasterzellen. Tageswerte werden bei Abfrage für die aktuelle Datenversion materialisiert. Keine Ortsnamen oder automatische Interpretation. 19 Tests inklusive Invalidierung nach Privatzonenänderung grün. P7 intern ab 9bd3c3f, CI 49971389041.

## P9 · Exporte und Höhen

Migration 008 ergänzt Schätzwerte separat, 009 Galerie und Exportaufträge. Die Storage Box enthält ausschließlich vorab geladene öffentliche Modelle. tools/inventory.py liest das AWS-Objektverzeichnis, tools/raster.py verwendet das feste Europafenster mit Inseln und Randgebieten. Weltweit 26.450 öffentliche GLO-30-COGs mit 589.148.446.615 Bytes und 25 ergänzende GLO-90-Dateien mit 105.482.597 Bytes. Europa 2.300 Dateien mit 58.079.238.149 Bytes. Quelle https://registry.opendata.aws/copernicus-dem/ · Abruf 17.12.2026. Copernicus WorldDEM-30 © DLR e.V. 2010–2014 und Airbus Defence and Space GmbH 2014–2018, bereitgestellt unter COPERNICUS durch EU und ESA. Lizenz- und Verteilungshinweise vor öffentlicher Ausgabe prüfen.

API und Import-Worker benötigen das feste CIFS-Unterverzeichnis read-only und UserNS keep-id. Keine automatischen Netzabfragen bei Lücken. Bilineare Schätzung pro Punkt, Rasterrand ohne vier Nachbarn kann fehlen. API /api/v1/elevation akzeptiert per POST maximal 2048 Paare [lat,lon] in zwei Zellen mit X-Elevation-Consent und X-Web1 jeweils 1 und Origin der Website. Keine Speicherung durch diesen Endpunkt. Öffentliche Caddy-Route noch nicht aktiv. Profil enthält Höhenherkunft. Bisherige lokale Daten werden nicht gesendet.

POST /api/v1/photos als JPEG/PNG bis 8 MiB und 12 MP. EXIF-Ausrichtung anwenden und verkleinerte JPEG-Kopie ohne EXIF speichern. GET photos, GET oder DELETE photos/{id}. POST exports/{track}/{fmt} für gpx, csv, kml, geojson, pdf, png, mp4. GET exports/{job} bis eine Stunde. Maximal fünf Jobs je Konto und 50.000 Punkte je Export, optional estimated=true. PNG/PDF und Video zeigen eine schematische Route ohne Basiskarte. Migrationsreihenfolge und vorherigen Image-Tag bei Rollback beachten. Keine externe Bezahlung, keine vollständige Fotoverwaltung oder öffentliche Datenfreigabe.

## P10 · Tracker-Server

**Nachtrag 2.56.0:** Migration 040. Codes gelten 5 Minuten, Prüfzahl, Ablehnen, Warten auf Änderungen. Aktueller Vertrag: [SYNC-API.md](SYNC-API.md).

Migration 010. POST /api/v1/devices/pairings erzeugt Code mit 96 Bit Entropie, PNG-QR und HTTPS-Fragment. Ablauf nach 120 s. POST devices/claim mit code und name liefert das einmal angezeigte Token an das Gerät. GET devices zeigt den Namen zur Prüfung. Kontositzung bestätigt per POST devices/pairings/{id}/confirm. Erst POST devices/{slot}/tracking?enabled=true aktiviert Empfang, DELETE devices/{slot} widerruft. Keine Übertragung ohne consent=true bei POST live/ingest mit Bearer, Batch-UUID und bis 256 Punkten (lat, lon, time und optionale altitude). Wiederholungen mit identischer Batch-ID sind idempotent. Origin und X-Web1 erforderlich. GET live/stream für die Kontositzung als SSE.

22 Integrationstests einschließlich QR/Claim, Wiederholung, Aktivierung und Widerruf lokal. Noch keine native Integration, Universal-Link-Verifikation, Offline-Pufferung oder Apple-Konfigurationsänderung. Link enthält nur das kurzlebige Geheimnis im Fragment. Kein Einsatz mit echten Geräten vor Abnahme. Pro Batch derzeit ein Track, keine Verbindung zwischen Batchgrenzen.

## P11 · Weboberfläche

Mehr → Webkonto und Serverimport öffnet die getrennte Serveransicht. Erneut anmelden und innerhalb von fünf Minuten explizit verknüpfen. Gastvorschau, Auswahl einer Upload-Datei, Fortschritt, Wiederaufnahme im offenen Dialog, Abbruch, Übernahme, Gerätekopplung, Widerruf, Webstrecken und Speicherauslastung. GET /api/v1/tracks liefert bis zu 100 Einträge. GET /api/v1/tracks/{id} trennt die Kartenansicht an Lücken und Privatflächen. Neuladen stellt die lokale Ansicht wieder her. Keine öffentliche Freischaltung ohne Caddy-Anbindung. Kein automatischer lokaler Upload. Die Beta-Auswertungen laufen weiterhin teilweise lokal, keine durchgängige API-Migration oder vollständige Geräteabnahme. Auf dem Web-Branch zusätzlich #22 enthalten.

## P12 · Betriebsprüfung am 17.12.2026

Interner API-Stand 673998d, PR #25, Backend-CI 50002218158 bestanden. Statische Beta und neue Oberfläche separat. Caddy-Staging ausschließlich auf 127.0.0.1:18762 ohne Admin-API und externe Kartendienste. Nur GET-Betriebsprüfungen vorgesehen, keine Freigabe für Konten oder Uploads. Stoppen mit systemctl --user stop lh2gpx-web1-stage. Für die öffentliche Website fehlen eine autorisierte Caddy-Änderung, gestufte Rate-Limits, Body-Grenzen, abgeschaltete sensible Zugriffslogs, echte Anmeldung und mobile Abnahme. Keine automatische Veröffentlichung aus diesem Branch.

backend/ops/backup.sh unter dem Dienstkonto mit age-Public-Key ~/.config/lh2gpx-web1/recovery.pub. Nur verschlüsselte Dumps auf der Storage Box, ohne Sitzungen, Kopplungscodes, Einmalnachweise und temporäre Exporte. restore-test.sh DUMP PRIVATE_KEY erzeugt einen separaten netzlosen Einwegcontainer. Live-Test 07:38 UTC mit leerem Datenbestand, Migrationen 1–10 im Restore, RLS ohne Benutzerkontext geprüft. Keine Aussage über Wiederherstellung echter Nutzerdaten. Vor Freigabe privaten Schlüssel und Identitäts-HMAC separat außerhalb des Hosts sichern, Retention einschließlich temporärer Uploads klären, Rechte und Rollen wiederherstellen und Restore mit befüllter Test-DB abnehmen. Kein automatisches Löschen von Sicherungen.

python3 backend/ops/probe.py gegen lokalen Loopback. 100 Readiness-Aufrufe, vier parallel, Median 47,58 ms und p95 58,17 ms. Kein Nachweis der Nutzerkapazität. Offene Abnahme umfasst iOS, verschlüsselten Disaster-Recovery-Test außerhalb des Hosts, Datenlöschung und Auskunft, echte Millionentracks, Uploadkontingente, Privatzonen, optionale Wetterübertragung und Deaktivierung aller privaten Logs. Gemeinsamen Host überwachen, vor Freigabe Alarmgrenzen festlegen.

Europa-Installation abgeschlossen. 2.275 GLO-30 und 25 GLO-90, 58.079.238.149 Bytes. Alle 2.300 ETags beim Download und Dateigrößen auf Storage Box geprüft. Keine vollständige Ozeanabdeckung.

## Weltweite Höhenraster

Die installierten Europakacheln und ihre Prüfliste sind Voraussetzung für diesen Erweiterungslauf. Arbeitsordner des Dienstkontos ist ~/.local/share/lh2gpx-web1-dem. Dort müssen inventory.py, raster.py, worldwide.py, die geprüften Kataloge glo30.json und glo90.json sowie installed.jsonl liegen. Bei laufendem Download keine Kataloge austauschen. Das Ziel ist /mnt/storagebox/LH2GPX-Web/elevation-v1. Aus dem Arbeitsordner starten oder nach Unterbrechung fortsetzen mit

    systemd-run --user --unit=web1-raster-world --working-directory="$PWD" -p MemoryMax=768M -p CPUQuota=150% -p Nice=10 bash -c 'python3 -S worldwide.py >> world.log 2>&1'

Der Prozess ist transient und läuft unabhängig von der Shell. Kein automatischer Neustart nach einem Host-Reboot. Kontrolle über systemctl --user status web1-raster-world, world.log und installed.jsonl. Der Download vergleicht Länge und ETag, protokolliert SHA-256 und veröffentlicht einzelne fertige Kacheln durch Umbenennen. Bei Bestandskonflikten anhalten und den betroffenen Eintrag mit dem Katalog vergleichen. Die Abschlussprüfung vergleicht physische Größen und Manifest-Einträge. Sie ist kein erneutes Hashen aller Dateien. Für eine reine Bestandsprüfung ohne Download

    python3 -S -c 'import worldwide as w; assert not w.verify(w.inventory())'

Keine Änderungen an Datenbank, API-Image oder Website erforderlich. Die Container sehen vorhandene und neu eingehängte Dateien über die bereits eingerichtete schreibgeschützte Verzeichnisfreigabe. Abbruch mit systemctl --user stop web1-raster-world erhält alle veröffentlichten Dateien.

## Webkonto-Importe ab Migration 012
Für den Betrieb zuerst 012 auf Web1 anwenden, API und Importdienst auf denselben Stand setzen und Readiness prüfen. Erst danach die Caddy-Freigabe aktivieren. Zugriff ohne Sitzung muss für geschützte Anfragen 401 ergeben. OPTIONS liefert 204. Keine Zugriffsprotokolle mit Standortdaten, Cookies oder Nutzlasten einschalten. Rückbau durch Wiederherstellen der Caddy-Sicherung und beider vorherigen Images. Migration 012 ist additiv.

Ein API-Prozess begrenzt je Konto und 60 Sekunden Start und Speichern zusammen auf 12, Download auf 3, weitere Import- und Streckenanfragen auf 300. Die Zähler starten beim Neustart neu. Vor horizontaler Skalierung gemeinsam genutzte Zähler einführen. Caddy begrenzt PATCH auf 4 MiB und kleine Anfragen auf 4 KiB.

GET /api/v1/imports liefert bis zu 100 eigene Vorgänge, weitere per after=UUID. DELETE /api/v1/uploads/{id} verwirft temporäre Uploads. DELETE /api/v1/imports/{id} löscht gespeicherte Importe mit X-Confirm-Delete gleich ID. DELETE /api/v1/account mit X-Confirm-Delete gleich account löscht das Webkonto samt Sitzungen. Änderungen erfordern Origin und X-Web1. GET /api/v1/account/export liefert JSON einschließlich privater Punkte, ohne Schlüssel. Alte Sicherungen getrennt behandeln.

Test mit sh integration.sh in backend nutzt ausschließlich eine Einwegdatenbank und tests/fixtures/walk.gpx. Prüft Vorschau, Speicherung, Abruf, Export, Kontotrennung, Freigabe des Speicherplatzes und Kontolöschung.

## Migration 013: Aufenthalte, Aktivitäten, Fehlergründe, Jahres-API
Additiv: neue Spalten `imports.error|events|skipped|source`, Tabellen `preview_events`/`events`, View `visible_events`, Index `point_time`, angepasste `settle_import`/`remove_import`. Reihenfolge: Importwarteschlange leer, 013 als postgres einspielen, dann Release (`web1-release.sh` erwartet Version 13). Neue Endpunkte: `GET /api/v1/records`, `GET /api/v1/records/{jahr}`, `GET /api/v1/tracks/{id}/points`. Die Website liest danach nur noch Webkonto-Daten. Importe gehen direkt ins Webkonto; Browser-Daten werden nicht mehr gelesen oder übertragen.

## Migration 015: Dateinamen der Importe
Additiv (`imports.name`). WICHTIG: Die bisherige API (vor diesem Release) bricht bei `/records` mit 015, weil `name` mehrdeutig wird. Deshalb 015 erst unmittelbar vor `web1-release.sh activate` einspielen (erwartet Version 15).

## Migration 016: Fortschritt der Prüfung

Additiv: `imports.phase` und `imports.progress` (0–1). Der Worker schreibt sie über eine eigene Verbindung höchstens einmal pro Sekunde. Den Fortschritt beim Speichern hält die API im Speicher (ein Prozess). Vor `web1-release.sh <sha> activate` einspielen; die alte API läuft damit weiter.
