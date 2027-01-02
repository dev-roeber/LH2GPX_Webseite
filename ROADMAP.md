# LH2GPX Web · Roadmap

## Statusabgleich 02.01.2027

Geprüft am 02.01.2027, 17:43 MEZ: Website 2.55.0 (`140c7ce`, Stand von `main`), Backend 2.54.0 (`2570046`), Schema 39 ([Nachweis](deploy/WEB1.md)). Die Kürzel stammen aus den Prüfungen vom 23. und 28.12. Seit dem 23.12. fertig und live:

- [x] **Ortssuche** auf der Karte, weltweit (#183)
- [x] **W1** geteilte Links als 3D-Flug mit Wetter und **W2** Beispieljahre für Gäste (#190)
- [x] **W3** Lebensfilm über alle Jahre (#192)
- [x] **W4** Rückblick „Heute vor einem Jahr“ (#188)
- [x] **N1** Reisebuch als PDF (#191)
- [x] **N4** Fehlergründe im Protokoll, **N6** Dateien aus dem Browserspeicher, **B9** wöchentliche Bibliotheksprüfung, **O2** Veröffentlichung ohne Fehlalarm (#189)
- [x] **Fehlerrunden** nach Vollanalyse, zwei Gesamtprüfungen und Ausbau (#182, #184, #186, #187, #193)
- [x] **Echte Gewässer im 3D-Relief** aus OpenStreetMap, Marsch unter 0 m bleibt Land (#195)
- [x] **Karte aufgeräumt:** keine Überlappungen, alles einklappbar, Wetter an der eigenen Position (#196)
- [x] **Regenradar** mit Vorhersage, Verlauf am Ort, Zugrichtung und Blitzen (#197)
- [x] **Amtliche Wetterwarnungen** auf der Karte (#199)
- [x] **Wetter folgt der Kartenmitte**, nach einem Ausfall sofort neuer Versuch am nächsten Ort (#201, #203)
- [x] **Orte, Grenzen und Wasser** auf allen Karten klar erkennbar (#202)
- [x] **Feinschliff der gesamten Karte:** keine erfundenen Striche und Lücken, Kartenteile laden selbst nach, Serverkacheln für große Konten bei jedem Zoom (#205, #206)
- [x] **Deploy-Timer** prüft alle 2 statt 10 Minuten (#198)
- [x] **SEO:** Sprachvarianten und Anleitungen korrigiert (#185)
- [x] **Eigene Fehlerseite** aktiv: unbekannte Adressen liefern `404.html` (seit 23.12., geprüft)

Kartenvorschläge vom 29.12., von Sebastian ausgewählt, live seit 29.12., 07:20 MEZ (#208, #209):

- [x] **K1** jeder Weg in voller Genauigkeit und mit Aktivitätsfarben, auch bei großen Konten (PR 208)
- [x] **K2** Karte beim ersten Aufruf sofort da (PR 208)
- [x] **K3** Wetterabrufe auf dem Server speichern (PR 208)
- [x] **K4** besuchte Kartenausschnitte offline (PR 208)
- [x] **K5** Regenradar außerhalb Deutschlands, kostenlos über EUMETNET OPERA, ohne Vorhersage (PR 208)
- [x] **R1 bis R5** Regenradar weltweit, Radar der USA, Niederschlagsarten, Vorhersage überall, Regen auf alten Reisen, nur kostenlose Quellen, live seit 30.12. (#240, #242)
- [x] **K6** weißer Boden, wenn vor Ort Schnee liegt (PR 208)
- [x] **K7** schnelle Fahrten ohne Messpunkt im Ausschnitt trotzdem zeigen (PR 208)

Kartenfunktionen vom 29.12., von Sebastian ausgewählt, live seit 29.12. (#218):

- [x] **F1** Vergleichsregler für Kartenstile und Jahre
- [x] **F2** Messen mit Höhenprofil
- [x] **F3** Kartenbild speichern
- [x] **F4** Steilheit auf der großen Karte
- [x] **F5** Freiflug mit Tastatur oder Gamepad
- [x] **F6** Farben für Farbsehschwäche
- [x] **F7** Wissen zum Ort (Wikipedia, Serverschritt am 29.12., 12:07 MEZ ausgeführt)
- [x] **F12** gemessen: Aufteilen des bestehenden Kartencodes bringt höchstens 0,2 s, deshalb laden nur die neuen Werkzeuge bei Bedarf

Weitere Punkte vom 29.12., live:

- [x] **14** App auf Englisch (#221)
- [x] **12** Monatsbericht in der App, **N10** GPS-Ausreißer ausblenden, **N11** Tage je Land (#217). Bericht per E-Mail erst mit Mail-Zugang
- [x] **B16** Wege an Straßen anpassen, eigener Dienst (#219)
- [x] **F9, F10** Prüfungen einmal je Stand und nebeneinander, rote main-Prüfung wird einmal gemeldet (#214, #215)
- [x] **F11** Bildvergleich der Kartenbedienung (#216), Quellenangabe auf dem Handy frei (#220)
- [x] **Feinschliff:** Handy quer, Tablet, Richtungspfeile, Globus (#212)
- [x] **SEO:** technische Fehler (#211), Konverter im Browser und ausgebaute Ratgeber (#213), **S4** englische Ratgeber und Konverter (#224)
- [x] **Fehlerprotokoll** untersucht, Karte wartet nicht mehr auf die Live-Aufzeichnung (#225), Messen bei schnellen Tipps (#223), Freiflug läuft nach einem Fehler weiter (#227)
- [x] **Neues Level, Runde 1:** Schnellsuche, bewegte Höhenlinien, feinere 3D-Reliefs (#228)
- [x] **Neues Level, Runde 2:** Reisen auf dem 3D-Globus, Wetterzeile auf der Karte, schwebender Abgleich (#229, #230), Beispieljahre beim Wechsel von der Startseite (#231)
- [x] **Neues Level, Runde 3:** Übersicht mit 3D-Jahresgebirge als Startseite, Wege in 3D ganz im Bild (#233, #234)
- [x] **Neues Level, Runde 4:** Statistik in Bereichen, Reisen-Karten mit echtem Gelände, Gebirge umschaltbar (#235, #236)
- [x] **Karte beginnt mit dem heutigen Tag**, sonst mit dem letzten Tag mit Daten (#237)
- [x] **Neues Level, Runde 5:** Ortsnamen, Gewässer und Grenzen in Reliefs, Start und Ziel an allen Wegen, Zeitspirale, Münzen, Monatsbericht in 3D, „Mehr“ in Bereichen (#238)
- [x] **Neues Level, Runde 6:** Echte Sonne und eigene Wege im Relief, Globus mit Tag, Nacht und Rundflug, Rekorde in 3D (#239)
- [x] **Wetter und Himmel in 3D:** plastische Wolken, Sterne, 72 Stunden vorspulen, ruhiger Horizont (#241, #244, #245, #249)
- [x] **Lebensfilm:** Fernreisen fehlen nie mehr, Gelände, Flugbögen, Musik, Video bleibt auf dem Gerät (#246, #250)
- [x] **Landingpage** zeigt alle Seiten der App, `check.cjs` meldet fehlende (#248)
- [x] **3D-Karte:** Bäume, Fassaden und Dächer weltweit, Luftbild wieder sichtbar (#252)
- [x] **Tempo T2 bis T4:** Höhen und Luftbilder vom eigenen Server, Wegekacheln wiederverwenden, schnellere Datenbank (#253). T1 (Jahre beim Start gleichzeitig laden), T5 (Dateien bündeln) und T6 (HTTP/3) sind nicht ausgewählt
- [x] **3D-Karte:** Wald ohne Löcher, Teiche blau, Nacht heller (#255), Silvesterfeuerwerk (#258)
- [x] **Gemeinsam mit den Apps:** Mitteilungen (#257), Streckennamen, Pausen und Ziele (#259, #261)
- [x] **Datenschutz und Auftritt:** Abschnitt zur iOS-App (#256, #262), neues Logo (#260), Text im Fenster „Dein Konto“ (#263)
- [x] **Runde 7:** ruhige 3D-Kamera zwischen Hochhäusern, Jahresbericht, Häuser und Luftbilder schneller (#264)
- [x] **Runde 8:** GPS-Zittern zählt nicht als Strecke, Pausen auf der Karte, schnellere Statistik (#265)
- [x] **Jahresanfang:** Die 3D-Seite öffnet den letzten eigenen Weg auch dann, wenn das neue Jahr noch leer ist (#266)
- [x] **App Store:** iPhone-App auf der Startseite verlinkt (#268), Datenschutztext zu iOS 2.1 (#267), englischer Radartext (#269)
- [x] **Runde 9:** Live-Modus neu gebaut, Versionen und Neuigkeiten, Karte ohne WebGL (#270)
- [x] **Kalender auf der Karte:** Tag, Monat, Jahr oder Zeitraum direkt wählen, gleiche Farbstufen in beiden Apps (#271)
- [ ] **Mitteilungen ausbauen:** Woche, Jahr, Ziele, Rekorde, Serien, Ruhezeit, neues Gerät. Von Sebastian am 02.01. weiter zurückgestellt, Serverteil mit Migration 040 vorbereitet, nicht eingespielt

Offene Vorschläge, gebaut wird nur nach Auswahl:

- [ ] **N2** gemeinsame Reise
- [x] **N3** flache Karte ohne WebGL
- [ ] **N7** Firefox in der CI
- [ ] **N8** CSV-Import
- [ ] **N9** geführter Umzug von Dawarich, OwnTracks und Overland (Dateien sind schon lesbar)

Größte offene Punkte: Abnahme mit echtem Konto und auf echten Geräten, Mail-Zugang für den Passwort-Reset, Benachrichtigung bei Fehlern außerhalb des Cockpits, vollständiges Staging.

Ein offenes Kästchen weiter unten heißt nicht, dass nichts davon existiert. Die O- und R-Pakete sind Sammelpunkte und werden erst abgehakt, wenn alle Teile gebaut und abgenommen sind.

## Statusabgleich 23.12.2026 (historisch)

Geprüft am 23.12.2026, 00:25 MEZ gegen `main` und die Live-Seite, beide `7988379`, Schema 32 ([Nachweis](deploy/WEB1.md)). Seit dem 21.12. live:

- **Atlas 2.0 A01–A10**, erste Ausbaustufe und Restpunkte (PRs #147–#159, #161–#164, #166, #167, #170). Alle zehn Pakete bleiben „teilweise“, offene Punkte im [Umsetzungsstand](docs/ATLAS-2-STATUS.md).
- **„Mehr“ und Admin-Cockpit in 3D** (#160), **Datenverkehr** im Cockpit (#171, Migration 030).
- **Statistik, Tage, 3D-Seite und Reliefs** (#168, #173), **Landingpage mit echter App** (#169), **Anmeldeseite in 3D** mit vorbereitetem Passwort-Reset (#172).
- **Reisen:** eigene Seite je Reise (#177) und Vergleich zweier mehrtägiger Reisen (#176, A06).
- **Karte:** „Wann war ich hier?“ (#179, #180).
- **Backend:** Zwischenspeicher für Jahre und Statistik (#177, Migration 031), gespeicherte Privatzonen-Markierung und Importe in Blöcken mit Wiederaufnahme (#179, Migration 032), reparierte Anmeldesperre und begrenzte Downloads (#178), Sicherungsstatus und Hinweis auf neue Fehler im Cockpit (#177, #179).
- **Fehlerkorrekturen** aus der Website-Prüfung (#175).

Damals offen: Abnahme auf echten Geräten und mit echtem Konto, Mail-Zugang für den Passwort-Reset, Freischaltung der eigenen Fehlerseite (`sudo bash deploy/enable-404.sh`), Benachrichtigung bei Fehlern außerhalb des Cockpits, vollständiges Staging.

## Statusabgleich 21.12.2026 (historisch)

Die nachfolgende Roadmap ist die ursprüngliche Planung. O01–O04 sind inzwischen teilweise umgesetzt und der Web-Anteil ist auf `acd4200` produktiv. Die aktuellen Teilfortschritte und verbleibenden Abnahmekriterien stehen in [O01–O04](docs/O01-O04.md). O05–O18 werden dadurch nicht als abgeschlossen gewertet; Priorität O vor R unverändert.

## LH2GPX – Umfassende Optimierungs- und Erweiterungsplanung (O01–O18)

**Bestätigt am 21.12.2026:** Alle 18 Optimierungspakete werden als geplante Entwicklungsarbeiten aufgenommen. **O01–O18 werden vor R01–R12 priorisiert behandelt** (ausdrückliche Nutzerentscheidung). Sie ergänzen die Release-Roadmap, ersetzen oder renummerieren weder R01–R12 noch frühere Architektur-, P0- oder Phasenpakete. Überschneidungen einmal umsetzen und in beiden Sichten nachweisen; notwendige Sicherheits-, Datenschutz-, Migrations- und Betriebsarbeiten aus R-Paketen im jeweiligen O-Paket als Voraussetzung erledigen, nicht auf später verschieben. Danach verbleibende R-Arbeiten und Release-Abnahme durchführen. Bereits implementierte Teilfunktionen und laufende Änderungen bewahren; vor jedem Paket Code, CI, API-Vertrag, Vault und gegebenenfalls Live-Stand abgleichen. Status der O-Pakete: **geplant**, keine Implementierungs-, Merge-, Deployment- oder Release-Freigabe.

Prüfgrundlage des vorangegangenen Gesamtaudits: Web `fae20c7`, iOS `53044e1`, Android `8266729`, Projektdokumentation vom 21.12.2026 einschließlich Web-PRs #123–#125. Alle folgenden Merkmale sind Ausbauziele; vorhandene Teilfunktionen nicht erneut als fehlend behandeln. Aufwand relativ, keine gemessenen Entwicklungszeiten. Beispielzahlen und Konzeptansichten sind ausdrücklich fiktiv, keine persönlichen Standortdaten, aktuellen Messwerte oder bereits belegten Ergebnisse.

### Produktziel: LH2GPX – Dein persönlicher digitaler Weltatlas

Eine zusammenhängende, hochwertige GPS-, Reise- und Standortanalyseplattform, die Wege, Reisen, Erlebnisse, Erinnerungen und Bewegungsmuster verbindet.

- Entdecken: interaktive Kartenwelt.
- Aufzeichnen: intelligentes Tracking.
- Verstehen: tiefgreifende Analysen.
- Erinnern: persönliche Reisechronik.
- Live erleben: Echtzeit-Tracking.
- Kontrollieren: Datenschutz und Datenhoheit.

### Übersicht und Zuordnung zur vorhandenen Release-Roadmap

| Paket | Bereich | Umsetzungsphase | Relativer Aufwand | Bezug zu R |
|---|---|---|---|---|
| O01 | GPS-Datenqualität | 1 · Release-kritisch | Hoch | R02, R03, R07 |
| O02 | Importzentrum 3.0 | 1 · Release-kritisch | Hoch | R02, R04, R12 |
| O03 | Synchronisierungsengine 2.0 | 1 · Höchste Priorität | Sehr hoch | R03, R08, R12 |
| O04 | Mobile GPS-Tracking-Engine 3.0 | 1 · Stabilität | Sehr hoch | R03, R06, R08 |
| O05 | Live-Tracking-Cockpit 3.0 | 2 · Kernfunktion | Hoch | R03, R06, R08 |
| O06 | Kartenengine 4.0 | 2 · Kernfunktion | Sehr hoch | R04, R05 |
| O07 | 3D-Grafik, Reliefs und Animationen | 3 · Differenzierung | Sehr hoch | R04, R05 |
| O08 | Heatmap-Engine 3.0 | 2 · Kernfunktion | Mittel | R04, R07 |
| O09 | Zeitachse und Kalender 2.0 | 2 · Kernfunktion | Mittel | R07, R10 |
| O10 | Statistikzentrum 3.0 | 2 · Kernfunktion | Hoch | R04, R07 |
| O11 | Persönliche Entdeckungen | 3 · Differenzierung | Hoch | R07 |
| O12 | Wetter und Umweltdaten | 3 · Differenzierung | Hoch | R05, R07 |
| O13 | Fotos und Erinnerungen | 3 · Differenzierung | Hoch | R03, R05, R07, R08 |
| O14 | Exportzentrum und Freigaben | 2 · Kernfunktion | Mittel | R05, R08 |
| O15 | Benutzerkonto und Datenschutz | 1 · Release-kritisch | Hoch | R01, R03, R08, R12 |
| O16 | Design und Bedienbarkeit | 4 · Produktqualität, fortlaufend | Hoch | R10 |
| O17 | Landingpage, SEO und Analytics | 4 · Reichweite | Mittel | R10, R11 |
| O18 | Serverperformance und Betrieb | 1 · Stabilität | Hoch | R04, R09, R12 |

Die Zuordnung dient der Konsolidierung; sie ändert keine bestehenden R-IDs, Abnahmekriterien oder Status.

### O01 – GPS-Datenqualität und Datenverarbeitung

Basis: globale Duplikaterkennung, GPS-Import, segmentierte Strecken, PostGIS und serverseitige Berechnungen. Eine zentrale Qualitätsengine verarbeitet Webimporte, iOS-, Android- und Live-Daten einheitlich.

- [ ] GPS-Ausreißer, unrealistische Geschwindigkeiten/Beschleunigungen, schlechte Genauigkeit, fehlerhafte Zeitstempel, GPS-Sprünge und Aufzeichnungslücken erkennen, bewerten und markieren.
- [ ] Doppelte und überlappende Aufzeichnungen zusammenführen, ohne unterschiedliche Bewegungen zu verlieren; Referenzen auf Ursprungsimporte bewahren.
- [ ] Höhenkorrektur durch geeignete Geländedaten; optionale Streckenglättung und Straßenanpassung als separate Ansicht.
- [ ] Qualitätsbewertung pro Strecke und Import; erkannten Qualitätsproblemen auf der Karte nachgehen; Originalstrecke und aufbereitete Strecke vergleichen.
- [ ] Aufenthalte und Bewegungswechsel automatisch erkennen; Herkunft aller Punkte nachvollziehbar dokumentieren.

Originaldaten nicht stillschweigend verändern oder löschen; bereinigte Ergebnisse versionsgebunden, getrennt und reproduzierbar halten. Autorisierte Löschungen und Privatzonen weiterhin durchsetzen.

### O02 – Importzentrum 3.0

Vorhandenen serverseitigen Import zum vollständigen Datenmanagementzentrum ausbauen.

- [ ] Mehrere geplante bzw. begrenzt parallele Importaufträge; zentraler Verlauf mit Datum, Quelle, Umfang und Ergebnis.
- [ ] Wiederaufnahme auch nach Serverneustart; detaillierte Importvorschau vor endgültiger Übernahme, Bestandsvergleich, herunterladbarer Qualitäts- und Fehlerbericht, automatische Freigabe nicht mehr benötigter temporärer Ressourcen.
- [ ] Einheitliche Auftragsanzeige für Web, iOS und Android: Phasen Upload, Validierung, GPS-Analyse, Deduplikation, Statistikaktualisierung und Kachelaufbereitung; Fortschritt, gültige/ungültige/doppelte Punkte, Geschwindigkeit und geschätzte Restlaufzeit.
- [ ] `imports.py`, `parser.py`, `dedup.py` und `worker.py` gezielt entwickeln: Streaming statt vollständiges Laden großer Dateien, adaptives Verarbeitungsbudget und Backpressure, begrenzte Parallelität pro Benutzer, persistente Checkpoints für Abbruch/Wiederanlauf.
- [ ] Interaktive Karten-, Live- und Statistikabfragen gegenüber Importen priorisieren; repräsentative Importtests mit 100.000, 1 Mio., 5 Mio. und 10 Mio. Punkten, inklusive Abbrüchen, Neustarts und Ressourcen-/Latenzmessungen sowie datenschutzgerecht bereitgestellten Originalformaten.

Ziel: Web, Karte, Statistik und Live-Tracking bleiben während großer Importe nutzbar. Konzeptbeispiel (fiktiv): Google-Zeitachse 2026.json, 68,4 %, 3.420.000 GPS-Punkte, 128.460 Duplikate, 24.800 Punkte/s, etwa 1 Minute Restlaufzeit; keine Leistungszusage.

### O03 – Synchronisierungsengine 2.0

Zentrale Sync-Engine zwischen lokalem GPS-Speicher beider Apps, Webanwendung und Webkonto/PostGIS; Änderungen, Versionen, Konflikte und Wiederholungen konsistent behandeln.

- [ ] W3-Entwicklungsarbeiten nach Prüfung der aktuellen Main-Änderungen konfliktarm integrieren; keine ungeprüfte Übernahme alter Branches.
- [ ] Delta-Sync statt vollständiger Bestände; persistente kontobezogene Namespaces und Warteschlangen, stabile IDs für sämtliche Übertragungen, fortsetzbare paginierte Downloads langer Strecken.
- [ ] Konflikte bei zeitgleichen Änderungen, Löschmarker und Privatzonen synchronisieren; Netzwerkwechsel ohne Neustart des gesamten Abgleichs; GPS-Daten komprimieren; separate Wiederholungslogik pro Datentyp.
- [ ] Sync-Cockpit: letzter erfolgreicher Abgleich, lokale und noch nicht gesendete Punkte, synchronisierte Strecken, ausstehende Fotos, Datenmenge/Geschwindigkeit, fehlerhafte/blockierte Aufträge und geschätzte Restlaufzeit.
- [ ] Konto-/Gerätewechsel, Bestätigung erst nach dauerhaftem Speichern, Fehler und Wiederholung abnehmen. Jede bestätigte Übertragung nachvollziehbar machen; kein unbemerkter Verlust.

### O04 – Mobile GPS-Tracking-Engine 3.0

Adaptive Profile: Energiesparend (bewegungsabhängig, größere Abstände), Alltag (ausgewogen), Spaziergang (engmaschig bei langsamer Bewegung), Sport (hohe zeitliche/räumliche Auflösung), Fahrzeug (geschwindigkeitsabhängig), Präzision (möglichst genau), Individuell (konfigurierbar). Tatsächliche Intervalle hängen von Hardware, OS und Berechtigungen ab.

- [ ] Geschwindigkeit, Beschleunigung, Richtung, Höhe, Luftdruck, GPS-Genauigkeit, Akkustand, Bewegungsart, Schritte, Temperatur/Wetter und Empfangs-/Verbindungsqualität je nach verfügbaren Sensoren/Berechtigungen erfassen; fehlende Werte nicht erfinden.
- [ ] Robuste persistente Offline-Aufzeichnung; Wiederaufnahme nach App-Neustart soweit OS-zulässig; dynamische Qualitätsfilter, Hintergrundübertragung, adaptive Energieoptimierung, Lückenerkennung, individuelle lokale Aufbewahrung.
- [ ] Unabhängige dauerhafte Versandjournale je Empfänger; bereits bestätigte Empfängeranforderungen, Aufzeichnungs-/Übertragungsmodi und Einwilligungen erhalten. Keine ungefragte Übermittlung an zusätzliche Ziele.
- [ ] iOS: vollständige Live Activities/Dynamic Island (Widget-Target integrieren), Apple-Watch-Begleitapp und eigenständiges Watch-Tracking, Home-/Sperrbildschirm-Widgets für Status und Tagesstatistik, Siri/Kurzbefehle und Control Center. CloudKit optional nach Klärung seiner Rolle gegenüber dem Webkonto; bisherige Apple-Anforderungen einschließlich CarPlay unter Freigabevorbehalt erhalten. Signing/IDs/Profile und bestehende Entitlements nicht verändern.
- [ ] Android: persistenter Tracking-Vordergrunddienst, WorkManager für geeignete Hintergrundübertragungen, Statusbenachrichtigung mit Dauer/Distanz und Start-/Stopp-Aktionen, Homescreen-Widget; Wear OS optional später.
- [ ] Reale Geräte auf Berechtigungen, Sperrbildschirm, Prozessende, Netzwechsel, Speicherdruck, Energie und 24 Stunden Offline testen; keine unbedingte 24/7-Garantie bei OS-Einschränkungen.

### O05 – Live-Tracking-Cockpit 3.0

Auf Basis der vorhandenen Schnittstellen (u. a. `tracker.py`, `live_events.py`, `live.js`).

- [ ] Mehrere Geräte in Echtzeit mit eigenen Farben und Symbolen; flüssige Positionsinterpolation als Darstellung (keine erfundenen Messpunkte), automatische Verfolgerkamera, GPS-Genauigkeitskreis, Verbindungs-/Ausfallanzeige.
- [ ] Live-Höhenprofil, Geschwindigkeitshistorie, bisherige Route, vollständiger historischer Live-Player; Distanz, Dauer, Batteriestand, Latenz/letzte Aktualisierung und Verbindungsverlauf anzeigen.
- [ ] Befristete Live-Freigaben, gerätespezifische Sichtbarkeit, freiwillige Ankunftsbenachrichtigungen, optionaler Geofence, automatische Reiseerkennung, Vollbild und 3D-Kamerafahrt entlang der aktuellen Bewegung.
- [ ] Zustimmung zur Aufzeichnung, Speicherung, Übertragung und öffentlichen Freigabe getrennt und eindeutig behandeln; Widerruf, Offline-/Reconnect und Privatzonen prüfen.

Fiktive Konzeptwerte: 84 km/h, 42,8 km, ±4 m, 78 % Akku, 38 Min. Fahrt, letzte Aktualisierung vor 2 Sek.; keine Live-Daten.

### O06 – Kartenengine 4.0

MapLibre beibehalten, solange die bestehende Architektur effizient erweiterbar ist. Kartenstile: Satellit, Topografie, 3D-Gelände, 3D-Stadt, Nacht, Wetter; bestehende Möglichkeiten erhalten und ausbauen.

- [ ] Progressive Darstellung großer Datenbestände; weitere serverseitige Vector-Tile-Layer, zoomabhängige Vereinfachung, zeit-/gerätebezogene Filter schon in Kartenabfragen, vorberechnete Geometrien für häufige Zoomstufen.
- [ ] Benachbarte Kacheln vorladen, Cache/Invalidierung optimieren, überholte Abfragen beim schnellen Verschieben abbrechen, schwächere Geräte automatisch entlasten.
- [ ] Vergleich zweier Jahre bzw. mehrerer Reisen, Split-Screen, Transparenzregler für Kartenebenen; Suche/Filter nach besuchten Orten und frei gezeichnete Gebietsauswahl.
- [ ] Karte mit Zeitachse und Höhenprofil verknüpfen; favorisierte Kartenansichten und gespeicherte Filter. Zugriff, Kontentrennung und Privatzonen bei allen Varianten sicherstellen.

### O07 – 3D-Grafik, Reliefs und Animationen

Bestehende 3D-Funktionen qualitativ ausbauen, keine wahllosen Effekte.

**Erneuter Codeabgleich 21.12.2026 gegen `main` `3213ccb` (PR #140):** Die vorhandene Karte hat Terrain, Schummerung, 3D-Gebäude, Licht, Himmel, Wetter, regionale Quellenmetadaten und Kamerapresets. PR #140 ergänzt Höhen-/Quellenstatus und direkten Perspektivenwechsel, verbindet den Terrain-Schalter mit MapLibre-Terrain und verbessert die MVT-Überlappung an Kachelgrenzen. Frische Desktop-/Mobile-Geräteabnahmen, konstante Bildraten, flächendeckende hochauflösende Gelände-/Gebäudedaten und vollständige Barrierefreiheitsabnahme sind nicht belegt; die 3D-Ausbaustufe ist nicht abgeschlossen.

**Vollständiger Karten-/Backend-Audit und priorisierte Ausbaufolge:** [docs/MAP-3D-AUDIT.md](docs/MAP-3D-AUDIT.md).

**Atlas 2.0 – Cinematic 3D Experience (erste Ausbaustufe A01–A10 umgesetzt und live seit 22.12.2026, Grenzen und offene Punkte im [Umsetzungsstand](docs/ATLAS-2-STATUS.md)):** [Detaillierte Umsetzungspakete A01–A10](docs/ATLAS-2-ROADMAP.md) erweitern O07; bestehende O-/R-Priorität bleibt unverändert.

- [ ] Terrain: hochauflösende regionale Geländemodelle (DGM1/LoD2 nach Datenverfügbarkeit), adaptive Detailstufen, realistische Beleuchtung/Geländeschatten, einstellbare Höhenüberhöhung, interaktive Querschnitte, Luftbilder plus Höhenmodelle, dynamische Höhenlinien, sichtbare Quelle/Auflösung/Abdeckung und Lizenzprüfung.
- [ ] Strecken exakt auf dem Gelände führen; animierte Richtungspfeile, geschwindigkeitsabhängige Farben, Streckenbreiten für häufig genutzte Wege, Steigungen, dynamische Kameraabstände und konfigurierbare Perspektiven, wirksamer Kollisionsschutz vor Gelände/Gebäuden.
- [ ] Automatische Kamerafahrt über jede Reise, Tag-/Nachtübergänge, Wetter zur Aufzeichnungszeit, Sonnenstand/Schattenbewegung, Einblendung besuchter Orte und animierter Statistiktafeln, interaktive Kamerazeitleiste, individuelle Kamerapositionen und gespeicherte Touren.
- [ ] 3D-Jahresrückblick: Globus mit bereisten Ländern, Flüge durch meistbesuchte Städte, monatlich animierte GPS-Strecken, 3D-Höhenreliefs schöner Touren, Rekorde/Highlights, Fotos und Erinnerungen, hochwertiger Videoexport.
- [ ] Adaptive Grafikqualität, reduzierte Bewegung und 2D-Fallback; Datenschutz, Performance und Kameraführung auf realer Hardware prüfen.

Teilstand 22.12.2026 (live, ohne Geräteabnahme):

- [x] Amtliches Gelände und Dachformen für ein Harz-Gebiet, Oldenburg, Wesermarsch und Ammerland, „Höhe & Schnitt“, Überhöhung 0–3× (#149, #151, #163, #166, #170)
- [x] Licht nach Sonnenstand, Schatten von Bergen und Gebäuden (#152, #159)
- [x] Kamerafahrt mit vier Kameras, eigenen Kamerapunkten und Anflug vom Globus (#153, #161, #164)
- [x] Räumliches Wetter mit einzelnen Schaltern (#154), Film mit Fotos und Messwerten (#156, #158)
- [x] Lebensfilm über alle Jahre als Lichtspuren auf dem Globus, als Video speicherbar (`lifefilm.js`, 28.12.2026)
- [x] Lebensfilm ausgebaut: 3D-Gelände, Flugbögen, Lichtsäulen, Fotos, Musik, eigene Auswahl der Reisen (30.12.2026)
- [x] Lebensfilm: Video wird laufend auf dem Gerät gesichert und ist nach Neuladen fortsetzbar, Sonnenaufgang, Wolken, Tag und Nacht, Laufschrift (30.12.2026)
- [x] Verlauf, 3D-Kalender und Vergleich zweier Wege (#155, #162)
- [x] Vergleich mehrtägiger Reisen (A06, #176)

### O08 – Heatmap-Engine 3.0

- [ ] Modi: GPS-Dichte (Punktzahl), Aufenthaltsdauer (Zeit), Besuchshäufigkeit (getrennte Besuche), Streckenhäufigkeit (wiederholte Wege), Geschwindigkeit, Jahresvergleich, Tageszeit, Verkehrsmittel und 3D-Hexagone (räumlich aggregierte Säulen).
- [ ] GPS-Dichte und Aufenthaltsdauer konsequent trennen; viele Punkte bedeuten nicht automatisch viele Besuche.
- [ ] Zeitraffer, Kalenderjahresvergleich, Vergleich Berufs-/Freizeitwege, Geräte-/Quellen-/Zeitfilter, einstellbare Auflösung/Intensität, zugrunde liegende Kennzahlen anzeigen.
- [ ] Serverseitige Kacheln/Aggregationen für großvolumige Modi; keine falschen Werte durch Deduplikations- oder Privatzonenfehler.

### O09 – Zeitachse und Kalender 2.0

- [ ] Stunden-, Tages-, Wochen-, Monats- und Jahresansichten; automatisch erkannte Aufenthalte und zusammenhängende Bewegungen gruppieren, falsch erkannte Verkehrsmittel bearbeiten.
- [ ] Suche nach Datum, Ort und Entfernung; Kartensprung, GPS-Lücken, Tageszusammenfassung, Höhenprofil/Wetter und chronologisch zugeordnete Fotos.
- [ ] Kalender-Farbintensität nach Entfernung, besondere Reisen, Verkehrsmittelfilter, Tagesvergleich, Monatsrekorde und Schnellnavigation zu aktivsten Tagen.
- [ ] Tagesansicht mit chronologischen Intervallen, Dauer, Aufenthalten und Distanz. Fiktives Beispiel: Samstag, 19. Dezember, 08:12–09:03 Zuhause (51 Min.), 09:03–09:28 Autofahrt (18,4 km/25 Min.), 09:28–12:15 Stadtbesuch (2 Std. 47 Min.).

### O10 – Statistikzentrum 3.0

- [ ] Entfernung (Gesamt/Durchschnitt/Rekorde), Bewegung (Dauer/Tempo/Verkehrsmittel), Höhe (Aufstieg/Abstieg/höchster Punkt), Zeit (Stunden/Tage/Wochen/Monate), Geografie (Länder/Städte/Regionen), Aufenthalte (Häufigkeit/Dauer/Wiederkehr), Reisen (Länge/Dauer/Ziele), Wetter (Temperatur/Wetterlage), GPS-Qualität (Genauigkeit/Lücken/Quellen), Geräte (Aufzeichnungen/Qualität/Sync).
- [ ] Einheitliche serverseitige Berechnung für alle drei Plattformen, wiederverwendbare Aggregate, versionierter Cache je Konto/Zeitraum/Zeitzone und erforderlichem Privatzonenkontext.
- [ ] Interaktive Diagramme mit Drill-down zur konkreten Strecke; Klick auf einen Monat öffnet zugehörige Reisen/Strecken auf der Karte.
- [ ] Betroffene Zeiträume bei Import/Löschung/Zonenänderung automatisch neu berechnen; Doppelzählungen verhindern und passende Privatzonenregeln konsequent anwenden.

Fiktives Dashboard: 24.680 km (+12,4 %), 486 Std. unterwegs (+8,2 %), 87 Städte (+19), 312 aktive Tage (+24), Diagramme monatliche Entfernung und Verkehrsmittel; keine Kontoauswertung.

### O11 – Persönliche Entdeckungen

- [ ] Bereiste Länder/Bundesländer/Städte, erstmals und häufig besuchte Orte, Lieblingsorte, schönste/häufigste Strecken, Entdeckungsradius, noch nicht erkundete umliegende Gebiete, Rekorde und automatische Reisegruppen.
- [ ] Erkundungsanteil eines definierten Gebietes, meistbesuchte Städte, Jahresvergleich, lange nicht besuchte Orte, neue Regionen und Reise mit größter Distanz. Gebietsabdeckung/Entdeckungsfortschritt nachvollziehbar anhand z. B. geeigneten Gitters oder Wegenetzes definieren.
- [ ] Automatische Tages-, Wochen-, Monats-, Jahres- und Reiseberichte.
- [ ] Langfristig optional natürliche KI-Fragen (z. B. häufigste Orte im letzten Sommer); keine ungefragte Weitergabe von Standortdaten an externe KI-Anbieter.

### O12 – Wetter und Umweltdaten

- [ ] Historisches Wetter (Sonne, Regen/Gewitter, Schnee usw.) anhand ursprünglichen Orts/Zeitpunkts: Temperatur, Niederschlag, Bewölkung, Windrichtung/-geschwindigkeit, Luftdruck, Sichtweite, Sonnenauf- und -untergang.
- [ ] Wetterverlauf entlang der Fahrt, temperaturbezogene Streckenstatistik, historische Wetterlagen, Synchronisierung der Wetterdarstellung mit dem Live-Player, höhenabhängige Angaben bei geeigneter Datenlage, Wetterchronik je Reise.
- [ ] Quelle, räumliche/zeitliche Auflösung, Einheiten und Unterschied zwischen Mess- und Modellwerten sichtbar; vorhandene Caches, Lizenz-/Datenschutzanforderungen und fehlende Werte berücksichtigen.

### O13 – Fotos und Erinnerungen

- [ ] GPS-/Zeitzuordnung aus vorhandenen Metadaten; manuelle Aufnahmeortkorrektur, Streckengalerie, räumliche Foto-Cluster, automatisch erstellte Reisealben, persönliche Notizen/Ortsbeschreibungen, Favoriten, Verbindungen zwischen Fotos/Aufenthalten/Reisen.
- [ ] Fotos in 3D-Streckenanimationen und optionalem Jahresfoto-Rückblick.
- [ ] Vorschaubilder und unterschiedliche Auflösungen, serverseitige Bildverarbeitung, Bildduplikaterkennung, Upload-Fortschritt und Wiederaufnahme, optional getrennte Originaldateien und geräteübergreifender Fotoabgleich.
- [ ] Android-Fotozuordnung zuerst korrigieren bzw. aktuellen Code darauf prüfen: fehlende Aufnahmeorte/-zeiten nicht durch ggf. unzutreffende Streckenpositionen oder aktuelle Zeit ersetzen. Unsicherheit anzeigen, Korrektur ermöglichen; Einwilligung und Privatzonen auch in EXIF/Export/Freigabe beachten.

### O14 – Exportzentrum und Freigaben

- [ ] Vorhandene Formate ausbauen bzw. neue ergänzen: GPX (Strecken/Touren), KML/KMZ (Karten), GeoJSON (Geodatenanalyse), CSV (Tabellen), MP4 (animierte 3D-Strecken), PDF (Reise-/Statistikberichte), PNG/WebP (Kartenposter/Statistiken), ZIP (vollständiges Datenarchiv).
- [ ] Einzelne Tage, Monate, Reisen oder Strecken, geografische Ausschnitte, mehrere Strecken, exakte Vorschau, serverseitige Exportwarteschlange, Wiederaufnahme fehlgeschlagener Aufträge, Fertigstellungsbenachrichtigung.
- [ ] Passwortschutz, Ablaufdatum, widerrufbare Links, individuell sichtbare Kennzahlen, einzelne Reisen/Reisealben, Standortunschärfe, optional Fotos ausblenden und öffentliche hochwertige 3D-Touren.
- [ ] Vor jeder Freigabe exakt anzeigen, was Empfänger sehen; Zugriff/Privatzonen/Cache-Invalidierung serverseitig verbindlich, veraltete Freigaben nach Zonenänderungen sperren. Bereits extern heruntergeladene Dateien sind nicht rückholbar.

### O15 – Benutzerkonto und Datenschutz

- [ ] Konto-Cockpit: E-Mail-Verifikation, Passwort-Wiederherstellung, bestätigter E-Mail-Wechsel, optional weitere Anmeldeverfahren, aktive Sitzungen, gerätespezifische Rechte, transparente Speichernutzung, vollständiger Datenexport, verständlicher Sicherheitsstatus und bestätigte Löschung.
- [ ] Privatzonen 2.0: mehrere pro Konto, Kreis-/Polygonzonen, optional zeitabhängig, visualisierte Wirkung auf Karten/Exporte/Freigaben, Schutz sensibler Start-/Endpunkte, automatische Invalidierung aller betroffenen Caches, verbindliche Synchronisierung aller Geräte.
- [ ] Kontentrennung zuerst absichern (Server und lokale Speicher). Keine Datenübernahme zwischen Konten; Privatzonen dürfen nicht über Linienverbindungen, Statistiken, veraltete Exporte oder Caches umgangen werden. Negative Tests für Konto- und Zonenwechsel.

### O16 – Design und Bedienbarkeit

Das bestehende plattformübergreifende Designsystem „Gelände“ beibehalten und professionalisieren. Zielnavigation Karte, Tage, Statistik, Live, Konto; plattformgerecht umsetzen, iOS native Apple-Controls/Liquid Glass, Android Material 3.

- [ ] Einheitliche Symbole/Begriffe, Farben/Abstände/Rundungen, flüssige Seitenübergänge, interaktive Kartenanimationen, konsistente Fortschrittsanzeigen, verständliche Fehler.
- [ ] Tablet-/iPad-/Desktop-Layouts, größere Schrift, vollständige Tastaturbedienung für Web, VoiceOver/TalkBack, alternative Darstellung bei reduzierter Bewegung.
- [ ] Individuell konfigurierbare Dashboards: heutige Entfernung, aktueller Standort (nur bei Berechtigung), letzte Reise, Jahresstatistik, aktives Gerät, Live-Tracking, Speicherverbrauch, Sync.
- [ ] Barrierefreiheit, Design und Tests von Beginn an in allen Paketen mitführen.

### O17 – Landingpage, SEO und Analytics

- [ ] Hochwertige interaktive 3D-Kartengeschichte mit durchgängigen Übergängen, Demo ohne Registrierung, Kartenstilwechsel, geeignete reale nicht-private Beispieldaten für Statistik/Heatmap, Vorher-Nachher-Vergleich Google-Takeout-Import, interaktive App-Vorschauen, mobile Darstellung und adaptive Qualität.
- [ ] Themen-Landingpages vertiefen, ausführliche Android-/iOS-Importanleitungen, Formatvergleichsseiten, Hilfecenter, Release Notes, deutsche/englische Seiten vereinheitlichen und Sitemap/Canonical automatisch prüfen.
- [ ] Bestehende GA4-Events datensparsam zu einem Conversion-Konzept ausbauen: Besuch, Demo geöffnet, Registrierung begonnen, Konto erstellt, erster Import erfolgreich, Tracking-App verbunden. Private Kontoaktivitäten und GPS-Daten strikt von Marketing-Analytics trennen; nur zulässige aggregierte Signale, kein personenbezogener Standort, Token oder Kontoidentifikator.
- [ ] Festgestellte Consent-Wiederaktivierung zuerst prüfen und beheben (Widerruf/erneute Zustimmung testen); geschützte Bereiche ohne unzulässige Analytics-Aufrufe.

Fiktiver Funnel: 1.000 Besucher, 420 Demo geöffnet, 160 Registrierung begonnen, 110 Konto erstellt, 78 erster Import erfolgreich, 34 Tracking-App verbunden. Keine aktuellen Analytics-Daten.

### O18 – Serverperformance und Infrastruktur

Vor zusätzlicher Hardware vorhandene Ressourcen gezielter nutzen und messen.

- [ ] PostgreSQL/PostGIS: Abfragepläne regelmäßig prüfen, geeignete zeitliche/räumliche Indizes, langsame Queries, häufige Statistiken vorberechnen, datenabhängige Partitionierung benchmarken, Datenbank-/Kachel-Cache und Pool optimieren, Parallelimporte begrenzen, WAL-/Backup-Volumen überwachen.
- [ ] Hintergrundverarbeitung priorisieren: Live-Tracking sehr hoch; interaktive Kartenabfragen und Sync hoch; Statistik normal; GPS-Importe und Video-/Dateiexporte Hintergrund; Cache-Aufbereitung niedrig. Konzeptionelle Rangfolge, keine festen CPU/RAM-Anteile; Fairness und begrenzte Ressourcen messen.
- [ ] Datadog-Monitoring erweitern: API-Latenzen/Fehlerquoten pro Endpoint, Importgeschwindigkeit/-Warteschlangen, aktive Geräte (aggregiert), Sync-Fehler, Kartenkachel-Antwortzeiten, DB-Abfragezeiten, Speicherentwicklung, Backup-/Restore-Status und Alarmierung bei ungewöhnlichen Abweichungen. Keine GPS-Daten oder Secrets in Telemetrie.
- [ ] Isoliertes Staging, gemeinsame Web/iOS/Android-Integrationstests, Lasttests, automatisierte Sicherheitsscans, Wiederherstellungstests, sichere Versionsmigrationen, kompatible Rollbacks, Geräte-/Browsertests, versionierte API-Verträge.

### Messbare Qualitätsziele

Vorgeschlagene Abnahmeziele, keine bereits erreichten Messwerte. Vor Ausführung Geräteklassen, Testdaten, Netzwerk, Cachezustand und Messmethodik dokumentieren.

| Bereich | Ziel |
|---|---|
| Web-Ladezeit | LCP maximal 2,5 s unter festgelegten Testbedingungen |
| Layout-Stabilität | CLS maximal 0,1 |
| Import | Belastungstest mit 10 Millionen Punkten |
| Offline-Aufzeichnung | Fehlerfreier 24-Stunden-Test unter dokumentierten OS-Bedingungen |
| Synchronisierung | Keine verlorenen bestätigten Punkte |
| Wiederholte Uploads | Keine unbeabsichtigten Duplikate |
| Kartendarstellung | Flüssig bei großen Datenbeständen und definierten Geräteklassen |
| Geräteabgleich | Identische fachliche Daten bei Web, iOS und Android, unter gleichen Filtern/Zeit-/Datenschutzregeln |
| Privatzonen | Keine unzulässigen Koordinaten in Freigaben und Exporten, auch nicht über Segmentbrücken |
| Kontentrennung | Keine Datenübernahme zwischen Konten |
| Backups | Regelmäßig nachgewiesene Wiederherstellung |
| Barrierefreiheit | WCAG 2.2 AA als Ziel für die Webanwendung |

### Verbindliche Priorität und empfohlene Reihenfolge

**O01–O18 vor R01–R12 bearbeiten.** R-Programm anschließend für verbleibende Arbeiten und Release-Abnahme; zwingende gemeinsam benötigte Voraussetzungen bereits in den O-Paketen umsetzen. Die bisherige Reihenfolge innerhalb der R-Sicht bleibt als historische Release-Planung erhalten.

1. Stabilität und Datenintegrität: O01 · O02 · O03 · O04 · O15 · O18.
2. Kernfunktionen perfektionieren: O05 · O06 · O08 · O09 · O10 · O14.
3. Alleinstellungsmerkmale: O07 · O11 · O12 · O13.
4. Produktqualität und Reichweite: O16 · O17.

Design, Barrierefreiheit und Tests laufen bereits während der ersten drei Phasen mit. Paketweise tatsächlichen Stand, Abhängigkeiten und Abnahmekriterien prüfen; keine ungemessenen Fortschrittsquoten oder festen Fertigstellungstermine.

### Größtes Produktpotenzial

1. Hervorragende interaktive 3D-Kartenwelt.
2. Außergewöhnlich leistungsfähige GPS-Importengine.
3. Zuverlässige geräteübergreifende Synchronisierung.
4. Tiefgreifende persönliche Standortstatistiken und Entdeckungen.
5. Hochwertiger interaktiver Reise- und Jahresrückblick.

Ziel ist die Entwicklung vom GPS-Tracker zu einer eigenständigen umfassenden Plattform. Die fünf Bereiche sind eine Produktbewertung, kein zusätzlicher Implementierungsauftrag.

---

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

**Erneuter Abgleich 21.12.2026 gegen `main` `f3c60ca`:** Teilumgesetzt. PR #112 ergänzte Statistik-Caching und progressive/mobile Lastbegrenzung; PR #130 brachte PostGIS-MVT, Filter, Abbruch alter Kartenabfragen, Gerätebudget, Vergleich und Ebenentransparenz. PRs #132–#134 verbesserten Sichtbarkeit und Kontrast. Offen: cache-/privatzonenbezogene Invalidierung im vollständigen Datenfluss nachweisen, verbindliche LCP/CLS/Interaktions- und Transferbudgets festlegen sowie Kalt-/Warmcache auf realen iOS-/Android-Geräten messen. Eine vollständige serverseitige Heatmap ist nicht durch die MVT-Umsetzung belegt.

- [ ] Serverseitige Vector Tiles, zoom- und ausschnittsabhängige Geometrien und Heatmaps, Zeitfilter, progressive Darstellung; Nutzer-/Filter-/Privatzonencaches sicher invalidieren.
- [ ] Statistik-Cache, weniger Neuberechnungen, adaptive Grafikqualität, WebGL-/2D-Fallback; große Konten, Netz- und Gerätebudgets messen.
- [ ] Verbindliche mobile Performance-Grenzen (LCP, CLS, TBT/Interaktion, Übertragungsgröße); Cold/Warm Cache und reale Safari-/iOS-/Android-Hardware prüfen.

### R05 – Hochwertige 3D-Kartenwelt · Produktdifferenzierung

**Erneuter Abgleich 21.12.2026 gegen `main` `3213ccb`:** Teilumgesetzt. O07/PRs #117 und #131 ergänzten regionale Gelände-/LoD2-Erkennung, Kollisionsschutz, Gelände-/Höhenlinien, Steigungsprofil, Presets und adaptive Grafiksteuerung. Globus, Wetter, Kameraflug und 3D-Streckenlabor sind vorhanden. PR #140 ergänzt Höhen-/Quellenstatus und direkte Kamerasteuerung und korrigiert Terrain-Schalter, kontogebundene MVT-ETags mit vollständigem Zeitbereich und Puffer an MVT-Kachelgrenzen. Offen: reale Abdeckungs- und Lizenzprüfung der Quelldaten, Hardwareabnahme für Gelände/Kollisionen, reduzierte Bewegung über alle Szenen sowie Export und Jahresrückblick. Keine Aussage über flächendeckende DGM1-/LoD2-Abdeckung.

**Nachtrag 22.12.2026:** DGM1 und LoD2 sind für vier Gebiete mit Quelle und Lizenz (LGLN, CC BY 4.0) live (#149, #151, #166), eine gemeinsame Regel für reduzierte Bewegung gilt auf allen Seiten (#148), der Film-Export ist ausgebaut (#156, #158). Offen bleibt die Hardwareabnahme.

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

**Erneuter Abgleich 21.12.2026 gegen `main` `f3c60ca`:** Teilumgesetzt. Admin-Cockpit zeigt Konten, Sitzungen, Fehler, DB-Migration, Im-/Exporte, Speicher und Laufzeit; PR #116 ergänzt Zero-PII-APM mit Datadog-Transport, PR #118 Analytics mit Einwilligung. PR #135 ergänzt direkte DB-Antwortzeit, Verbindungszahl und 1-Minuten-Serverlast. Offen bleiben Alarmierung und Fehler-/Latenz-Trends im Cockpit, Backup-/Release-Zustand sowie die getrennte Diagnose des älteren SQLite-Sicherungsdienstes. DB-Antwortzeit ist ein punktueller Stichprobenwert, keine Latenzverteilung.

- [ ] API-Latenzen/Fehlerquoten, CPU/RAM/Speicher, Datenbankzustand, Import-/Export-Queues, Live-Verbindungen, Sync-Fehler, Backups, Release-Versionen, Fehlergruppierung und Alarmierung.
- [x] Admin-Cockpit und „Mehr“ neu gestaltet: 3D-Grafiken, Ampel, Verlauf, Befehle, Filter, Daten-Check (22.12.2026, `dist/stage3d.js`, `dist/settings.js`) (#160)
- [x] Admin-Cockpit: Datenverkehr der Webseite live, je Tag, Monat und im Kalender, nur Summen ohne Personenbezug (22.12.2026, `backend/app/traffic.py`, `dist/admin-traffic.js`; Messung live seit 21 Uhr MEZ) (#171)
- [ ] Bestehendes Admin-Cockpit gezielt erweitern; Netdata/Datadog datensparsam anbinden und sensible Daten/Koordinaten ausschließen.
- [ ] Älteren SQLite-Sicherungsdienst (`quick_check`-Fehler im Audit) getrennt vom erfolgreichen Web1-Backup/PITR diagnostizieren; Relevanz, Recovery und Alarmierung klären.

### R10 – Einheitliches Design und Bedienbarkeit · Produktqualität

**Erneuter Abgleich 21.12.2026 gegen `main` `f3c60ca`:** Teilumgesetzt. Gemeinsame Tokens/Komponenten, Hell-/Dunkelmodus, reduzierte Bewegung, responsive Admin-Ansicht, 320-px-Login-Fix, lokalisierte API-Fehler und interaktive 3D-Tour sind vorhanden. PR #135 ergänzt eine gemeinsame kurze Hover-/Press-Rückmeldung und auf Mobile die animierte Beispiel-Tourkarte; deren hochfrequente Zahlenansagen für Screenreader sind abgeschaltet. PR #136 versetzt die Kartenattribution auf Mobile an den unteren Bühnenrand und ist auf Web1 live. PR #138 behält Hover-Schatten und Press-Farbfeedback bei und vermeidet geometrische Button-Bewegung; Main-WebKit-Smokes sind grün. Offen: größerer Text, vollständige Tastatur-/Screenreader-Prüfung aller Kernabläufe sowie eingeloggte Browser- und reale Geräteabnahme. Die vorhandenen synthetischen Browser-Checks ersetzen diese Abnahme nicht.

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

Historischer Stand vom 20.12.2026 (10:52 MEZ, `61ed0bb`), aktueller Abgleich ganz oben. [Betrieb und Tests](deploy/WEB1.md) · [Änderungen](CHANGELOG.md). Abgehakte Funktionen können weiterhin offene Abnahmepunkte haben.

### Entwicklungsstand auf `fix/lh2-20261220-w2` vom 20.12.2026

Diese Punkte beschreiben den Branch vor Merge und Freigabe. Der oben genannte Betriebsstand bleibt getrennt.

- [x] Identische Kreise im Web und Geräteabgleich je Konto zusammenführen. Ein wiederholter Aufruf verwendet die bestehende ID.
- [x] Migration 024 für die räumliche Prüfung von Privatzonen, mit Regressionstests am Äquator und Datumswechselmeridian.
- [x] Live-Abfrage auf letzte Sequenz je Strecke umgestellt. Punkte gebündelt einfügen, NDJSON bei passendem Accept-Encoding komprimieren.
- [x] Einstellungen je Schlüssel in Reihenfolge speichern, vorübergehende Fehler einmal wiederholen und Misserfolg anzeigen.
- [x] Migration 024 produktiv (live ist Schema 33, 29.12.2026)
- [ ] Auf Geräten ältere Caches nach Zonenänderungen kontrollieren.
- [ ] Datenvolumen, Laufzeit und Speicher großer Konten nach dem Update erneut messen.
- [ ] Reale Timeline-Dateien von Android und iOS sowie die Gerätekopplung mit Live-Versand, Widerruf, Offline-Abgleich und Privatzonen abnehmen.
- [ ] Fehlerberichte auswerten und Alarmierung festlegen. Erfassung und Hinweis im Cockpit (#177) sind vorhanden, eine Benachrichtigung nach außen fehlt.

Die Detailplanung unten enthält Überschneidungen bei Kamera und Dächern. Die vorhandene statische Vorschau deckt die geplante Vorabprüfung vor `main` nur teilweise ab. Bestehende Geräteverwaltung, Einstellungen, Export und Kontolimits sind Teilfunktionen der geplanten Kontoverwaltung. Die öffentliche Anbieterabfrage meldete damals Passwortanmeldung und keine externen Anbieter, Branch-Schutz war deaktiviert. Beides ist überholt: Google und Apple sind aktiv, `main` ist geschützt.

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
- [x] Branch-Schutz für main (main deployt automatisch): fünf Pflichtprüfungen, für Admins nicht erzwungen (geprüft 22.12.2026)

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
- [x] Kopplung, die von selbst weitergeht, mit Prüfzahl, Ablehnen und neuer Geräteansicht (Website 2.56.0)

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
- [x] Landingpage: zwei Kapitel mehr, bedienbar, gemeinsamer Kameramotor (#157, #164), echte App im Fenster und Datei-Test (#169)
- [ ] Kameraschutz (`camguard.js`, live in App und Landingpage) auf realen Geräten abnehmen.
- [ ] LCP < 2,5 s mobil im echten Gerät bestätigen (Lighthouse-CI läuft)

## Phase 3 · 3D und Animation
- [x] Animierte Wiedergabe als Kometenschweif (MapLibre `line-gradient`, liegt auf dem Gelände; statt deck.gl `TripsLayer`, spart ~300 kB), Farbe nach Tempo/Höhe wie bisher (PR 85)
- [x] Realistische Karte Teil 1: LGLN DOP20-Luftbilder (WMS, CC BY 4.0, „LGLN (Jahr)“) im 3D-Modus in Niedersachsen, weltweit OpenFreeMap-Gebäude (PR 88; CSP: `sudo bash deploy/apply-csp-lgln.sh`)
- [x] Regionales DGM1 und LoD2 mit echten Daten: Harz-Pilot, Oldenburg, Wesermarsch und Ammerland (#149, #151, #166). [Quellen, Werkzeuge und Grenzen](docs/REGIONAL-3D.md)
- [ ] Gelände und Dächer auf echten Geräten abnehmen
- [x] Himmel, Nebel, Schummerung (Karte nach Sonnenstand, jetzt auch Demo/Landing/Freigaben-Karte) (PR 85)
- [x] Globus (`atlas.js`) als MapLibre-Globus mit Atmosphäre und Flug zu den Wegen (PR 85)
- [x] Kamera-Flüge über Touren (Knopf „Flug“ in der Zeitachse), Video-Export als MP4 (WebCodecs + mediabunny, Namensnennung im Bild) (PR 85)
- [x] Jahresrückblick als 3D-Story: „Jahr in 3D“ in der Statistik (Globus → Hexsäulen-Heatmap → längste Tour pro Monat mit Kometenschweif → Abschluss), Privatzonen ausgeblendet, MP4-Export (PR 89). Offen: Höhenprofil als 3D-Band im Rückblick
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
- [x] Anmeldeseite in 3D (`login3d.js`, Stilfser Joch), Passkey-Vorschlag im E-Mail-Feld und Passkey-Angebot nach der Registrierung (#172)
- [ ] Passwort zurücksetzen per E-Mail: Code live, aber ausgeschaltet (`password_reset.py`, `mail.py`, Anmeldeseite) (#172), wartet auf den Mail-Zugang. Einrichtung: `docs/MAIL.md`
- [ ] Magic Link, optional TOTP, E-Mail bestätigen, E-Mail-Wechsel per Bestätigungslink, Hinweis bei neuem Gerät (SMTP)
- [x] Profil und Einstellungen (Anzeigename, E-Mail, Passwortwechsel, Verknüpfung mit App-Einstellungen & Privatzonen unter `account.html` / `#mehr`)
- [x] Sitzungen und Geräte: Liste aktiver Sitzungen mit Browser & gekürztem IP-Hinweis (`/24`/`/48`), einzeln oder alle anderen abmelden (30-Tage-DB-Sitzung in `__Host-web1`)
- [x] Mehrere Anmeldewege verknüpfen und trennen (Passkey, Passwort, Google, Apple; letzter Anmeldeweg geschützt)
- [x] Kontoseite (`account.html`) mit JSON-Export, sofortiger Kontolöschung, Speicher und Kontingent; offen: 7 Tage Bedenkzeit vor endgültiger Löschung
- [x] Admin-Ansicht (`admin.html`): Nutzerliste, Suche, Speicher, Rolle (`user`/`admin`), Sperren/Entsperren, dynamische Kontingente (`quota_bytes`), Audit-Log (ohne Standortdaten); offen: Einladungs-Links
- [x] Rate-Limits pro Konto und IP (`ratelimit.py`), exponentielle Sperre nach Fehlversuchen, Datenschutzerklärung (`dist/datenschutz.html`) angepasst
- [ ] Später: Tarife und Bezahlung
