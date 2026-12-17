# LH2GPX_Webseite

## Mehr → Meine Daten

Die Übersicht zählt lokale Einträge, GPS-Punkte, aktive Tage und Quellen. Tippe auf eine Kategorie oder suche nach Name, Datum (JJJJ-MM-TT) und Quelle. Die Trefferliste lädt jeweils 25 Einträge. Mehrtägige Tracks werden für Tageswerte aufgeteilt. Aufenthalte und Aktivitäten zählen zum Starttag.

GPX und CSV verwenden wahlweise die gesamte Sammlung oder den Kartenzeitraum. Für die Wiederherstellung dient die verschlüsselte Sicherung. Der angezeigte Browserspeicher ist eine Schätzung für diese Website. Speicherschutz ersetzt kein Backup.

Tracker koppeln ruft erst beim Öffnen die Geräteübersicht ab. Die Kopplung ist seit 17.12.2026 freigeschaltet. Erneut anmelden, das angezeigte Konto ausdrücklich verknüpfen und im Tracker ab TestFlight 2.0 (354) den Code scannen oder eingeben. Danach Geräte aktualisieren und nur das eigene Gerät bestätigen. „Gerät entfernen“ widerruft den Schlüssel. Bei verfügbarer Webkonto-Sitzung verwenden wir einen einmaligen QR- oder Textcode für höchstens zwei Minuten. Das Gerät muss im Browser bestätigt werden. Das Verbinden startet keine Aufnahme. Keine automatische Übertragung lokaler Daten.

[Plan für fehlende Standort-Höhen](docs/ELEVATION.md)
Eigenständige statische Browser-App für Standortverläufe. Dateien aus dem Browser bleiben auf dem Gerät. Mit einem Konto kannst du den Empfang von Standorten erlauben. Die App sendet erst nach deiner Bestätigung. LH2GPX Web ist ein eigenständiges Produkt. Navigation: Karte, Tage, Statistik, 3D (3D-Streckenlabor, `tour.html`) und Mehr.

## Lokal starten

Mit Python 3 im Projektordner `python3 -m http.server 8080 --bind 127.0.0.1 --directory dist` starten und http://localhost:8080/ öffnen. Auf anderen Geräten HTTPS verwenden. Der Browser muss IndexedDB, Web Crypto und Worker unterstützen. Für ZIP sind DecompressionStream und deflate-raw erforderlich. Für die automatisierten Kerntests mit Node 22 oder neuer `node --test check.cjs` ausführen.

## Funktionsplan und Stand der Web-Beta

1. **Import und Wiederaufnahme.** JSON- und ZIP-Dateien werden im Worker gelesen, GPX per DOMParser im Tab. Der Browser speichert Originaldateien vor der Prüfung in IndexedDB als 4-MiB-Binärblöcke; damit entfällt das direkte Speichern von File-Objekten (WebKit-Blockade). JSON/ZIP liest der Worker diese Blöcke bedarfsgerecht; GPX bis 32 MiB wird weiterhin vollständig im Tab gelesen. Wird das Sichern vor Abschluss abgebrochen, muss die unvollständige Vorschau verworfen und die Datei erneut gewählt werden. Bereits vollständig gesicherte Dateien können wie bisher fortgesetzt werden. Ein Prüfpunkt umfasst Vorschau, Geometrie und Datensatzzähler in einer Transaktion. Bei Abbruch unter „Importieren“ fortsetzen. Die angefangene Datei wird erneut gelesen und bestätigte Datensätze werden übersprungen. Erst Zusammenführen oder Ersetzen übernimmt die Daten. Dabei werden Datensätze mit sichtbarem Fortschritt in einer atomaren IndexedDB-Transaktion gebündelt übernommen; bei einem Transaktionsfehler bleiben Sammlung und Vorschau erhalten. Verwerfen entfernt Quelldateien und Vorschau. Die Sammlung wird durch Ersetzen einschließlich Fotos gelöscht. Exakte gleiche Datensätze erkennt SHA-256 anhand von Typ, Zeit und Punkten sowie ggf. Besuchsname oder Aktivitätsdistanz. Ähnliche Treffer bleiben erhalten.
2. **Karte.** MapLibre GL JS zeigt standardmäßig 30 erfasste Tage oder einen gewählten Tag. Kartenfilter für Zeitraum, Typ und Quelle sowie Trackfarben sind verfügbar. Zeitraum-Auswahl (7/30/90 Tage, 1 Jahr, Alle, eigener Zeitraum) gilt für Karte und Liste und bleibt gespeichert. Lokale Ansicht, OpenStreetMap, Sentinel-2 2016, Hybrid oder OpenTopoMap im Kartenstil-Sheet wählen (Vorschaukarten). Optionale Höhenlinien aus Terrarium-Rasterdaten ab Zoom 7 (offline gesperrt). Eigene Tracks aus dem Player im 3D-Streckenlabor öffnen; die Strecke bleibt dort bis „Vergessen“ erhalten. Die Beispieltouren im Labor sind fiktiv. Die Heatmap schätzt Punktzahl, Dauer oder Wege pro Zelle aus einer geräteabhängigen Stichprobe. Die Wiedergabe in der Hauptkarte folgt aufsteigenden Zeitstempeln und markiert Lücken. Ohne durchgängige Zeitstempel wird die Punktfolge simuliert. Die separate 3D-Tour folgt der Strecke.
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
- **Kartenschalter „3D“** neigt und dreht die MapLibre-Karte; mit Online-Karte lädt er Höhenkacheln für Gelände und Schummerung. Die Karte startet immer in 2D.

## Anmeldung und Freischaltungen

`dist/login.html` ist die Login-Seite. `deploy/auth/lh2gpx_auth.py` ist ein eigenständiger Python-Dienst (nur Standardbibliothek; Apple benötigt zusätzlich `cryptography`) auf 127.0.0.1:8622. Er speichert keine Standortdaten, prüft scrypt-Passworthashes, bremst Fehlversuche, setzt ein signiertes HttpOnly-Cookie (30 Tage) und liefert unter `/auth/me` die freigeschalteten Funktionen des Kontos. In der App blendet `data-feature="…"` Elemente nur bei passender Freischaltung ein; aktuell ist keine Funktion gesperrt. Ohne laufenden Dienst bleibt die App unverändert nutzbar und zeigt keinen Konto-Knopf.

Stand 17.12.2026 (am Server geprüft): Der Dienst läuft auf devroeber, Caddy leitet `/auth/*` weiter. Aktiv ist nur E-Mail/Passwort mit einem Konto (`/auth/providers` meldet `{"password": true, "providers": []}`). Google und Apple sind im Code vorbereitet, aber nicht eingerichtet.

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

Bevorzugt eine eigene HTTPS-Subdomain für getrennten Browserspeicher verwenden. Produktiv: https://lh2gpx.devroeber.de/. Bei Hosting.de einen A-Eintrag für lh2gpx auf die öffentliche IPv4 des Servers setzen. Die beim Erstellen ermittelte Adresse steht in deploy/subdomain.caddy. Kein zusätzlicher Tailscale-Zugang und kein separater App-Port sind erforderlich.

Nur den Inhalt von dist in einen neuen, für den Dienst lesbaren Release-Ordner unter /var/www/lh2gpx legen. Den Link current atomar auf den geprüften Release setzen. Vorherigen Release für Rollback behalten. deploy/subdomain.caddy als zusätzlichen Site-Block in die maßgebliche Konfiguration integrieren. Die bestehende Konfiguration samt anderen Diensten erhalten. Live-Stand mit der versionierten Serverkonfiguration abgleichen, Sicherung erstellen und die zusammengeführte Konfiguration mit der installierten Caddy-Version validieren. Die laufende Instanz verwendet admin off. Aktivierung nach den Betriebsregeln des Servers durchführen. DNS, TLS-Zertifikat, HTTP-Weiterleitung und anonymen Abruf von /, /web.js und /sw.js prüfen. Bei Fehlern vorherigen Release und Konfiguration wiederherstellen. Der alternative Pfad /lh2gpx/ in deploy/path.caddy teilt den Ursprung mit anderen Diensten und ist daher zweite Wahl. Die Beispiele führen keine Änderungen am Server aus.

### Automatisiertes Deployment

Der dedizierte Server-Publisher `deploy/publish.sh` prüft GitHub main, den aktuellen öffentlichen Release und den `lh2gpx.devroeber.de`-Block in `/etc/devroeber-caddy/Caddyfile` (unabhängig von fremden Repositories oder Diensten). Er übernimmt nur einen erfolgreich getesteten Push-Commit (GitHub Actions), oder einen ausdrücklich lokal verifizierten SHA per manuellem Aufruf. Neue Releases werden atomar aktiviert, per HTTPS auf vollständige Dateiintegrität sowie aktive Sicherheits-Header (`Content-Security-Policy`, `X-Content-Type-Options`) geprüft und bei Fehlern auf den vorigen Symlink zurückgestellt. Der bestehende öffentliche Caddy wird dabei nicht neu gestartet. Es werden ausschließlich öffentliche statische Dateien unter /var/www/lh2gpx veröffentlicht; keine selbst gehosteten GitHub-Runner und keine Ausführung von Pull-Request-Code auf dem Server. Der Timer prüft alle zehn Minuten. Die einmalige Einrichtung benötigt Administratorrechte für die beiden dedizierten Verzeichnisse; `deploy/setup-local.sh` richtet die stabile Publisher-Kopie und User-systemd-Einheiten ein. Bei blockierten CI-Jobs erfolgt kein automatischer Release. Die Einrichtung erfolgt einmalig als sebastian über `bash deploy/setup-local.sh`; für eine ausdrücklich lokal geprüfte aktuelle main-Version gilt optional `/usr/local/libexec/lh2gpx-web/publish.sh --approved-sha <vollständiger SHA>`. Der Timer startet bei aktivem User-systemd/Linger auch nach Abmeldung. Die alte Sites-Domain und der Browserspeicher werden nicht migriert.

### Geprüfter Betriebsstand (17.12.2026, 03:00 MEZ)

Live am Server, an GitHub und per HTTPS geprüft:

- Produktiv ist https://lh2gpx.devroeber.de/ mit Version 0.6.0-beta.5 (main `9b6d161`, Merge von PR #11). Stichproben (`scene3d.js`, `live.js`, `sw.js`) sind SHA-256-identisch mit `dist/` dieses Commits; `/var/www/lh2gpx/current` zeigt auf `releases/9b6d161…`.
- Deploy-Timer `lh2gpx-web-deploy.timer` und Auth-Dienst `lh2gpx-auth` sind aktiv. Ein Release wird nur nach grüner CI des Push-Commits übernommen; ein manueller Lauf ist `systemctl --user start lh2gpx-web-deploy`.
- HTTP leitet mit 308 auf HTTPS weiter. CSP, Permissions-Policy, Referrer-Policy und nosniff sind aktiv. README, Repository-Dateien und `/.git/` werden nicht ausgeliefert.
- Die frühere Adresse https://lh2gpx.artfulfir32768.chatgpt.site/ (ChatGPT Sites) wurde zuletzt am 16.12.2026 geprüft: alter Stand `4f64103`, keine Weiterleitung, keine Übernahme von Browserdaten.

## Offene Punkte (am Code von main und am Server geprüft, 17.12.2026)

Abnahme und Tests:

- Abnahme auf echten Mobilgeräten (insbesondere iPhone Safari) mit Speicherknappheit, GPS, Sperrbildschirm, Fotos, Netzabbrüchen und repräsentativen Originalexporten steht aus. Die automatischen Prüfungen nutzen ausschließlich synthetische Daten.
- Die sechs Entwicklungspakete aus 0.5.0 (Geometrie/Privatsphäre, strikter JSON-Stream, Zeitintervalle, GPS-Sperre, Sicherung/Export, Visualisierungen) sind implementiert, aber nicht vollständig abgenommen. Ein Abnahmeprotokoll gibt es nicht.
- Die CI prüft den Merge mit 12.001 vorbereiteten Einträgen. Ein größerer Lauf mit 68.001 Einträgen wurde nur einmal lokal in Chromium ausgeführt und ist nicht Teil der CI.

Bekannte Grenzen im Code:

- Die aktive Browserdatenbank `lh2gpx-web-v1` ist unverschlüsselt. AES-GCM/PBKDF2 gilt nur für die Sammlungssicherung, die PIN ist nur ein Sichtschutz.
- ZIP64 wird nicht unterstützt. Der Leser erkennt nur das normale ZIP-Verzeichnisende.
- Der Globus zeigt ein schematisches Gradnetz ohne Kartentextur und ist optisch noch nicht an die neuen 3D-Dioramen angeglichen. Gelände gibt es nur abschnittsweise über Terrarium-Kacheln (AWS), kein weltweites texturiertes Terrain.
- Google- und Apple-Login sind nicht eingerichtet (OAuth-Clients fehlen). Bezahlte Freischaltungen: kein Zahlungsanbieter angebunden.
- LH2GPX Tracker benötigt die separate Caddy-Freigabe für Empfang, Live-Stream und Geräteberechtigung.
- GPS zeichnet nur im sichtbaren Tab auf. Hintergrund und gesperrter Bildschirm sind im Browser nicht zuverlässig möglich.
- KI-Funktionen sind bewusst zurückgestellt. Die Web-App enthält keinen KI-Code.

Technische Nacharbeiten:

- Das Repository ist öffentlich, hat aber keine Lizenzdatei. `main` hat keinen Branch-Schutz, deshalb geht jeder Push mit erfolgreicher CI automatisch live.
- `dist/guest-expiry.js` ist bislang nicht in die App eingebunden (nur per Unit-Test geprüft). `dist/tour-ui.js` und `dist/terrain-gpu.js` werden seit 0.6.0-beta.5 von keiner Seite mehr geladen (Altbestand des früheren Labors).

## Live-Modus

Der Knopf „Live“ auf der Karte zeigt die neuesten Standort-Updates. Quellen sind austauschbar (`Live.register(id,{name,note,start})`, `start` liefert eine Stopp-Funktion):

- **Dieses Gerät**: Browser-Standort, bleibt lokal.
- **LH2GPX Tracker** zeigt per SSE die letzte freigegebene Position des Kontos. Geräteverwaltung unter Meine Daten. Empfang und App-Versand separat bestätigen. Build 354 kann nur koppeln.
- **Eigener JSON-Feed** optional unter Feed-Adresse auf derselben Website. Format: `{"points":[{"lat":53.1,"lon":8.2,"time":"2026-12-17T08:00:00Z","acc":12,"speed":1.4,"device":"iPhone"}]}` oder GeoJSON mit Point-Features. Gedacht für die künftige GPS-Tracker-App oder einen Proxy vor Dawarich; der Server-Endpunkt ist noch nicht eingerichtet (am 17.12.2026 geprüft: 404 → Hinweis „Noch kein Feed eingerichtet“). Fremde Herkünfte sind gesperrt, damit Standortdaten nicht an Dritte gehen.
- **Simulation**: bewegter Punkt entlang der Beispielroute.

Unter **Meine Daten → Speicher** stehen persönliche Serverbelegung, Restkontingent, Tarif und Geräteplätze aus GET /api/v1/auth/me. Browserdaten sind Schätzungen pro Website. Die Aufschlüsselung hängt vom Browser ab. Das Löschen der lokalen Sammlung betrifft keine Serverdaten.

## Webkonto
Unter Meine Daten kannst du Dateien einzeln hochladen, prüfen und speichern. Dort kannst du auch Kontodaten herunterladen oder löschen. Siehe [Betrieb und Tests](docs/WEB1.md).
