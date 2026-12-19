# LH2GPX Web

[Website](https://lh2gpx.devroeber.de/) · [Datenschutz](https://lh2gpx.devroeber.de/datenschutz.html) · [Betrieb und Rollback](deploy/WEB1.md) · [Roadmap](ROADMAP.md) · [Server-Architektur](docs/SERVER-ARCHITECTURE-ROADMAP.md)

LH2GPX zeigt deine Wege auf einer Karte. Seit 18.12.2026 kommen alle Daten der App aus deinem Webkonto auf dem Server: Karte, Zeitachse, Tage und Statistik lesen nur noch Serverdaten. Ohne Anmeldung zeigt die App nur Demodaten. Die frühere lokale Sammlung im Browser (IndexedDB) wird nicht mehr als Datenquelle genutzt.

## Wo die Daten liegen

- **Webkonto** — Importe (Google Takeout JSON/ZIP, GPX) gehen direkt auf den Server. Der Upload ist fortsetzbar (tus) und zeigt für Hochladen, Prüfen und Speichern einen Live-Fortschritt mit Prozent, Rate und Restzeit. Nach der Prüfung wird automatisch gespeichert, eine hängende Vorschau lässt sich in der Importliste speichern. Doppelte Strecken werden kontoweit beim Speichern erkannt. Das kostenlose Konto umfasst 1 GiB und drei Geräte. Unter Meine Daten → Speicher steht die Belegung nach Quelle.
- **Tracker und GPS** — Die iOS-Tracker-App wird per QR- oder Einmalcode gekoppelt und im Browser bestätigt. Ihre Punkte landen im Webkonto, Pakete mit weniger als 10 Minuten Abstand werden zu einer zusammenhängenden Strecke verbunden. Die Live-Karte zeigt die letzte Position per Server-Sent Events. Auch die GPS-Aufnahme im Browser speichert ins Webkonto.
- **Statistik** — Tageswerte rechnet der Server exakt; Abschnitte enden in der eingestellten Zeitzone um Mitternacht. Vereinfachte Linien für die Karte erzeugt der Server, Strecken über Privatzonen werden getrennt, das neueste Jahr lädt zuerst.
- **Formate und Export** — Import von GPX, Google Takeout/Timeline, KML/KMZ, GeoJSON, FIT, TCX, gz sowie Strava- und Apple-Health-Exporten; große Importe setzen nach Abbruch am letzten Checkpoint fort (bis 10 Mio. Punkte). Export als GPX, KML oder GeoJSON pro Zeitraum.
- **Fotos und Orte** — Tagesfotos liegen im Webkonto (verkleinert, ohne Metadaten) und hängen per EXIF-Zeit an Strecken. Die Statistik zeigt Lieblingsorte und erkannte Verkehrsmittel; „Alle Daten“ fasst alle Jahre zusammen.
- **iOS-App-Sync** — Gekoppelte Geräte können nach Freigabe pro Gerät über `/api/v1/sync/*` abgleichen (Vertrag: [docs/SYNC-API.md](docs/SYNC-API.md)). Der Server ist die Quelle der Wahrheit.
- **Wetter** — kommt über den eigenen Server (`/api/v1/weather/day`, auf ~1 km gerundet, gecacht); Open-Meteo sieht nur den Server.
- **Teilen und Demo** — `demo.html` zeigt eine fiktive Woche in Oldenburg als Tour. Teil-Links (`share.html`, Token im #-Teil der Adresse) zeigen einzelne Strecken ohne Konto, werden per „Teilen“ in Karte und Tage erstellt und unter `freigaben.html` verwaltet und widerrufen.
- **Datenschutz** — Unter Meine Daten lassen sich alle Kontodaten einschließlich genauer Standorte als JSON herunterladen, einzelne Importe entfernen oder das Webkonto löschen. Kartenanbieter (OpenFreeMap u. a.) sehen IP-Adresse und angeforderte Kartenbereiche.

## Architektur und Betrieb

Caddy liefert `dist/` aus und leitet die Anmeldung an den separaten Anmeldedienst sowie ausgewählte Aufrufe unter `/api/v1/` an FastAPI weiter. PostgreSQL mit PostGIS speichert die Kontodaten und Aufträge. Die Datenbank ist nur über einen privaten Unix-Socket erreichbar. API, Import- und Exportdienst verwenden dasselbe Python-Image. Die API enthält auch die Tile-Funktionen. Es gibt keinen eigenen Tile-Container und keine öffentliche Freigabe sämtlicher Backend-Funktionen.

Der Deploy-Timer veröffentlicht den statischen Teil aus `main` nach bestandener Web-CI. Die fünf Web1-Container werden getrennt aus einem geprüften Commit gebaut und mit Quadlet gestartet. Caddy-Änderungen brauchen einen eigenen, geprüften Schritt. Die vollständige Umstellung der lokalen Verarbeitung auf den Server, öffentliche Server-Tiles und die Abnahme großer Datenbestände sind offen.

## Mehr → Meine Daten

Übersicht, Filter, Importverlauf, Speicher nach Quelle, Export (GPX/CSV, Gesamtbestand oder Kartenzeitraum), Kopplung von Trackern und der Löschbereich arbeiten auf den Webkonto-Daten. Geräte koppeln: erneut anmelden, Konto ausdrücklich verknüpfen, im Tracker ab TestFlight 2.0 (354) den Code scannen oder eingeben, dann nur das eigene Gerät bestätigen. „Gerät entfernen“ widerruft den Schlüssel. Das Verbinden startet keine Aufnahme.

[Plan für fehlende Standort-Höhen](docs/ELEVATION.md)

## Lokal starten

Mit Python 3 im Projektordner `python3 -m http.server 8080 --bind 127.0.0.1 --directory dist` starten und http://localhost:8080/ öffnen. Auf anderen Geräten HTTPS verwenden. Der Browser muss IndexedDB, Web Crypto und Worker unterstützen. Für ZIP sind DecompressionStream und deflate-raw erforderlich. Für die automatisierten Kerntests mit Node 22 oder neuer `node --test check.cjs` ausführen.

## Funktionen

Hinweis: Punkt 1 und Teile von 4 und 7 beschreiben noch die frühere lokale Verarbeitung im Browser. Import, Fotos, Statistik und Export laufen inzwischen über das Webkonto (siehe oben); nur die verschlüsselte Sicherung ist noch lokal.

1. **Import und Wiederaufnahme.** JSON- und ZIP-Dateien werden im Worker gelesen, GPX per DOMParser im Tab. Der Browser speichert Originaldateien vor der Prüfung in IndexedDB als 4-MiB-Binärblöcke; damit entfällt das direkte Speichern von File-Objekten (WebKit-Blockade). JSON/ZIP liest der Worker diese Blöcke bedarfsgerecht; GPX bis 32 MiB wird weiterhin vollständig im Tab gelesen. Wird das Sichern vor Abschluss abgebrochen, muss die unvollständige Vorschau verworfen und die Datei erneut gewählt werden. Bereits vollständig gesicherte Dateien können wie bisher fortgesetzt werden. Ein Prüfpunkt umfasst Vorschau, Geometrie und Datensatzzähler in einer Transaktion. Bei Abbruch unter „Importieren“ fortsetzen. Die angefangene Datei wird erneut gelesen und bestätigte Datensätze werden übersprungen. Erst Zusammenführen oder Ersetzen übernimmt die Daten. Dabei werden Datensätze mit sichtbarem Fortschritt in einer atomaren IndexedDB-Transaktion gebündelt übernommen; bei einem Transaktionsfehler bleiben Sammlung und Vorschau erhalten. Verwerfen entfernt Quelldateien und Vorschau. Die Sammlung wird durch Ersetzen einschließlich Fotos gelöscht. Exakte gleiche Datensätze erkennt SHA-256 anhand von Typ, Zeit und Punkten sowie ggf. Besuchsname oder Aktivitätsdistanz. Ähnliche Treffer bleiben erhalten.
2. **Karte.** MapLibre GL JS zeigt standardmäßig 30 erfasste Tage oder einen gewählten Tag. Kartenfilter für Zeitraum, Typ und Quelle sowie Trackfarben sind verfügbar. Zeitraum-Auswahl (7/30/90 Tage, 1 Jahr, Alle, eigener Zeitraum) gilt für Karte und Liste und bleibt gespeichert. Standardkarte ist „Modern“ (OpenFreeMap-Vektorkarte, nach Sonnenuntergang automatisch dunkel); im Kartenstil-Sheet (Tabs Karte, Wege, Heatmap, 3D, Wetter, jede Option mit kurzer Erklärung) auch OpenStreetMap, Sentinel-2 2016, Hybrid oder OpenTopoMap. Optionale Höhenlinien aus Terrarium-Rasterdaten ab Zoom 7 (offline gesperrt). Eigene Tracks aus dem Player im 3D-Streckenlabor öffnen; die Strecke bleibt dort bis „Vergessen“ erhalten. Die Beispieltouren im Labor sind fiktiv. Die Heatmap schätzt Punktzahl, Dauer oder Wege pro Zelle aus einer geräteabhängigen Stichprobe. Die Wiedergabe in der Hauptkarte folgt aufsteigenden Zeitstempeln und markiert Lücken. Ohne durchgängige Zeitstempel wird die Punktfolge simuliert. Die separate 3D-Tour folgt der Strecke.
3. **Auswertungen.** Tageswerte werden nach Eintrags-IDs zwischengespeichert und für veränderte Tage neu berechnet. Wrapped enthält sechs teilbare Karten und kann PNG-Bilder sowie auf unterstützten Browsern Canvas-Videos exportieren. Tagesansichten unterstützen UTC oder die Gerätezeitzone. Mehrtägige Tracks werden für die Ansicht an Tagesgrenzen geteilt; Besuche und Aktivitätsmeldungen bleiben dem Starttag zugeordnet. Google-Aktivitäten und detaillierte Pfade erhalten Vorrang für überlappende Zeitintervalle, bei teilweiser Überlappung wird die Distanz proportional zur Dauer geschätzt. Sprünge über 1.200 km/h und Lücken über fünf Minuten zählen nicht zur Trackdistanz.
4. **Tage.** Profile, Wiedergabe, stündliche Wetterwerte am ersten Trackpunkt und Wetter am ausgewählten Kartenpunkt. JPEG-EXIF-Zuordnung per GPS bis 250 m und Zeitnähe bis 12 Stunden, soweit verfügbar. Ohne Zeitzone gilt UTC. Ohne Zeit werden nur die Punkte des gewählten Tages verglichen. Fotos ohne Treffer bleiben dort. Manuell sind auch PNG und WebP möglich, jeweils bis 20 MB. Fotos werden nur nach Dateiauswahl gelesen.
5. **GPS.** Bei Standortfreigabe zeichnet die App im sichtbaren Tab auf. Sie fordert einen Screen Wake Lock an, prüft Genauigkeit, Alter und Sprünge, unterstützt Auto-Pause und speichert jeden akzeptierten Punkt mit dem Journal. Beim Zurückkehren wird die Messung mit einem neuen Abschnitt gestartet. Nach Neustart bleibt der Entwurf pausiert. Gesperrte Displays und Hintergrundbetrieb erlauben keine verlässliche Browseraufzeichnung. Die Aufnahme benötigt Web Locks und schützt den Entwurf gegen konkurrierende Aufnahmetabs.

6. **Visualisierungen.** WebGL-Globus mit schematischem Gradnetz und lokalen Trackstichproben; 3D-Dioramen in Liste, Player und 3D-Streckenlabor (eine gemeinsame Engine, siehe „Design und 3D“), Höhenprofil im Labor. Aktivitätskalender, Aktivitätsring, Kennzahlen, Animationen und Hell-/Dunkel-/Systemdesign. Bewegungsreduktion wird berücksichtigt. Keine externe Globuskarte oder globale Geländetextur.
7. **Datenexport und Sicherungen.** CSV-Statistik, GeoJSON, KML und Druckansicht für PDF. GeoJSON/KML sind nur ohne aktiven GPX-Schutz und nach Warnung verfügbar. Sammlungssicherung mit Tracks und Fotos, optional AES-GCM/PBKDF2-verschlüsselt; Wiederherstellung per Zusammenführen. Kein vollständiges Datenbankabbild: Einstellungen, PIN, laufende Aufnahmen und Importentwürfe sind nicht enthalten. Die aktive Browserdatenbank bleibt unverschlüsselt.

## Design und 3D (ab 0.6.0)

Designsystem „Gelände“ aus LH2GPX 2.0: Tokens in `dist/web.css` (Hell, Dunkel, System). `dist/ui.js` steuert Design-Umschalter, Navigation, Seitenübergänge, Zahlenanimation, Konto und die 3D-Karte.

`dist/scene3d.js` ist die einzige 3D-Engine für alle Strecken-Ansichten (Liste, Player, 3D-Streckenlabor): WebGL2-Diorama mit Erdschichten, Schatten, Höhenlinien, leuchtender Spur, Lichtsäulen, Tag/Abend/Nacht, interaktiv per Ziehen, Pinch, Mausrad und Tastatur; ohne WebGL2 ein 2D-Fallback. Szenen pausieren hinter offenen Dialogen, Vorschauen zeichnen mit höchstens ~30 Bildern/s, höchstens fünf gleichzeitige Szenen.

- **Echtes Gelände** (Standard an, „Echtes Gelände in 3D-Ansichten“ im Kartenstil): Wenn online, zeichnet die Szene zuerst ein stilisiertes Relief und tauscht es dann im selben WebGL-Kontext gegen Höhen aus Terrarium-Kacheln (Mapzen Terrain über AWS S3) für den Ausschnitt der Strecke. Ohne Netz oder bei Fehlern bleibt das stilisierte Relief. Höhen sind für die Darstellung normiert und überhöht.
- **Wetter** (Standard an, „Wetter in 3D-Ansichten“ im Kartenstil, `dist/weather3d.js`): Für Strecken mit Zeitstempel fragt die App das stündliche Wetter zur Mitte des Wegs bei Open-Meteo ab (Archiv bzw. Vorhersage bis 14 Tage, Koordinaten auf zwei Nachkommastellen gerundet) und zeigt Klar, Wolken, Nebel, Regen, Schnee oder Gewitter in der Szene mit Hinweis-Chip.
- **Kartenschalter „3D“** neigt und dreht die MapLibre-Karte; mit Online-Karte lädt er Höhenkacheln für Gelände, Schummerung, 3D-Gebäude und in Niedersachsen LGLN-Luftbilder. Die Karte startet standardmäßig in 3D (abschaltbar über den Schalter, wird gemerkt). Dazu hangfolgende Waldflächen aus OpenFreeMap-Landbedeckung (abschaltbar, nur Stufe „Alle“), Schummerung aus mehreren Richtungen und beleuchtete Fenster bei Nacht.
- **Himmel, Nacht und Radar** (PR 103): automatische Nachtkarte, Jahreszeiten-Farben, Wolkendecke, Mond mit echter Phase, Polarlicht aus dem Kp-Index (GFZ Potsdam, CC BY 4.0, Server-Abruf), Sonnenlauf im Zeitraffer, Wetterleiste in der Zeitachse und DWD-Regenradar (Open Data, Quelle: Deutscher Wetterdienst; der Browser lädt direkt von maps.dwd.de).
- **Wetter in der 3D-Karte** (`dist/wxfx.js`, Standard an, echte Daten erst nach Wetter-Einwilligung): alle Open-Meteo-Wettercodes als Effekte über der Karte, Farbstimmung der Karte passend zum Wetter, Wetterkarte mit Windrose und Sturmhinweis, 21 Vorschau-Lagen ohne Abruf. Leistung nach Gerätestufe (`dist/tier.js`), ruhendes Bild bei reduzierter Bewegung.

- **Tagesleiste** (`dist/daybar.js`): wischbare Leiste über der Karte mit allen Tagen mit Daten, Kalendersymbol öffnet einen Monatskalender (nur Tage mit Daten wählbar).
- **Landingpage** (Gäste): echte Karte als Bühne mit Globus-Anflug, Scroll-Kapiteln, einer Wetter-Weltreise über 9 Orte (Strecken vorberechnet in `dist/demo-world.json`, `scripts/build-demo-world.cjs`) und einer Demo-Woche auf echten Wegen (`dist/demo-week-routes.js`); jedes Kapitel mit Verfolgerkamera und eigenem Wetter, die Strecke bleibt über dem Wetter sichtbar (PR 102). Standbild bei Stufe 0 oder ohne WebGL 2. Der Publisher liefert nur feste Dateitypen aus (z. B. kein `.jpg`/`.xml`), daher `og.png` und keine `sitemap.xml`.

## Anmeldung und Freischaltungen

`dist/login.html` ist die Login-Seite. `deploy/auth/lh2gpx_auth.py` ist ein eigenständiger Python-Dienst (nur Standardbibliothek; Apple benötigt zusätzlich `cryptography`) auf 127.0.0.1:8622. Er speichert keine Standortdaten, prüft scrypt-Passworthashes, bremst Fehlversuche, setzt ein signiertes HttpOnly-Cookie (30 Tage) und liefert unter `/auth/me` die freigeschalteten Funktionen des Kontos. In der App blendet `data-feature="…"` Elemente nur bei passender Freischaltung ein; aktuell ist keine Funktion gesperrt. Ohne laufenden Dienst bleibt die App unverändert nutzbar und zeigt keinen Konto-Knopf.

Stand 19.12.2026 (am Server geprüft): Der Dienst läuft auf devroeber, Caddy leitet `/auth/*` weiter. Aktiv ist nur E-Mail/Passwort (`/auth/providers` meldet `{"password": true, "providers": [], "signed_in": false}` ohne Sitzung). Google und Apple sind im Code vorbereitet, aber nicht eingerichtet.

Einrichtung auf devroeber (einmalig, bereits erfolgt):
1. `deploy/auth/lh2gpx_auth.py` nach `~/.local/lib/lh2gpx-auth/` kopieren (als sebastian, kein root).
2. `~/.config/lh2gpx-auth/config.json` nach `deploy/auth/config.example.json` anlegen, Modus 0600. Geheimnis mit `python3 lh2gpx_auth.py secret` erzeugen, Konten mit `python3 lh2gpx_auth.py adduser E-Mail [Funktion …]` anlegen (fragt das Passwort ab).
3. `deploy/auth/lh2gpx-auth.service` nach `~/.config/systemd/user/` kopieren, `systemctl --user enable --now lh2gpx-auth`.
4. `sudo bash deploy/auth/apply-caddy-auth.sh` leitet `/auth/*` an den Dienst (Backup, Validierung, Smoke-Test, Rückfall).

Google: OAuth-Client (Web) mit Weiterleitung `https://lh2gpx.devroeber.de/auth/oidc/google/callback`. Apple: Services-ID, Schlüssel (.p8), Team-ID, Rückleitung `…/auth/oidc/apple/callback`. OIDC-Konten müssen unter `allowed_emails` stehen. Bezahlte Freischaltungen sind vorbereitet (Funktionsliste pro Konto), ein Zahlungsanbieter ist noch nicht angebunden.

## Daten und Grenzen

Die App speichert Daten unverschlüsselt im jeweiligen Browserprofil und Ursprung. Die PIN dient dem Sichtschutz. Vor einem Domainwechsel Originale sichern. GPX enthält keine Fotos, Privatzonen oder reinen Aktivitätsverbindungen. Beim geschützten Export werden auch Wegpunkte, Namen, Zeiten und Höhen entfernt. Liniensegmente, welche Privatzonen oder Endpunktschutzbereiche schneiden, werden getrennt. Verbleibende Positionen können weiterhin Rückschlüsse ermöglichen. Der Service Worker speichert nur die App-Dateien. Offline lassen sich eigene Spuren und ein eigenes Kartenbild nutzen. Der Host sieht technische Seitenaufrufe.

Optionale Dienste erhalten IP und angeforderte Kartenbereiche, Open-Meteo erhält zusätzlich den Tag und auf zwei Nachkommastellen gerundete Ortsdaten. Quellen sind [OpenStreetMap](https://www.openstreetmap.org/copyright), [OpenTopoMap](https://opentopomap.org), [EOxCloudless](https://cloudless.eox.at) von EOX IT Services GmbH mit modifizierten Copernicus Sentinel-Daten 2016 unter CC BY 4.0, [Mapzen Terrain](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) über AWS sowie [Open-Meteo](https://open-meteo.com/). Verfügbarkeit und Abdeckung hängen vom Anbieter ab. Keine Vorabdownloads ganzer Regionen. Vor größerem oder kommerziellem Betrieb Anbieterbedingungen und Kontingente prüfen.

Unterstützt werden GPX-Tracks, Routen und Wegpunkte, Google-Arrays, semanticSegments, timelineObjects, locations, ausgewählte rawSignals, Timeline-Pfade, Besuche, Aktivitäten und Takeout-ZIP mit mehreren passenden JSON-Dateien. Unbekannte Formen können ausgelassen werden. Keine Zusage für jede Google-Version. Grenzen sind 32 MiB pro GPX, 32 Mi Zeichen pro JSON-Eintrag, 512 MiB pro entpacktem ZIP-Eintrag, kein ZIP64, 8 MB bzw. 800 km Ausdehnung für 3D. Rohdaten werden in überlappende Abschnitte von maximal 5.000 Punkten geteilt. Ungefilterter GPX-Export verbindet passende Übergänge. Die Übersicht und Datensatzschlüssel bleiben im Speicher. Freier Speicher, Anzahl der Einträge und Geräteleistung begrenzen den Import. Browser können Worker anhalten und lokale Daten entfernen.

## Qualitätssicherung

npm ci; npm run check; npm test; npm run benchmark; npx playwright install chromium webkit; npm run test:browser; LH2GPX_BROWSER=webkit npm run test:browser. GitHub Actions führt die Prüfungen beim Push und Pull Request aus. Die Browserprüfung nutzt ausschließlich synthetische Daten.

## Prüfplan

- Mit Node 22 oder neuer prüft `POINTS=2000000 node --test check.cjs` den Worker mit synthetischen Rohpunkten und Wiederaufnahme sowie Formate, Lücken, Datumsgrenze, GPS, Quellpriorität und Export.
- Im Browser mit einem separaten Testprofil pausieren, neu laden, fortsetzen, zusammenführen und GPX-Punktzahl kontrollieren. Danach dieselben Dateien erneut importieren und Duplikate prüfen.
- Vor einer Freigabe als stabile Version auf echten Mobilgeräten Speicherknappheit, GPS, Sperrbildschirm, Foto-Metadaten, Netzabbrüche und repräsentative Originalexporte testen.

## Eigener Server

Die [Betriebsanleitung](deploy/WEB1.md) beschreibt Voraussetzungen, Veröffentlichung, Tests und Rückkehr zum vorherigen Stand. Für eine lokale Vorschau ohne Konto reicht ein statischer Webserver. Der produktive Betrieb benötigt zusätzlich die API, Datenbank, Hintergrunddienste und den Anmeldedienst.

## Offene Punkte (Stand main `af08587`, 19.12.2026)

Live geprüft am 19.12.2026: Website läuft auf `af08587` (Cache `fix2`), Web1-Backend (alle 5 Container) auf `332fddc` und der Anmeldedienst `lh2gpx-auth` mit `signed_in`-Status — alle Dienste gesund, Gäste auf `/` und `/#karte` ohne 401-Fehler und ohne `wood-pattern`-Warnungen. Der folgende Doku-Commit ändert nur Markdown-Dateien. Details in [CHANGELOG](CHANGELOG.md) und [ROADMAP](ROADMAP.md).

Erledigt: Phase 0 (Stabilität), Phase 1 (Formate, Server-Statistik, Fotos, Lieblingsorte mit Ortsnamen über Photon, Import-Checkpoints), iOS-App-Sync (Backend und App), App-Fotos auf der Karte, Live-Stream per `LISTEN/NOTIFY`, kontoweite Deduplizierung, Point-in-Time-Recovery, schlankes Fehler-Monitoring, Phase 2 (Design-Tokens, Komponenten, Barrierefreiheit, Lighthouse im CI, MapLibre 6 als ES-Modul), Landingpage mit Kartenbühne und Wetter-Weltreise, Phase 3 (3D-Karte als Standard, Wetter in 3D, Luftbilder Niedersachsen, Jahr in 3D, Nachtkarte, Jahreszeiten, Mond, Polarlicht, Regenradar).

Als Nächstes (siehe ROADMAP):

- 3D weiter ausbauen (3D bleibt Mittelpunkt): Kamera ohne Flug durch Gelände und Gebäude (Entwurf vorhanden, pausiert), DGM1-Gelände, LGLN-LoD2-Dächer, Höhenprofil als 3D-Band.
- Google `Timeline.json` vom Handy mit echten Dateien prüfen; LCP mobil auf echtem Gerät bestätigen.
- Phase 4: Staging, Lizenzen vor Bezahlfunktionen, Kontoverwaltung mit Google/Apple-Login, Auswertung des Fehler-Monitorings; Branch-Schutz für main.
- Verschlüsselte Sicherung/Wiederherstellung ist noch lokal; esbuild-Bündelung bewusst zurückgestellt.

Abnahme und Grenzen:

- Echte Abnahme auf Mobilgeräten (iPhone Safari, Konto, Tracker, App-Sync) steht aus; automatische Tests nutzen synthetische Daten. In automatisierten Browsern bleibt die Karte flach.
- `/map/tiles` der API ist in Caddy nicht freigegeben. Caddy-Änderungen und neue Kartenquellen in der CSP brauchen ein sudo-Skript des Betreibers (`deploy/apply-csp-*.sh`, `deploy/enable-*.sh`).
- Google- und Apple-Login sind nicht eingerichtet, kein Zahlungsanbieter angebunden. KI-Funktionen sind bewusst zurückgestellt. GPS im Browser zeichnet nur im sichtbaren Tab auf.
- Keine Lizenzdatei. `main` hat keinen Branch-Schutz: jeder Push mit grüner CI geht automatisch live (Deploy-Timer alle 10 Minuten, wartet auf grüne CI des main-Stands). Backend-Releases werden getrennt gebaut und aktiviert, nur vom aktuellen main-Stand.

## Live-Modus

Der Knopf „Live“ auf der Karte zeigt die neuesten Standort-Updates. Quellen sind austauschbar (`Live.register(id,{name,note,start})`, `start` liefert eine Stopp-Funktion):

- **Dieses Gerät**: Browser-Standort, bleibt lokal.
- **LH2GPX Tracker** zeigt per SSE (serverseitig `LISTEN/NOTIFY`, Heartbeat, Wiederverbindung) die letzte freigegebene Position des Kontos. Geräteverwaltung unter Meine Daten. Empfang und App-Versand separat bestätigen. Build 354 konnte nur koppeln, Live-Versand kam mit Build 355 (Tracker-PR 55, 17.12.2026).
- **Eigener JSON-Feed** optional unter Feed-Adresse auf derselben Website. Format: `{"points":[{"lat":53.1,"lon":8.2,"time":"2026-12-17T08:00:00Z","acc":12,"speed":1.4,"device":"iPhone"}]}` oder GeoJSON mit Point-Features. Gedacht für die künftige GPS-Tracker-App oder einen Proxy vor Dawarich; der Server-Endpunkt ist noch nicht eingerichtet (am 17.12.2026 geprüft: 404 → Hinweis „Noch kein Feed eingerichtet“). Fremde Herkünfte sind gesperrt, damit Standortdaten nicht an Dritte gehen.
- **Simulation**: bewegter Punkt entlang der Beispielroute.

Unter **Meine Daten → Speicher** stehen Serverbelegung nach Quelle, Restkontingent, Tarif und Geräteplätze.

## Webkonto
Importe, Export und Löschung laufen unter Meine Daten (siehe oben). Datenbank-Migrationen 001–023 liegen im Repo und sind laut Betriebsanleitung auf dem Server angewendet (Migrationsstand am 19.12.2026 nicht per SQL nachgeprüft; Geonames-Timer aus 023 läuft). Siehe [Betrieb und Tests](docs/WEB1.md).
