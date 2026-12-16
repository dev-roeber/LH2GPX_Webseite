# LH2GPX_Webseite

Eigenständige statische Browser-App für Standortverläufe. Keine KI, keine Anmeldung, keine Upload-API. Referenz für die Funktionsauswahl ist LH2GPX für iOS 2.0, Commit 6284505. Die frühere Präsentation samt 3D-Tour bleibt über „Entdecken“ erreichbar.

## Lokal starten

Mit Python 3 im Projektordner `python3 -m http.server 8080 --bind 127.0.0.1 --directory dist` starten und http://localhost:8080/ öffnen. Auf anderen Geräten HTTPS verwenden. Der Browser muss IndexedDB, Web Crypto und Worker unterstützen. Für ZIP sind DecompressionStream und deflate-raw erforderlich. Für die automatisierten Kerntests mit Node 22 oder neuer `node --test check.cjs` ausführen.

## Bedienung

- Karte zeigt die letzten 30 erfassten Tage oder den gewählten Tag, Aufenthalte, Aktivitätsverbindungen, Heatmap und Wiedergabe. Eigene Tracks lassen sich lokal als 3D-Spur auf einem Raster öffnen. Die Beispielberge sind fiktiv.
- Tage bietet Textsuche, Datumsfilter, Detailkarte, ein manuell zugeordnetes Foto pro Tag und eine optionale Wetterabfrage.
- Statistik zeigt Monatswerte, Aktivitäten, Jahresfilter, Vorjahressumme und längsten Tag. Exakte gleiche Tracks werden beim Import per SHA-256 erkannt. Bei gemischten Google-Daten hat die Aktivitätsdistanz auf Tagesebene Vorrang. Durchschnittswerte über 1.200 km/h werden aus der Distanzsumme ausgeschlossen.
- Mehr enthält Importhistorie, Einheiten, Aufnahmeabstand, Auto-Pause, Sichtschutz und Privatzonen. Gespeicherte Aufnahmefragmente lassen sich nach erneutem Öffnen fortsetzen. Die GPS-Aufnahme braucht eine Freigabe und einen aktiven Tab.
- GPX 1.0/1.1 mit Tracks, Routen und Wegpunkten, Google JSON mit semanticSegments, timelineObjects, locations sowie iOS-Array. Mehrfachauswahl und ZIP mit genau einer JSON-Datei. Geprüfte Vorschau vor Zusammenführen oder Ersetzen, atomare lokale Transaktion. GPX-Export mit Vorschau für Datumsspanne, Tag oder Einzeltrack. Aktivitätsendpunkte sind keine GPS-Tracks. Schutz entfernt zusätzlich Wegpunkte, Namen, Zeiten und Höhen. Verbleibende Positionen können weiterhin Rückschlüsse ermöglichen.

## Daten und Grenzen

Die App speichert Daten unverschlüsselt in IndexedDB des jeweiligen Browserprofils und Ursprungs. Eine Sichtschutz-PIN verbirgt die Anzeige. Eine neue Domain hat einen anderen Speicher. Vor einem Wechsel Originale sichern. Fotos, Privatzonen und Aktivitätsmetadaten sind nicht Teil einer GPX-Sicherung. Der Service Worker speichert nur statische App-Dateien. Cache-Version in sw.js bei Änderungen erhöhen. Der Host sieht die technischen Seitenaufrufe. Optional gehen benötigte Kachelanfragen an OpenStreetMap und gerundete Ortsdaten für Wetter an Open-Meteo. Keine automatischen Kartendownloads. Nutzungsbedingungen der Anbieter vor größerem Betrieb prüfen.

Die Webfassung ist eine Beta. Es gibt keine native iCloud-/CloudKit-Synchronisierung, Siri-, Spotlight-, Apple-Karten-, WeatherKit- oder Fotomediathek-Integration. Die Offline-Funktion umfasst die App, lokale Strecken und optional ein eigenes Bild für einen Ausschnitt. Keine automatische Geländekachelerstellung. Keine Garantie für Aufnahme im Hintergrund. Zeitangaben und Starttag in UTC, keine Aufteilung mehrtägiger Einzeltracks. Replay nach Punktreihenfolge, ohne zeitgetreue Interpolation. Die native Import-Recovery und alle Auswertungen sind noch nicht vollständig nachgebildet. Der JSON-Worker liest stückweise, die Datensätze bleiben aber während Prüfung und Auswertung im Speicher. Technische Obergrenzen pro Datei 512 MiB JSON bzw. ZIP, 32 MiB GPX, 8 MiB für die 3D-Vorschau. Tatsächliche Grenzen hängen vom Gerät ab. Keine Freigabe für beliebig große Exporte. Eigene GPS-Aufnahme, externe Dienste und Langzeitspeicherung auf dem Zielgerät separat prüfen.

## Eigener Server

Bevorzugt eine eigene HTTPS-Subdomain für getrennten Browserspeicher verwenden. Der Zielname ist lh2gpx.devroeber.de. Bei Hosting.de einen A-Eintrag für lh2gpx auf die öffentliche IPv4 des Servers setzen. Die beim Erstellen ermittelte Adresse steht in deploy/subdomain.caddy. Kein zusätzlicher Tailscale-Zugang und kein separater App-Port sind erforderlich.

Nur den Inhalt von dist in einen neuen, für den Dienst lesbaren Release-Ordner unter /srv/lh2gpx legen. Den Link current atomar auf den geprüften Release setzen. Vorherigen Release für Rollback behalten. deploy/subdomain.caddy als zusätzlichen Site-Block in die maßgebliche Konfiguration integrieren. Die bestehende Konfiguration samt anderen Diensten erhalten. Live-Stand mit der versionierten Serverkonfiguration abgleichen, Sicherung erstellen und die zusammengeführte Konfiguration mit der installierten Caddy-Version validieren. Die laufende Instanz verwendet admin off. Aktivierung nach den Betriebsregeln des Servers durchführen. DNS, TLS-Zertifikat, HTTP-Weiterleitung und anonymen Abruf von /, /web.js und /sw.js prüfen. Bei Fehlern vorherigen Release und Konfiguration wiederherstellen. Der alternative Pfad /lh2gpx/ in deploy/path.caddy teilt den Ursprung mit anderen Diensten und ist daher zweite Wahl. Die Beispiele führen keine Änderungen am Server aus.
