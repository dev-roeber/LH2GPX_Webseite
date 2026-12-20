# LH2GPX Web 1.0 – Serverzentrierte Architektur und Roadmap

**Einordnung am 20.12.2026.** Die folgenden Abschnitte dokumentieren den damaligen Plan oder Verlauf. Für den geprüften Betrieb auf `5026836` gelten der [Betriebsnachweis](../deploy/WEB1.md), die [offenen Arbeiten](../ROADMAP.md) und die [Sync-API](SYNC-API.md). Der Tracker nutzt bereits Gerätekopplung, Live-Versand und Abgleich. Eine vollständige Geräteabnahme steht aus.

**Planungsstand aus PR #13 bis #31.** Die Kopplung und Webkonto-Importe sind inzwischen öffentlich verfügbar. Maßgeblich für den Betrieb ist die [Release-Anleitung](../deploy/WEB1.md).
**Quelle:** Produktentscheidungen und vollständiger Planungsentwurf von Sebastian im LH2GPX-Projektgespräch vom 17.12.2026. Die Webanwendung bleibt eigenständig; die native LH2GPX-Tracker-App kann später als optionaler GPS-Datenlieferant gekoppelt werden. Kanonischer Wissensstand: Obsidian Vault auf devroeber; diese Roadmap dokumentiert den abgestimmten Planungsumfang, nicht freigegebene technische Detailentscheidungen.

## 1. Bestätigte Anforderungen und Zielbild

LH2GPX wird von einer überwiegend lokalen Browseranwendung zu einer eigenständigen servergestützten Webplattform ausgebaut. Sämtliche fachlichen Berechnungen, GPS-Datenverarbeitung, Importe, Statistiken und Datenverwaltung erfolgen zukünftig auf devroeber; der Browser bedient und visualisiert.

- Gesamte fachliche Verarbeitung serverseitig.
- Dauerhafte serverseitige Speicherung ausschließlich mit Benutzerkonto.
- Gäste dürfen nur stark begrenzte temporäre Berechnungen durchführen; automatische vollständige Löschung.
- Später kostenpflichtige Pro-Funktionen und unterschiedliche Speicherpakete; Preise und endgültige Paketgrenzen offen.
- Keine Verbindung, Kopplung, Datenübernahme oder Abhängigkeit von Dawarich in LH2GPX Web; auch keine Änderung des fremden Dienstes. Unabhängige Drittanbieter-Empfänger des nativen Trackers sind davon getrennt.
- LH2GPX Web ist ein eigenständiges Produkt, keine Abhängigkeit von anderen Projekten.
- Geplante native LH2GPX-Tracker-App unter anderem per QR-Code mit einem Web-Benutzerkonto koppeln (Abschnitt 16).

**Abgrenzung:** Die folgenden Technologien, Zahlen, Dienste, Datenmodelle, HTTP-Endpunkte und Betriebsverfahren sind Vorschläge, keine aktiven Konfigurationen. Keine Freigabe zur Implementierung, Produktionsmigration, Änderung anderer Dienste oder automatischen Übertragung von Standortdaten.

## 2. Serverressourcen und Kapazitätsplanung

Historische Live-Momentaufnahme vom 17.12.2026 aus der vorherigen Planung (Server Brain Read/Shell; keine aktuelle Lastgarantie):

| Ressource | Ermittelter Wert |
|---|---|
| CPU | Intel Core i7-6700, 4 physische Kerne, 8 Threads |
| RAM | 62,57 GiB gesamt; 33,02 GiB verfügbar |
| Freier Root-Speicher | 162,78 GiB; NVMe, RAID 1, ext4 |
| Betriebssystem | Ubuntu 26.04.1 LTS |
| Container | Podman 5.7.0 vorhanden |

Grundsätzlich geeignet, aber gemeinsamer Server mit vielen bestehenden Diensten. Feste Ressourcenlimits, kontrollierte Hintergrundverarbeitung, Monitoring und Lasttests sind erforderlich. Keine verlässliche Aussage über gleichzeitige Nutzer oder garantierte Kapazitäten ohne Messungen.

## 3. Gesamtarchitektur (Zielentwurf)

```mermaid
flowchart TD
    W[Browser: UI, Karten und 3D-Rendering] --> C[Caddy / HTTPS]
    T[LH2GPX Tracker: optionale GPS-Übertragung] --> C
    C --> A[Versionierte Backend-API / Auth / Quoten]
    A --> P[(Exklusive PostgreSQL / PostGIS-Datenbank)]
    A --> Q[Persistente Auftragswarteschlange]
    Q --> I[Import-Worker]
    Q --> G[Geo-Worker]
    Q --> E[Export-Worker]
    I --> P
    G --> P
    E --> P
    A --> S[Temporärer isolierter Gastspeicher]
    A --> F[Kontobezogener Datei- und Medienspeicher]
    S --> L[Automatische Gastlöschung]
    P --> B[Verschlüsselte Backups]
    F --> B
```

Der Browser erhält autorisierte, für die angefragte Ansicht vorbereitete Daten statt kompletter Sammlungen. Temporäre Gastdaten sind vom persistenten Kontospeicher und dessen Backups getrennt. GPS-Geräte liefern ausschließlich nach Anmeldung/Kopplung und ausdrücklicher Aktivierung Daten.

## 4. Verlagerung der Funktionen

| Funktion | Ziel |
|---|---|
| JSON-, GPX- und ZIP-Verarbeitung | Server |
| Datenvalidierung | Server |
| Duplikaterkennung | Server |
| GPS-Datenbank | Server |
| Importjournal | Server |
| Wiederaufnahme abgebrochener Importe | Server |
| Streckenberechnung | Server |
| Statistik und Jahresauswertungen | Server |
| Heatmap-Berechnung | Server |
| Geografische Filter | Server |
| Erkennung von GPS-Lücken | Server |
| Aufenthaltsberechnung | Server |
| Höhenprofile | Server |
| Geländeaufbereitung | Server |
| Höhenlinienberechnung | Server |
| Wetterabfragen | Server |
| Ortsauflösung | Server |
| Kartenkachelaufbereitung | Server |
| Privatzonenberechnung | Server |
| Fotoverarbeitung und EXIF | Server |
| GPX-, CSV-, GeoJSON-, KML-, PDF-Export | Server |
| Video- und Bildexporte | Server |
| Live-Tracking-Verarbeitung | Server |
| Benutzerverwaltung | Server |
| Datensicherung | Server |
| Pro-Funktionsfreischaltung | Server |
| Speicherquoten | Server |

Im Browser verbleiben UI, Touch-/Tastatur-/Maussteuerung, GPS-Sensorzugriff (mit Berechtigung und Betriebssystemgrenzen), Darstellung vorbereiteter Karten- und 3D-Daten sowie Benutzerinteraktion. MapLibre GL JS verwendet für interaktives Rendering weiterhin WebGL/GPU am Endgerät. Optional serverseitig gerenderter 2D-Vorschaumodus für schwächere Geräte. Fachliche Berechnungen nicht parallel im Browser als zweite maßgebliche Datenquelle führen.

## 5. Gastmodus und Benutzerpakete

**Vorgeschlagene Startlimits, noch abzustimmen:**

| Gast ohne Anmeldung | Grenze / Funktion |
|---|---|
| Uploadgröße | 10 MiB |
| Entpackte Datenmenge | 50 MiB |
| GPS-Punkte je Import | 50.000 |
| Verarbeitungszeit je Auftrag | 5 Minuten |
| Gleichzeitige Aufträge | 1 |
| Ergebnisverfügbarkeit | 60 Minuten |
| Nutzung | Temporäre Analyse, Kartenansicht, begrenzter GPX-Export |
| Nicht möglich | Dauerhafte Speicherung, Hintergrundaufzeichnung, dauerhafte Fotogalerie |
| Backups | Keine Gastdaten |

Zusätzlich: Gastimporte pro Stunde begrenzen; Mehrfachsessions und automatisierten Missbrauch abwehren; absolute Sitzungsdauer unabhängig vom Verarbeitungsfortschritt (noch festzulegen); TTL und Löschung auch nach Neustart durchsetzen; sofortige manuelle Löschung anbieten; Gastdaten nur nach ausdrücklicher Bestätigung einem angemeldeten Konto zuordnen. Temporäre Dateien, Datenbankzeilen, Resultate und Caches vollständig erfassen und löschen. Gastlast gegenüber angemeldeten Anwendern nachrangig behandeln.

### Vorgeschlagene spätere Pakete

| Paket | Speicher (Vorschlag) | Funktionen (Vorschlag) |
|---|---|---|
| LH2GPX Free, kostenlos | 500 MB | Konto, grundlegende Karten/Statistiken, begrenzte Importgröße, geräteübergreifende Synchronisierung |
| LH2GPX Plus, später kostenpflichtig | 5 GB | Größere Importe, erweiterte Statistiken, 3D-Streckenlabor, GPS-Live-Tracking, erweiterte Exporte |
| LH2GPX Pro, später kostenpflichtig | 20 GB | Sehr große Standortverläufe, professionelle Auswertungen, priorisierte Hintergrundverarbeitung, erweiterte API, optional zukünftige KI |

Preise, Leistungsgrenzen, Abrechnung, Vertragslaufzeiten und endgültige Speichergrößen offen. Sämtliche Berechtigungen und Quoten serverseitig prüfen, nicht bloß Schaltflächen ausblenden. KI ist nur eine mögliche spätere Pro-Erweiterung, nicht Teil des ersten Backend-MVP.

## 6. Eigene Datenbank

Empfohlen: eigene PostgreSQL-/PostGIS-Instanz beziehungsweise exklusiv LH2GPX zugeordnete Datenbank und Rollen, unabhängig von fremden Projekten. Modellvorschlag:

| Bereich | Inhalt |
|---|---|
| users | Benutzerkonten |
| sessions | Anmeldesitzungen |
| plans | Pakete |
| subscriptions | Abonnements |
| entitlements | Funktionsberechtigungen |
| usage_quotas | Speicher- und Nutzungslimits |
| devices | Registrierte GPS-Geräte |
| gps_points | Originale GPS-Punkte |
| tracks | Strecken |
| track_segments | Streckenabschnitte |
| visits | Besuchte Orte |
| activities | Aktivitäten und Verkehrsmittel |
| import_jobs | Importaufträge |
| import_checkpoints | Wiederaufnahmepunkte |
| daily_statistics | Tagesstatistiken |
| monthly_statistics | Monatsstatistiken |
| yearly_statistics | Jahresstatistiken |
| spatial_tiles | Vorberechnete Kartendaten |
| privacy_zones | Privatzonen |
| photos | Fotometadaten |
| export_jobs | Exportaufträge |
| deletion_jobs | Löschaufträge |
| pairing_requests / device_credentials | Kurzlebige Kopplungsanfragen und widerrufbare Geräteberechtigungen (Ergänzungsvorschlag) |

Persistente Objekte eindeutig dem Nutzer zuordnen. Row-Level Security als zusätzliche Schutzschicht; Rollenprivilegien und Ausnahmen (z.B. Tabellenbesitzer, Superuser, BYPASSRLS) konsequent berücksichtigen. Autorisierung unabhängig davon auf API-Ebene erzwingen. Gastdaten getrennt temporär und von regulären Backups ausgeschlossen.

## 7. Vollständig neuer Importprozess

1. Datei(en) auswählen: Typ, Benutzerstatus und Kontingent prüfen.
2. Upload in kleinen überprüfbaren Blöcken, unterbrechbar und wiederaufnehmbar.
3. Persistente Warteschlange: Auslastung und Paketpriorität berücksichtigen.
4. Entpacken/analysieren: speicherbegrenztes Streaming statt vollständigem Laden, Dekompressionsgrenzen einhalten.
5. Normalisieren/validieren: Koordinaten, Zeitstempel, Datenformat, Höhenwerte und unplausible Messungen prüfen.
6. Duplikate erkennen: exakte Datensätze und wiederholt importierte Dateien, stabile Identitäten.
7. Importvorschau: Umfang, Zeitbereich, Fehler und erwarteter Speicherbedarf.
8. Übernahme bestätigen: kontrollierte, transaktionsgesicherte Übernahme.
9. Auswertungen vorberechnen: Karten, Heatmap, Strecken, Höhenprofile, Statistiken.
10. Abschluss: Ergebnis bereitstellen und nicht mehr benötigte temporäre Dateien entfernen.

Empfehlung: tus für fortsetzbare Uploads mit geeigneten Prüfsummen- und Ablaufmechanismen. Upload muss erst vollständig serverseitig vorliegen; danach läuft der Auftrag auch bei geschlossenem Browser weiter. Fortschritt und Fehlerzustände bleiben gespeichert; abgelaufene Worker-Leases wieder übernehmen, Checkpoints nutzen, idempotente Verarbeitung und transaktionsgesicherte Übernahme verhindern doppelte Übernahmen.

**Import-Cockpit – rein illustrative Beispieldaten, keine Messung:** Google-Maps-Zeitachse; Verarbeitung 68 %, 680.000 von 1.000.000 Punkten, 2.413 Duplikate, Phase Validierung. Reale Anzeige später aus serverseitigem Jobstatus (SSE oder Polling-Fallback).

## 8. Neue serverseitige Kartenengine

Ziel: flüssige Darstellung auch bei mehreren Millionen GPS-Punkten; keine Kapazitätszusage. Nur für aktuellen Kartenausschnitt, Zeitfilter und Zoom relevante autorisierte Geometrien senden.

| Zoom / Maßstab | Datenaufbereitung |
|---|---|
| Welt | Länder und aggregierte Dichte |
| Kontinent | Stark vereinfachte Wege |
| Land | Regionale Tracks |
| Stadt | Detaillierte Streckenabschnitte |
| Straße | Vollständige verfügbare GPS-Details im Ausschnitt |

Schematischer Detailgrad, keine gemessenen Datenmengen. PostGIS-Vector-Tiles via ST_AsMVT / ST_AsMVTGeom als Vorschlag.

- Räumliche Indizes und Zeitfilter; exakte Streckenberechnungen auf Rohdaten unabhängig von vereinfachter Darstellung.
- Cache vorberechneter Kartenbereiche; dynamische Heatmap-Kacheln, zoomabhängig vereinfachte Trackgeometrie.
- Serverseitig aufbereitete 3D-Geländedaten, vorberechnete Höhenprofile und Höhenlinien.
- Wetterdaten-Cache; optionaler 2D-Fallback ohne WebGL.
- Benutzerbezogene, strikt getrennte Karten-Caches; bei Änderungen und Löschung invalidieren.
- Externe Karten-/Wetterdienste nur nach Prüfung von Nutzungsbedingungen, Attribution, Cache- und Weitergaberechten einbinden.

## 9. Ressourcensteuerung auf devroeber

| Dienst | Empfohlenes anfängliches RAM-Limit |
|---|---:|
| Backend-API | 512 MiB |
| PostgreSQL/PostGIS | 4 GiB |
| Import-Worker | 2 GiB |
| Geo-Worker | 2 GiB |
| Export-Worker | 1 GiB |
| Temporäre Gastverarbeitung | 512 MiB |
| Gesamtrahmen | 10 GiB |

Planungsrechnung aus der historischen Momentaufnahme: 29,55 GiB nicht als verfügbar ausgewiesen; 10 GiB LH2GPX-Rahmen; rechnerische verbleibende Reserve 23,02 GiB. Keine garantierte Reservierung; zusätzlicher Betriebs-Overhead ist zu messen.

- Anfangs nur 1–2 große parallel laufende Aufträge.
- Serverlast kontinuierlich überwachen, CPU/RAM per Container/systemd begrenzen und Importgeschwindigkeit bei Bedarf automatisch drosseln.
- Neue Uploads bei knappem Festplattenspeicher ablehnen; mindestens 50 GiB freie Festplattenreserve als vorgeschlagene Untergrenze.
- Gastverarbeitung nachrangig behandeln.
- Limits aus realen Lastmessungen und tatsächlicher Speicherentwicklung ableiten und anpassen.

**Speicherplaner – Modellrechnung, keine gemessene Kapazitätsgrenze:** 100 Nutzer × 0,5 GB = 50 GB Nutzerdaten; geschätzt zusätzlich 30 % für Indizes und Backups = 65 GB Gesamtbedarf. Vorgeschlagenes anfängliches Speicherbudget 100 GB, unter Vorbehalt der tatsächlichen Datenbank-/Backup-Größe, verfügbaren Speichermenge und Freispeicherreserve. GB (dezimal) von GiB (binär) unterscheiden.

## 10. Sicherheits- und Datenschutzkonzept

- Strikte Trennung aller Benutzerkonten und Gastbereiche, verschlüsselte Übertragung, verschlüsselte Datensicherungen, Verschlüsselung gespeicherter sensibler Dateien.
- Widerrufbare Sitzungen; individuelle Geräte-API-Tokens mit minimalen Berechtigungen; keine dauerhaften Zugangsdaten im QR-Code.
- Anmelde-/Upload-Ratenlimits, sichere ZIP-/XML-Verarbeitung (u.a. Dekompressionsgrenzen und keine externen XML-Entitäten), temporäre Gastlöschung und Nutzerquoten.
- Vollständige Lösch- und Exportfunktionen, keine GPS-Koordinaten oder Zugangsdaten in gewöhnlichen Serverlogs.
- Datenbank nicht öffentlich erreichbar; sämtliche Pro-Berechtigungen backendseitig prüfen.
- Datenschutzinformationen und Nutzungsbedingungen an serverseitige Verarbeitung anpassen; Datenminimierung, Speicherbegrenzung und datenschutzfreundliche Voreinstellungen sowie Lösch-/Backup-Aufbewahrung konkretisieren. Rechtsgrundlagen und endgültige Prozesse vor Produktivfreigabe prüfen.
- Kein stiller Upload vorhandener lokaler Standortdaten; kein Tracking oder Teilen ohne ausdrückliche Aktivierung.
- Regelmäßige Zugriffstrennungs-, Missbrauchs-, Recovery-, Sicherheits- und Restore-Tests vor Produktionsfreigabe.

## 11. Empfohlener Technologie-Stack und Dienststruktur

| Vorgeschlagene Technologie | Einsatz |
|---|---|
| Python / FastAPI | Zentrale API |
| PostgreSQL | Persistente Datenhaltung |
| PostGIS | Geografische Verarbeitung |
| Podman | Isolierter Betrieb |
| systemd / Quadlet | Dienstverwaltung |
| Caddy | HTTPS / Reverse Proxy |
| MapLibre | Interaktives Rendering |
| tus | Wiederaufnehmbare Uploads |
| Server-Sent Events | Fortschrittsübertragung |
| WebSocket | Spätere Live-GPS-Aktualisierung |
| FFmpeg | Serverseitige Videoexporte |
| GitHub Actions | Tests und Build |
| Netdata | Ressourcenüberwachung |

Zunächst persistente PostgreSQL-Auftragswarteschlange (konkurrierende Worker, Sperrmechanismen, Leases/Retry); Redis ist nicht zwingend erforderlich.

Geplante logische Dienste (Namen noch nicht aktiv):

- lh2gpx-web
- lh2gpx-api
- lh2gpx-postgis
- lh2gpx-import-worker
- lh2gpx-geo-worker
- lh2gpx-export-worker
- lh2gpx-guest-cleanup
- lh2gpx-backup
- lh2gpx-monitoring

Eigenständige Dienstkonfiguration, keine gemeinsame Benutzerdatenbank mit fremden Projekten. Vorhandener Anmeldedienst ist nicht gleichbedeutend mit der geplanten API/Account- und Quotenarchitektur; Bestand und Migrationspfad separat prüfen.

## 12. API-Versionierung (Entwurf, kein verbindlicher implementierter Vertrag)

| Endpunkt | Aufgabe |
|---|---|
| /api/v1/auth/* | Anmeldung und Kontoverwaltung |
| /api/v1/guest/session | Temporäre Gastsitzung |
| /api/v1/uploads | Dateiübertragung |
| /api/v1/imports | Importverwaltung |
| /api/v1/imports/{id}/status | Importfortschritt |
| /api/v1/tracks | Strecken |
| /api/v1/points | GPS-Daten |
| /api/v1/visits | Aufenthalte |
| /api/v1/map/tiles/{z}/{x}/{y} | Kartenkacheln |
| /api/v1/heatmap | Heatmap |
| /api/v1/statistics | Statistiken |
| /api/v1/terrain | Höhendaten |
| /api/v1/weather | Wetter |
| /api/v1/photos | Fotogalerien |
| /api/v1/exports | Exportaufträge |
| /api/v1/live/ingest | GPS-Empfang |
| /api/v1/live/stream | Live-Standort |
| /api/v1/account/usage | Speicherauslastung |
| /api/v1/account/entitlements | Paketberechtigungen |
| /api/v1/account/delete | Kontolöschung |
| /api/v1/devices | Geräteverwaltung (Ergänzungsvorschlag) |
| /api/v1/devices/pairings | Kopplungsanfrage (Ergänzungsvorschlag) |
| /api/v1/devices/pairings/{id}/claim | Einmalcode einlösen (Ergänzungsvorschlag) |
| /api/v1/devices/pairings/{id}/confirm | Kopplung bestätigen (Ergänzungsvorschlag) |
| /api/v1/devices/{id}/revoke | Gerätezugang widerrufen (Ergänzungsvorschlag) |

HTTP-Methoden, Schemas, Fehlercodes, Batch-Protokoll, Token-Lebensdauer, Versionskompatibilität und Limits sind vor Implementierung gemeinsam mit dem Tracker anhand eines überprüfbaren API-Vertrags zu definieren.

## 13. Migration der bisherigen Browserdaten

1. Bestehende IndexedDB-Daten erkennen und Umfang anzeigen.
2. Für dauerhafte Speicherung Konto/Anmeldung verlangen.
3. Übertragung ausdrücklich bestätigen lassen, nicht automatisch starten.
4. Wiederaufnehmbare Batches übertragen und serverseitig validieren/deduplizieren.
5. Anzahl, Zeitraum und Prüfsummen abgleichen.
6. Erst nach erfolgreichem Abgleich Serverdaten als maßgebliche Sammlung freigeben.
7. Lokale Daten zunächst als Sicherheitskopie behalten.
8. Lokale Daten erst nach separater ausdrücklicher Bestätigung entfernen.

Keine heimliche oder automatische Übertragung bzw. Löschung. Bei Fehlern lokalen Bestand erhalten; Wiederaufnahme und Rollback testen.

## 14. Zwölf konkrete Entwicklungspakete

Aktueller Stand siehe WEB1.md; keine Teilfunktion des Ziel-Backends gilt durch diese Roadmap als fertig. Bereits vorhandene Beta-Funktionen werden erhalten und überprüfbar migriert.

| Nr. | Paket | Geplanter Umfang | Status |
|---|---|---|---|
| 1 | Backend-Grundarchitektur | FastAPI, Container, Entwicklungsumgebung, API-Versionierung, Healthchecks | Interner Teilstand |
| 2 | Datenbank und Geodaten | PostgreSQL, PostGIS, Schema, Indizes, Migrationen | Interner Teilstand |
| 3 | Konten und Gastmodus | Benutzertrennung, Sitzungen, Speicherlimits, Gastlöschung, Berechtigungen, Geräte-Kopplung und Auth-Grundlage | Interner Teilstand |
| 4 | Upload- und Importengine | Streaming, Wiederaufnahme, Warteschlange, Parser, Vorschau, Deduplizierung | Interner Teilstand |
| 5 | Datenverarbeitung | Segmentierung, Aufenthalte, Tagesgrenzen, Qualitätsprüfung | Interner Teilstand |
| 6 | Serverseitige Kartenengine | Vector Tiles, Zoomstufen, Heatmaps, Trackgeometrien, 2D-Fallback | Interner Teilstand |
| 7 | 3D, Gelände und Wetter | Höhenprofile, Terrain, Wetter, Datenaufbereitung | Interner Teilstand |
| 8 | Statistik und Auswertung | Tages-/Monats-/Jahresberichte, Filter, Wrapped | Interner Teilstand |
| 9 | Medien und Exporte | EXIF, Fotogalerien, GPX, CSV, KML, GeoJSON, PDF, Video und Bild | Interner Teilstand |
| 10 | Live-Tracking | Eigene GPS-Empfangs-API, Geräteverwaltung inkl. QR/Universal Link, Live-Streams | Interner Teilstand |
| 11 | Frontend-Migration | Gelände-Design erhalten, lokale fachliche Logik durch API-Aufrufe ersetzen | In Entwicklung |
| 12 | Produktionsreife | Datenmigration, Lasttests, Backups, Sicherheitsprüfungen, Deployment, Rollback | In Entwicklung |

Erste empfohlene Ausbaustufe: Pakete 1–4 (Backend, eigene PostgreSQL/PostGIS-Datenbank, Nutzerkonten, begrenzter Gastmodus und robuste Importengine); anschließend Datenverarbeitung, Karten, Statistiken usw. schrittweise migrieren.

## 15. Sicheres GitHub-Deployment

Der bestehende statische Publisher reicht nicht unverändert für API, Worker und Datenbankmigrationen aus.

```mermaid
flowchart TD
    A[GitHub Entwicklungsbranch] --> B[Automatisierte Tests]
    B --> C[Isolierte Staging-Umgebung]
    C --> D[Integrationstests und Datenbankprüfung]
    D --> E[Freigabe der Version]
    E --> F[Verschlüsselte Sicherung]
    F --> G[Produktives Deployment]
    G --> H{Healthchecks erfolgreich?}
    H -->|Ja| I[Neue Version aktiv]
    H -->|Nein| J[Kontrollierter Rollback]
```

- Migrationen während des Rollback-Fensters mit vorheriger Backend-Version kompatibel halten (z.B. Expand/Contract); destruktive Änderungen gesondert absichern.
- Verschlüsselte Datenbanksicherungen, regelmäßige Restore-Tests und gegebenenfalls Point-in-Time-Recovery; Aufbewahrungs-/Löschkonzept berücksichtigen.
- Bestehende produktive Web-Beta bis erfolgreicher Abnahme unverändert verfügbar halten. Keine unbeabsichtigte Änderung produktiver Daten oder fremder Dienste.

## 16. LH2GPX Tracker: QR-Kopplung (bestätigte Produktanforderung)

Die eigenständige native iOS-Tracking-App soll optional eine Verbindung zur eigenständigen Webplattform herstellen. Umsetzung in Paket 3 (Konten/Gastmodus, Kopplungsberechtigungen) und Paket 10 (Live-Tracking, Geräteverwaltung) und in der Tracker-Roadmap. Keine Dawarich-Abhängigkeit.

```mermaid
flowchart LR
    W[Web: angemeldetes Benutzerkonto] --> Q[Kurzlebiger einmaliger QR-Kopplungscode]
    Q --> T[Tracker: Scan und Bestätigung]
    T --> A[Backend: sichere Gerätezuordnung]
    A --> K[Individuelle widerrufbare Geräteberechtigung]
    K --> L[Explizit aktivierte GPS-Übertragung]
    L --> W
```

### Nutzerablauf

1. Auf der Webplattform anmelden.
2. Unter „Meine Geräte“ ein neues Gerät hinzufügen.
3. Webseite erzeugt kurzlebigen, einmalig verwendbaren QR-Code.
4. QR-Code in LH2GPX Tracker scannen und Kopplung bestätigen.
5. Backend ordnet das Gerät sicher dem Benutzerkonto zu; eigene widerrufbare Berechtigung.
6. Erst nach ausdrücklicher Aktivierung der Übertragung erscheinen GPS-Daten auf der Webseite.

Alternative Wege (geplant): direkte Kontoanmeldung in der iOS-App, manueller Kopplungscode, Universal Link über Apple Associated Domains zum Öffnen der App auf demselben iPhone, manuelle Serverkonfiguration, mehrere Geräte pro Konto. Keine automatisierte Weitergabe an fremde Empfänger. Signing-/Entitlement-Änderungen und Apple-Portal-Konfiguration gesondert abstimmen, bestehende Ressourcen erhalten.

### Geräteverwaltung

Illustrative Beispielansicht (keine tatsächlich gekoppelten Geräte): iPhone 15 Pro Max (online), Apple Watch (online), iPad (offline), jeweils LH2GPX Tracker; Schaltfläche „Gerät hinzufügen“. Tatsächliche Unterstützung der jeweiligen Gerätekonfiguration noch zu entwickeln/testen.

Geplant: individueller Gerätename, letzte Übertragung, Akkustand/GPS-Genauigkeit (sofern verfügbar), übertragene Punktzahl, Übertragungsstatus, gerätespezifische Statistiken, Geräteberechtigung widerrufen.

### Sicherheitsanforderungen und ergänzende Protokollvorschläge

- QR enthält keine dauerhaften Zugangsdaten oder GPS-Daten, nur kurzlebigen einmaligen administrierten Kopplungscode; kein Gast-Pairing.
- Code konto- und vorgangsbezogen, serverseitig atomar nur einmal einlösbar, Ablauf und Ratenlimits erzwingen; konkretes Ablaufintervall offen.
- Verbindungsziel und Zuordnung vor Bestätigung anzeigen; nur vertrauenswürdige HTTPS-Endpunkte, keine unbemerkte Kopplung oder Standortweitergabe.
- Eigene minimal berechtigte, widerrufbare Geräte-Credentials; sicherer lokaler Speicher (iOS Keychain), keine Tokens in synchronisierten Einstellungen, QR, Logs oder CloudKit.
- Offline-Puffer, Retry/Backoff und idempotente GPS-Batches; Übertragung bei widerrufenem Token abbrechen und Status anzeigen. App- und Paketlimits respektieren.
- API-Vertrag, Tokenrotation, Gerätestatus und plattformspezifische Berechtigungen gemeinsam vor Implementierung abstimmen. QR-, manuelle und Link-Kopplung auf tatsächlichen Geräten testen; Hintergrundtracking bleibt OS-abhängig.

## 17. Status, Abgrenzung und offene Freigaben

Vorangegangene Planung: Serverressourcen und damaliger Web-/Deployment-Stand über lesende Zugänge untersucht; Server Brain Control akzeptierte den Repository-Identifier nicht, Prüfung mit anderen lesenden Zugängen möglich. GitHub-Web-Beta 0.6.0-beta.5, main zum Doku-Abgleich am 17.12.2026: 891cc5c88030b5ee038885a83e24695b8ff0d93d. Der Ist-Stand bleibt im README und CHANGELOG getrennt dokumentiert. Die vorherige lokale Browser-Datenverarbeitung und statische Publishing-Architektur bestehen bis zur geplanten Migration fort. Der öffentliche Live-Feed war bei der früheren Prüfung noch nicht angebunden. Ein separater Bestandsreceiver ist nicht Teil dieser Zielarchitektur.

Keine der neuen Architekturkomponenten, Quoten, Pakete, API-Endpunkte, Migrationsschritte oder Tracker-Kopplung durch diese Dokumentation implementiert, aktiviert oder abgenommen. Keine Änderung an Produktivdiensten, Datenbanken, Standortdaten, Signing, Deployment-Konfiguration oder externen Projekten. Endgültige Limits, Preise, Zahlungsanbieter, Protokolle, Datenschutz-/Aufbewahrungskonzept, Tests und Freigabe der Produktionsmigration bleiben offen.

### Technische Referenzen zur weiteren Prüfung

- [MapLibre GL JS](https://maplibre.org/maplibre-gl-js/docs/)
- [PostgreSQL Row-Level Security](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)
- [tus Resumable Upload Protocol](https://tus.io/protocols/resumable-upload)
- [PostGIS ST_AsMVT](https://postgis.net/docs/ST_AsMVT.html) und [ST_AsMVTGeom](https://postgis.net/docs/ST_AsMVTGeom.html)
- [PostgreSQL SELECT / Sperren](https://www.postgresql.org/docs/current/sql-select.html)
- [PostgreSQL Backup and Restore](https://www.postgresql.org/docs/current/backup.html)
- [DSGVO – Verordnung (EU) 2016/679](https://eur-lex.europa.eu/eli/reg/2016/679/oj)
- [Apple: Supporting Associated Domains](https://developer.apple.com/documentation/xcode/supporting-associated-domains)
