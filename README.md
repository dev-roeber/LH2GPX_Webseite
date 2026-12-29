# LH2GPX Web

**Stand 29.12.2026, 07:34 MEZ (live geprüft):** Die Website läuft auf `b25fc70` (PR #209), das Backend auf `b7979f8` (PR #208), Datenbankschema 33, alle Pflichtprüfungen auf `main` grün. Neu seit dem 23.12.: Ortssuche, Rückblick „Heute vor einem Jahr“, Lebensfilm über alle Jahre, Reisebuch als PDF, amtliche Wetterwarnungen, Regenradar mit Vorhersage, geteilte Links als 3D-Flug und Beispieljahre für Gäste. Atlas 2.0 ([Umsetzungsstand](docs/ATLAS-2-STATUS.md)) sowie O01–O04 sind umgesetzt, aber noch nicht vollständig abgenommen. Offenes steht unter [Stand und offene Punkte](#stand-und-offene-punkte-am-29122026).

[Website](https://lh2gpx.devroeber.de/) · [Datenschutz](https://lh2gpx.devroeber.de/datenschutz.html) · [Betrieb und Rollback](deploy/WEB1.md) · [Roadmap](ROADMAP.md) · [Server-Architektur](docs/SERVER-ARCHITECTURE-ROADMAP.md)

LH2GPX zeigt deine Wege auf einer Karte. Seit 18.12.2026 kommen alle Daten der App aus deinem Webkonto auf dem Server: Karte, Zeitachse, Tage und Statistik lesen nur noch Serverdaten. Ohne Anmeldung zeigt die App nur Demodaten. Die frühere lokale Sammlung im Browser (IndexedDB) wird nicht mehr als Datenquelle genutzt.

## Wo die Daten liegen

- **Webkonto** — Importe (Google Takeout JSON/ZIP, GPX) gehen direkt auf den Server. Der Upload ist fortsetzbar (tus) und zeigt für Hochladen, Prüfen und Speichern einen Live-Fortschritt mit Prozent, Rate und Restzeit. Nach der Prüfung wird automatisch gespeichert, eine hängende Vorschau lässt sich in der Importliste speichern. Doppelte Strecken werden kontoweit beim Speichern erkannt. Das kostenlose Konto umfasst 1 GiB und drei Geräte. Unter Meine Daten → Speicher steht die Belegung nach Quelle.
- **Tracker und GPS** — Die iOS-Tracker-App wird per QR- oder Einmalcode gekoppelt und im Browser bestätigt. Ihre Punkte landen im Webkonto, Pakete mit höchstens 10 Minuten Abstand werden zu einer zusammenhängenden Strecke verbunden. Die Live-Karte zeigt die letzte Position per Server-Sent Events. Auch die GPS-Aufnahme im Browser speichert ins Webkonto.
- **Statistik** — Tageswerte rechnet der Server exakt; Abschnitte enden in der eingestellten Zeitzone um Mitternacht. Vereinfachte Linien für die Karte erzeugt der Server, Strecken über Privatzonen werden getrennt, das neueste Jahr lädt zuerst.
- **Formate und Export** — Import von GPX, Google Takeout/Timeline, KML/KMZ, GeoJSON, FIT, TCX, gz sowie Strava- und Apple-Health-Exporten; große Importe setzen nach Abbruch am letzten Checkpoint fort (bis 10 Mio. Punkte). Export als GPX, KML oder GeoJSON pro Zeitraum.
- **Fotos und Orte** — Tagesfotos liegen im Webkonto (verkleinert, ohne Metadaten) und hängen per EXIF-Zeit an Strecken. Die Statistik zeigt Lieblingsorte und erkannte Verkehrsmittel; „Alle Daten“ fasst alle Jahre zusammen.
- **iOS-App-Sync** — Gekoppelte Geräte können nach Freigabe pro Gerät über `/api/v1/sync/*` abgleichen (Vertrag: [docs/SYNC-API.md](docs/SYNC-API.md)). Der Server ist die Quelle der Wahrheit.
- **Wetter** — kommt über den eigenen Server (`/api/v1/weather/day`, auf ~1 km gerundet, gecacht); Open-Meteo sieht nur den Server.
- **Teilen und Demo** — `demo.html` zeigt eine fiktive Woche in Oldenburg als Tour. Teil-Links (`share.html`, Token im #-Teil der Adresse) zeigen einzelne Strecken ohne Konto, werden per „Teilen“ in Karte und Tage erstellt und unter `freigaben.html` verwaltet und widerrufen.
- **Datenschutz** — Unter Meine Daten lassen sich alle Kontodaten einschließlich genauer Standorte als JSON herunterladen, einzelne Importe entfernen oder das Webkonto löschen. Kartenanbieter (OpenFreeMap u. a.) sehen IP-Adresse und angeforderte Kartenbereiche. Amtliches Gelände und Gebäude für Oldenburg, Wesermarsch und Ammerland kommen vom eigenen Server (`/geo/`).

## Architektur und Betrieb

Caddy liefert `dist/` aus und leitet `/auth/*` sowie die freigegebenen Endpunkte unter `/api/v1/` direkt an das einheitliche FastAPI-Backend (`127.0.0.1:18761`) weiter. PostgreSQL mit PostGIS speichert Konten, Anmeldewege, Sitzungen, Audit-Log, Standortdaten und Aufträge. Die Datenbank ist nur über einen privaten Unix-Socket erreichbar. API, Import- und Exportdienst verwenden dasselbe Python-Image. Die API enthält auch die Tile-Funktionen. Es gibt keinen eigenen Tile-Container und keine öffentliche Freigabe sämtlicher Backend-Funktionen.

Der Deploy-Timer veröffentlicht den statischen Teil aus `main` nach bestandener Web-CI. Die fünf Web1-Container werden getrennt aus einem geprüften Commit gebaut und mit Quadlet gestartet. Caddy-Änderungen brauchen einen eigenen, geprüften Schritt. Große Konten (ab 100.000 Punkten ohne Filter) bekommen Strecken und Heatmap als Kacheln vom Server (`/api/v1/map/vectors/…`, `/api/v1/map/tiles/…`). Linien laufen dabei lückenlos über Kachelgrenzen, es gelten Zeitraum und Privatzonen (#205, #206). Die Wege liegen je Zoomstufe fertig aufbereitet in der Datenbank (`web1.ways`), deshalb erscheinen sie sofort, in voller Genauigkeit und mit Farben nach Aktivität oder Tag (#208). Die Abnahme mit großen echten Datenbeständen ist offen.

## Mehr → Meine Daten

Übersicht, Filter, Importverlauf, Speicher nach Quelle, Export (GPX/CSV, Gesamtbestand oder Kartenzeitraum), Kopplung von Trackern und der Löschbereich arbeiten auf den Webkonto-Daten. Geräte koppeln: erneut anmelden, Konto ausdrücklich verknüpfen, im Tracker ab TestFlight 2.0 (354) den Code scannen oder eingeben, dann nur das eigene Gerät bestätigen. „Gerät entfernen“ widerruft den Schlüssel. Das Verbinden startet keine Aufnahme.

[Höhen aus Geländedaten](docs/ELEVATION.md)

## Lokal starten

Mit Python 3 im Projektordner `python3 -m http.server 8080 --bind 127.0.0.1 --directory dist` starten und http://localhost:8080/ öffnen. Auf anderen Geräten HTTPS verwenden. Der Browser muss IndexedDB, Web Crypto und Worker unterstützen, für die 3D-Ansichten zusätzlich WebGL 2. Lokal gibt es kein Webkonto, die App zeigt dann nur Demodaten. Für die automatisierten Kerntests mit Node 22 oder neuer `npm test` ausführen (60 Tests am 22.12.2026).

## Funktionen

1. **Import.** Dateien gehen direkt ins Webkonto. Der Upload läuft blockweise, lässt sich pausieren und nach einem Abbruch fortsetzen. Die Prüfung läuft auf dem Server weiter, auch bei geschlossenem Browser. Das Speichern stößt der offene Tab an, sonst holt man es in der Importliste nach. Gespeichert wird in Blöcken von 50.000 Punkten. Bricht der Server dabei ab, geht es beim letzten fertigen Block weiter. Exakte Duplikate erkennt er kontoweit, ähnliche Treffer bleiben erhalten. Der frühere Import in die Browserdatenbank ist abgeschaltet. Nur der Datei-Test auf der Landingpage liest JSON, ZIP und GPX noch im Browser, ohne sie hochzuladen.
2. **Karte.** MapLibre GL JS zeigt standardmäßig 30 erfasste Tage oder einen gewählten Tag. „Wann war ich hier?“ listet für eine angetippte Stelle alle Tage mit Uhrzeit und Dauer, über alle Jahre und ohne Privatzonen. „Ort suchen“ findet 82.000 Orte weltweit, eigene Orte und Koordinaten auch ohne Konto, mit Konto zusätzlich Adressen (`places.js`, [Betrieb](deploy/WEB1.md#ortssuche)). Beim Öffnen zeigt „Heute vor einem Jahr“ den gleichen Tag eines früheren Jahres als kleine 3D-Szene (`memory.js`, abschaltbar unter „Mehr“ → „Darstellung“). Alle Bedienelemente auf der Karte lassen sich einklappen. In 3D zeigen Wetter und Tageslicht den Stand von jetzt in der Kartenmitte, beim Abspielen eines Wegs den von damals (#201, #203). Ortsnamen, Grenzen und Gewässer liegen über Schatten, Radar und Warnflächen, auch auf der Satellitenkarte (#202). Fehlende Kartenteile lädt die Karte nach einer Störung selbst nach, der gewählte Weg liegt immer oben (#205). Zuletzt angesehene Kartenteile bleiben auf dem Gerät und gehen ohne Internet, abschaltbar unter Kartenstil, Abmelden löscht sie. Liegt vor Ort Schnee, wird die helle Karte weiß (#208). Ohne WebGL 2 fehlt nur die Karte, alles andere läuft. Kartenfilter für Zeitraum, Typ und Quelle sowie Trackfarben sind verfügbar. Zeitraum-Auswahl (7/30/90 Tage, 1 Jahr, Alle, eigener Zeitraum) gilt für Karte und Liste und bleibt gespeichert. Standardkarte ist „Modern“ (OpenFreeMap-Vektorkarte, nach Sonnenuntergang automatisch dunkel); im Kartenstil-Sheet (Tabs Karte, Wege, Heatmap, 3D, Wetter, jede Option mit kurzer Erklärung) auch OpenStreetMap, Sentinel-2 2016, Hybrid oder OpenTopoMap. Optionale Höhenlinien aus Terrarium-Rasterdaten ab Zoom 7 (offline gesperrt). Auf der 3D-Seite (`tour.html`) lassen sich eigene Wege und ganze Tage aus dem Webkonto direkt wählen. Die Beispieltouren dort sind fiktiv. Die Heatmap schätzt Punktzahl, Dauer oder Wege pro Zelle aus einer geräteabhängigen Stichprobe. Die Wiedergabe in der Hauptkarte folgt aufsteigenden Zeitstempeln und markiert Lücken. Ohne durchgängige Zeitstempel wird die Punktfolge simuliert. Die separate 3D-Tour folgt der Strecke.
3. **Auswertungen.** Tageswerte werden nach Eintrags-IDs zwischengespeichert und für veränderte Tage neu berechnet. Dazu kommen Verlauf über Tag, Woche, Monat oder Jahr mit Vorjahr und CSV, 3D-Kalender, 3D-Jahresring, 3D-Wochenuhr, Jahresziel, Rekorde und der Vergleich zweier Wege oder zweier mehrtägiger Reisen. Die Seite „Reisen“ (`#reisen`) erkennt Reisen mit Übernachtung und zeigt jede mit Karte, Tagen, Wetter, Fotos, Film und Video. Jede Reise lässt sich als Reisebuch (PDF, A4 oder 21 × 21 cm) speichern. Der Lebensfilm (`lifefilm.js`) zeigt alle Jahre als Lichtspuren über dem Globus, auch als Video. Buch und Film entstehen auf dem Gerät. Wrapped enthält sechs teilbare Karten und kann PNG-Bilder sowie auf unterstützten Browsern Canvas-Videos exportieren. Tagesansichten unterstützen UTC oder die Gerätezeitzone. Mehrtägige Tracks werden für die Ansicht an Tagesgrenzen geteilt; Besuche und Aktivitätsmeldungen bleiben dem Starttag zugeordnet. Google-Aktivitäten und detaillierte Pfade erhalten Vorrang für überlappende Zeitintervalle, bei teilweiser Überlappung wird die Distanz proportional zur Dauer geschätzt. Sprünge über 1.200 km/h und Lücken über fünf Minuten zählen nicht zur Trackdistanz.
4. **Tage.** Monatskalender mit Spuren, 3D-Ring über 24 Stunden, Chronik mit Lücken, Profile gekoppelt mit dem Relief, derselbe Tag in anderen Jahren, Wiedergabe, stündliche Wetterwerte am ersten Trackpunkt und Wetter am ausgewählten Kartenpunkt. JPEG-EXIF-Zuordnung per GPS bis 250 m und Zeitnähe bis 12 Stunden, soweit verfügbar. Ohne Zeitzone gilt UTC. Ohne Zeit werden nur die Punkte des gewählten Tages verglichen. Fotos ohne Treffer bleiben dort. Manuell sind auch PNG und WebP möglich, jeweils bis 20 MB. Fotos werden nur nach Dateiauswahl gelesen und verkleinert, ohne Metadaten, im Webkonto gespeichert.
5. **GPS.** Bei Standortfreigabe zeichnet die App im sichtbaren Tab auf. Sie fordert einen Screen Wake Lock an, prüft Genauigkeit, Alter und Sprünge, unterstützt Auto-Pause und speichert jeden akzeptierten Punkt zuerst im Browser. Nach dem Beenden geht die Aufnahme ins Webkonto, erst danach wird der Entwurf gelöscht. Beim Zurückkehren wird die Messung mit einem neuen Abschnitt gestartet. Nach Neustart bleibt der Entwurf pausiert. Gesperrte Displays und Hintergrundbetrieb erlauben keine verlässliche Browseraufzeichnung. Die Aufnahme benötigt Web Locks und schützt den Entwurf gegen konkurrierende Aufnahmetabs.

6. **Visualisierungen.** MapLibre-Globus mit Atmosphäre und Flug zu den eigenen Wegen (höchstens rund 40.000 Punkte); 3D-Dioramen in Liste, Player, Tagen und auf der 3D-Seite (eine gemeinsame Engine, siehe „Design und 3D“) mit Höhenprofil. Aktivitätskalender, Aktivitätsring, Kennzahlen, Animationen und Hell-/Dunkel-/Systemdesign. Bewegungsreduktion wird berücksichtigt. Online nutzt der Globus den OpenFreeMap-Stil, offline eine dunkle Kugel.
7. **Datenexport.** GPX, CSV-Statistik, GeoJSON, KML und Druckansicht für PDF. GeoJSON/KML sind nur ohne aktiven GPX-Schutz und nach Warnung verfügbar. Alle Kontodaten gibt es als JSON unter Meine Daten. Die frühere verschlüsselte Sicherung im Browser ist abgeschaltet: „Sicherung“ unter Meine Daten öffnet jetzt den Konto-Export, alte Sicherungsdateien lassen sich nicht mehr einspielen.
8. **Teilen und Gäste.** Geteilte Links öffnen als 3D-Flug mit Gelände, Höhenprofil und auf Wunsch dem Wetter des Tages. Ohne WebGL erscheint eine Zeichnung. Ohne Konto zeigt die App zwei erfundene Beispieljahre auf echten Wegen.

## Design und 3D (ab 0.6.0)

Designsystem „Gelände“ aus LH2GPX 2.0: Tokens in `dist/web.css` (Hell, Dunkel, System). `dist/ui.js` steuert Design-Umschalter, Navigation, Seitenübergänge, Zahlenanimation, Konto und die 3D-Karte.

`dist/scene3d.js` ist die einzige 3D-Engine für alle Strecken-Ansichten (Liste, Player, Tage, 3D-Seite): WebGL2-Diorama mit Erdschichten, Schatten, Höhenlinien, leuchtender Spur, Lichtsäulen, Tag/Abend/Nacht, interaktiv per Ziehen, Pinch, Mausrad und Tastatur; ohne WebGL2 ein 2D-Fallback. Szenen pausieren hinter offenen Dialogen, Vorschauen zeichnen mit höchstens ~30 Bildern/s, höchstens fünf gleichzeitige Szenen.

- **Echtes Gelände** (Standard an, „Echtes Gelände in 3D-Ansichten“ im Kartenstil): Wenn online, zeichnet die Szene zuerst ein stilisiertes Relief und tauscht es dann im selben WebGL-Kontext gegen Höhen aus Terrarium-Kacheln (Mapzen Terrain über AWS S3) für den Ausschnitt der Strecke. Ohne Netz oder bei Fehlern bleibt das stilisierte Relief. Höhen sind für die Darstellung normiert und überhöht.
- **Wetter** (Standard an, „Wetter in 3D-Ansichten“ im Kartenstil, `dist/weather3d.js`): Für Strecken mit Zeitstempel fragt die App das stündliche Wetter zur Mitte des Wegs bei Open-Meteo ab (Archiv bzw. Vorhersage bis 14 Tage, Koordinaten auf zwei Nachkommastellen gerundet) und zeigt Klar, Wolken, Nebel, Regen, Schnee oder Gewitter in der Szene mit Hinweis-Chip.
- **Atlas 2.0** (PRs #147–#167, [Stand je Paket](docs/ATLAS-2-STATUS.md)): amtliches 1-m-Gelände (DGM1) und echte Dachformen (LoD2) für ein Harz-Gebiet um Braunlage sowie Oldenburg, Wesermarsch und Ammerland (348.575 Gebäude), überall sonst das weltweite Modell und OSM-Gebäude. Dazu Schatten nach Sonnenstand (`shade.js`), Kamerafahrt mit vier Kameras und Anflug vom Globus (`camera.js`), räumliches Wetter (`wxsky.js`), Werkzeug „Höhe & Schnitt“ und Film-Export als MP4 auf dem Gerät (`playback.js`, `flight.js`).
- **Reliefs** (`relief.js`, `reliefview.js`, PR #168): fünf Oberflächen (Natur, Luftbild, Höhenstufen, Hangneigung, Papier), Meer, Flüsse und Seen aus OpenStreetMap (OpenFreeMap-Kacheln, ohne sie grob aus der Höhe geschätzt), Bergschatten, Spur nach Tempo, Höhe oder Steigung, Großansicht und Bild speichern.
- **Bühnen** (`stage3d.js`, `login3d.js`): 3D-Grafiken für „Mehr“ und das Admin-Cockpit (PRs #160, #171), Anmeldeseite mit dem echten Stilfser Joch (PR #172).
- **Kartenschalter „3D“** neigt und dreht die MapLibre-Karte; mit Online-Karte lädt er Höhenkacheln für Gelände, Schummerung, 3D-Gebäude und in Niedersachsen LGLN-Luftbilder. Die Karte startet standardmäßig in 3D (abschaltbar über den Schalter, wird gemerkt). Dazu hangfolgende Waldflächen aus OpenFreeMap-Landbedeckung (abschaltbar, nur Stufe „Alle“), Schummerung aus mehreren Richtungen und beleuchtete Fenster bei Nacht.
- **Himmel, Nacht und Radar** (PR 103): automatische Nachtkarte, Jahreszeiten-Farben, Wolkendecke, Mond mit echter Phase, Polarlicht aus dem Kp-Index (GFZ Potsdam, CC BY 4.0, Server-Abruf), Sonnenlauf im Zeitraffer, Wetterleiste in der Zeitachse und DWD-Regenradar (Open Data, Quelle: Deutscher Wetterdienst; der Browser lädt direkt von maps.dwd.de).
- **Regenradar und Wetterwarnungen** (`radar.js` #197, `warn.js` #199): Regen von jetzt mit zwei Stunden Vorhersage, Verlauf am Ort, Zugrichtung und Blitzen. Außerhalb Deutschlands zeigt es den Regen der letzten drei Stunden ohne Vorhersage (EUMETNET OPERA, CC BY 4.0, Italien nur zum Teil), verteilt über den eigenen Server (#208). Dazu amtliche Warnungen für Deutschland, Küste und Binnenseen als Flächen und als Zeile für den Ort. Deutsches Radar und Warnungen lädt der Browser direkt vom Deutschen Wetterdienst (maps.dwd.de), die Warnungen immer für ganz Deutschland, der Ort bleibt also auf dem Gerät. Nur online, keine Push-Nachricht, abschaltbar unter Kartenstil → Wetter.
- **Wetter in der 3D-Karte** (`dist/wxfx.js`, Standard an, echte Daten erst nach Wetter-Einwilligung): alle Open-Meteo-Wettercodes als Effekte über der Karte, Farbstimmung der Karte passend zum Wetter, Wetterkarte mit Windrose und Sturmhinweis, 21 Vorschau-Lagen ohne Abruf. Leistung nach Gerätestufe (`dist/tier.js`), ruhendes Bild bei reduzierter Bewegung.

- **Tagesleiste** (`dist/daybar.js`): wischbare Leiste über der Karte mit allen Tagen mit Daten, Kalendersymbol öffnet einen Monatskalender (nur Tage mit Daten wählbar).
- **Landingpage** (Gäste): ein Fenster zeigt die wirklichen Ansichten der App mit zwei erfundenen Beispieljahren (`landing-app.js`, PR #169), dazu Datei-Test ohne Hochladen. Darunter echte Karte als Bühne mit Globus-Anflug, Scroll-Kapiteln, einer Wetter-Weltreise über 9 Orte (Strecken vorberechnet in `dist/demo-world.json`, `scripts/build-demo-world.cjs`) und einer Demo-Woche auf echten Wegen (`dist/demo-week-routes.js`); jedes Kapitel mit Verfolgerkamera und eigenem Wetter, die Strecke bleibt über dem Wetter sichtbar (PR 102). Standbild bei Stufe 0 oder ohne WebGL 2. Der Publisher liefert nur feste Dateitypen aus (z. B. kein `.jpg`/`.xml`), daher `og.png` und `sitemap.txt` statt `sitemap.xml`.

## Anmeldung und Freischaltungen

**Stand 22.12.2026 (`/auth/providers` live geprüft):** Die Anmeldung läuft einheitlich über das FastAPI-Backend (`backend/app/auth_routes.py`, `auth_core.py`, `webauthn.py`, `ratelimit.py`) und PostgreSQL (Migration 025: `web1.accounts`, `web1.auth_identities`, `web1.auth_challenges`, `web1.sessions`, `web1.audit_log`). Unterstützt werden E-Mail/Passwort (`scrypt`, Anmeldung & Registrierung), Passkeys (WebAuthn ES256/RS256), Google-OIDC (PKCE S256, live aktiv) sowie Apple-OIDC (ES256-JWT + `form_post`, live aktiv). Profil, Passkeys, Sitzungen und Kontolöschung liegen unter `dist/account.html`, die Admin-Ansicht (Rollen, Kontingente, Sperren, Audit-Log ohne GPS-Daten) unter `dist/admin.html`. Die Registrierung ist offen. „Passwort vergessen“ per E-Mail ist fertig gebaut, aber ausgeschaltet, bis ein Mail-Zugang hinterlegt ist ([docs/MAIL.md](docs/MAIL.md)). Bestätigung der E-Mail-Adresse, Magic Link und TOTP fehlen. Caddy leitet `/auth/*` und `/api/v1/{account,admin}/*` direkt an `127.0.0.1:18761` weiter; `~/.config/lh2gpx-auth` ist read-only als `/run/lh2gpx-auth` im API-Container gemountet.

*Historisch (bis 19.12.2026, abgelöst durch das einheitliche DB-Kontosystem):* `deploy/auth/lh2gpx_auth.py` war der frühere eigenständige Zugangsschutz auf `127.0.0.1:8622` mit JSON-Konfiguration. Der Dienst `lh2gpx-auth` läuft auf dem Server noch, Caddy leitet aber nichts mehr dorthin.

Frühere Einrichtung des alten Dienstes auf devroeber (nicht mehr nötig):
1. `deploy/auth/lh2gpx_auth.py` nach `~/.local/lib/lh2gpx-auth/` kopieren (als sebastian, kein root).
2. `~/.config/lh2gpx-auth/config.json` nach `deploy/auth/config.example.json` anlegen, Modus 0600. Geheimnis mit `python3 lh2gpx_auth.py secret` erzeugen, Konten mit `python3 lh2gpx_auth.py adduser E-Mail [Funktion …]` anlegen (fragt das Passwort ab).
3. `deploy/auth/lh2gpx-auth.service` nach `~/.config/systemd/user/` kopieren, `systemctl --user enable --now lh2gpx-auth`.
4. `sudo bash deploy/auth/apply-caddy-auth.sh` leitet `/auth/*` an den Dienst (Backup, Validierung, Smoke-Test, Rückfall).

Google: OAuth-Client (Web) mit Weiterleitung `https://lh2gpx.devroeber.de/auth/oidc/google/callback`. Apple: Services-ID, Schlüssel (.p8), Team-ID, Rückleitung `…/auth/oidc/apple/callback`. Die frühere Liste `allowed_emails` gilt nicht mehr. Bezahlte Freischaltungen sind vorbereitet (Funktionsliste pro Konto), ein Zahlungsanbieter ist noch nicht angebunden.

## Daten und Grenzen

Standortdaten liegen im Webkonto auf dem Server. Im Browserprofil bleiben unverschlüsselt Einstellungen, eine laufende GPS-Aufnahme und mögliche Altdaten früherer Versionen. Die PIN dient dem Sichtschutz. GPX enthält keine Fotos, Privatzonen oder reinen Aktivitätsverbindungen. Beim geschützten Export werden auch Wegpunkte, Namen, Zeiten und Höhen entfernt. Liniensegmente, welche Privatzonen oder Endpunktschutzbereiche schneiden, werden getrennt. Verbleibende Positionen können weiterhin Rückschlüsse ermöglichen. Der Service Worker speichert nur die App-Dateien. Offline lassen sich eigene Spuren und ein eigenes Kartenbild nutzen. Der Host sieht technische Seitenaufrufe.

Optionale Kartendienste erhalten IP und angeforderte Kartenbereiche. Wetter fragt der eigene Server mit auf zwei Nachkommastellen gerundeten Orten bei Open-Meteo ab, deine IP-Adresse sieht Open-Meteo dabei nicht. Quellen sind [OpenStreetMap](https://www.openstreetmap.org/copyright), [OpenTopoMap](https://opentopomap.org), [EOxCloudless](https://cloudless.eox.at) von EOX IT Services GmbH mit modifizierten Copernicus Sentinel-Daten 2016 unter CC BY 4.0, [Mapzen Terrain](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) über AWS sowie [Open-Meteo](https://open-meteo.com/). Verfügbarkeit und Abdeckung hängen vom Anbieter ab. Keine Vorabdownloads ganzer Regionen. Vor größerem oder kommerziellem Betrieb Anbieterbedingungen und Kontingente prüfen.

Unterstützt werden GPX-Tracks, Routen und Wegpunkte, Google-Arrays, semanticSegments, timelineObjects, locations, ausgewählte rawSignals, Timeline-Pfade, Besuche, Aktivitäten und Takeout-ZIP mit mehreren passenden JSON-Dateien. Unbekannte Formen können ausgelassen werden. Keine Zusage für jede Google-Version. Ein Upload darf bis 1 GiB groß sein, begrenzt durch das Kontingent. Rohdaten werden in überlappende Abschnitte von maximal 5.000 Punkten geteilt. Ungefilterter GPX-Export verbindet passende Übergänge. Freier Speicher und Geräteleistung begrenzen, wie viele Strecken der Browser flüssig zeigt.

## Qualitätssicherung

npm ci; npm run check; npm test; npm run benchmark; npx playwright install chromium webkit; npm run test:browser; LH2GPX_BROWSER=webkit npm run test:browser. `test:browser` umfasst Karte, Webkonto, Start ohne Netz, Cockpit, Statistik/Tage/3D-Seite, Anmeldung und Barrierefreiheit (axe). `npm run test:layout` vergleicht die Bedienfelder der Karte in sieben festen Größen (2D und 3D) mit den Vorlagen in `tests/layout/`; nach gewollten Änderungen neue Vorlagen mit `LH2GPX_UPDATE=1` erzeugen, ansehen und einchecken. GitHub Actions führt die Prüfungen bei jedem Pull Request und auf main aus, dazu Backend-Tests mit PostGIS und Lighthouse. Jeden Montag prüft `audit.yml` die Bibliotheken gegen die Schwachstellen-Datenbank OSV. Die Browserprüfung nutzt ausschließlich synthetische Daten.

## Prüfplan

- Mit Node 22 oder neuer prüft `POINTS=2000000 node --test check.cjs` den Worker mit synthetischen Rohpunkten und Wiederaufnahme sowie Formate, Lücken, Datumsgrenze, GPS, Quellpriorität und Export.
- Im Browser mit einem separaten Testprofil pausieren, neu laden, fortsetzen, zusammenführen und GPX-Punktzahl kontrollieren. Danach dieselben Dateien erneut importieren und Duplikate prüfen.
- Vor einer Freigabe als stabile Version auf echten Mobilgeräten Speicherknappheit, GPS, Sperrbildschirm, Foto-Metadaten, Netzabbrüche und repräsentative Originalexporte testen.

## Eigener Server

Die [Betriebsanleitung](deploy/WEB1.md) beschreibt Voraussetzungen, Veröffentlichung, Tests und Rückkehr zum vorherigen Stand. Für eine lokale Vorschau ohne Konto reicht ein statischer Webserver. Der produktive Betrieb benötigt zusätzlich die API (mit Anmeldung), Datenbank und Hintergrunddienste.

## Stand und offene Punkte am 29.12.2026

Die Website läuft auf `b25fc70`, die fünf Web1-Container auf `b7979f8`, Schema 33. Dazu kommt der kleine Container für die Ortssuche, der nur bei Änderungen an `places.py` neu gestellt wird. Alle 118 ausgelieferten HTML-, CSS-, JS- und JSON-Dateien stimmen mit `main` überein. Einzelheiten im [Betriebsnachweis](deploy/WEB1.md).

Braucht Sebastian:

- **Echte Geräte.** Sebastian testet selbst auf echten Handys und meldet, was auffällt. Eine vollständige Abnahme auf iPhone, Android und einem schwachen Gerät ist nicht dokumentiert, Bildraten dort sind nicht gemessen. Auch Screenreader, Tracker-Kopplung, App-Abgleich und echte `Timeline.json`-Dateien vom Handy fehlen.
- **Prüfung mit echtem Konto.** Reisen, Reisevergleich, „Wann war ich hier?“, Ortssuche, Rückblick, Lebensfilm, Reisebuch und Importe in Blöcken wurden im Browser nur mit nachgestellten Daten oder als Gast geprüft.
- **Mail-Zugang** für „Passwort vergessen“ (Postfach beim Domain-Anbieter oder Mail-Dienst, noch nicht entschieden).

Offen im Code oder Betrieb:

- Wetterwarnungen: Die roten und violetten Stufen sind nur mit Testdaten geprüft.
- Weitere Vorschläge (N2, N3, N7–N11 und ältere) sind gesammelt, gebaut wird nur nach Auswahl. Übersicht in der [Roadmap](ROADMAP.md#statusabgleich-29122026).
- Fehler-Monitoring: Das Cockpit meldet neue Fehler, eine Benachrichtigung nach außen (Mail, Push) gibt es nicht. In den 7 Tagen bis 29.12.2026, 07:34 MEZ waren 10 Gruppen aktiv. Seit dem 28.12.2026, 17:46 MEZ kam keine Meldung dazu. Der Zeitraum ist zu kurz für eine Aussage.
- Vollständiges Staging (es gibt nur eine statische Vorschau), Magic Link, E-Mail-Bestätigung, TOTP, 7 Tage Bedenkzeit bei Kontolöschung.
- Lizenzen von Open-Meteo und Kartendiensten vor Bezahlfunktionen klären. Kein Zahlungsanbieter angebunden, keine Lizenzdatei im Repo.
- KI-Funktionen und esbuild-Bündelung sind bewusst zurückgestellt.

Betrieb:

- `main` ist geschützt: Die fünf Prüfungen `api`, `postgis`, `checks`, `lighthouse` und `mobile` müssen grün sein (für Admins nicht erzwungen). Danach geht `main` automatisch live, der Timer prüft alle 2 Minuten.
- Backend-Releases werden getrennt gebaut und aktiviert, nur vom aktuellen main-Stand. Migrationen vorher von Hand.
- Caddy-Änderungen und neue Kartenquellen in der CSP brauchen ein sudo-Skript des Betreibers (`deploy/apply-csp-*.sh`, `deploy/enable-*.sh`).
- GPS im Browser zeichnet nur im sichtbaren Tab auf. In automatisierten Browsern bleibt die Karte flach.

## Live-Modus

Der Knopf „Live“ auf der Karte zeigt die neuesten Standort-Updates. Quellen sind austauschbar (`Live.register(id,{name,note,start})`, `start` liefert eine Stopp-Funktion):

- **Dieses Gerät**: Browser-Standort, bleibt lokal.
- **LH2GPX Tracker** zeigt per SSE (serverseitig `LISTEN/NOTIFY`, Heartbeat, Wiederverbindung) die letzte freigegebene Position des Kontos. Geräteverwaltung unter Meine Daten. Empfang und App-Versand separat bestätigen. Build 354 konnte nur koppeln, Live-Versand kam mit Build 355 (Tracker-PR 55, 17.12.2026).
- **Eigener JSON-Feed** optional unter Feed-Adresse auf derselben Website. Format: `{"points":[{"lat":53.1,"lon":8.2,"time":"2026-12-17T08:00:00Z","acc":12,"speed":1.4,"device":"iPhone"}]}` oder GeoJSON mit Point-Features. Gedacht für die künftige GPS-Tracker-App oder einen Proxy vor Dawarich; der Server-Endpunkt ist noch nicht eingerichtet (am 17.12.2026 geprüft: 404 → Hinweis „Noch kein Feed eingerichtet“). Fremde Herkünfte sind gesperrt, damit Standortdaten nicht an Dritte gehen.
- **Simulation**: bewegter Punkt entlang der Beispielroute.

Unter **Meine Daten → Speicher** stehen Serverbelegung nach Quelle, Restkontingent, Tarif und Geräteplätze.

## Webkonto
Importe, Export und Löschung laufen unter Meine Daten (siehe oben). Datenbank-Migrationen 001–032 liegen im Repo, live ist Stand 32 (am 23.12.2026 per SQL geprüft). Siehe [Betrieb und Tests](docs/WEB1.md).
