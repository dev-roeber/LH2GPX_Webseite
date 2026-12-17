# Änderungen

## Weltweite Höhendaten · 17.12.2026

Erweiterung der bestehenden Europakacheln mit festem Katalog, Prüfsummen, Wiederaufnahme und Abschlussprüfung.

## P12 in Entwicklung

Staging, verschlüsselter Dump, isolierter Wiederherstellungstest und Readiness-Messung.

## P11 in Entwicklung

Karten-Zeitachse, Konto, Geräte, Webstrecken und Serverimport über Mehr.

## P10 in Entwicklung

Kopplung, widerrufbare Gerätesitzungen, Live-Empfang und SSE.

## P9 in Entwicklung

Foto- und Export-API, Offline-Höhenmodell, getrennte Schätzwerte.

## P8 in Entwicklung

Statistiken und Jahresrückblick. Details in docs/WEB1.md.

## P7 in Entwicklung

Gelände, Höhenprofil und Wetter. Details in docs/WEB1.md.

## P6 in Entwicklung

PostGIS Vector Tiles und Heatmap. Details in docs/WEB1.md.

## P5 in Entwicklung

GPS-Auswertung und Privatzonen. Details in docs/WEB1.md.

## P4 intern produktiver Teilstand

Uploadjournal, Vorschau, Import-Worker und Gastanalyse. Keine öffentliche Bereitstellung.

## P3 intern produktiv

Explizite Login-Verknüpfung, Sitzungen, Gastlimits, Kontingent, Geräte-Grundlage. P2 intern produktiv ab 3a8540a.

## P2 in Entwicklung

Eigenständiges PostGIS-Schema und Isolationstests. P1 intern produktiv ab edfb124.

## In Entwicklung – Web 1.0

P1 ergänzt eine isolierte FastAPI mit Betriebsprüfungen, Container, Quadlet und eigener CI. dist bleibt unverändert.

## Geplant – LH2GPX Web 1.0 (17.12.2026)

- Dokumentierter Architekturwechsel: komplette fachliche Datenverarbeitung auf devroeber; dauerhafte Datenhaltung ausschließlich mit Benutzerkonto, streng begrenzte automatisch gelöschte Gastdaten; spätere Speicher-/Pro-Pakete.
- Eigenständige PostgreSQL/PostGIS-, API-, Import-, Karten-, Statistik- und Exportarchitektur sowie optionaler nativer Tracker mit QR-Gerätekopplung; Dawarich ausgeschlossen. Die zwölf Entwicklungspakete, Migrations-, Sicherheits- und Betriebsplanung stehen in [docs/SERVER-ARCHITECTURE-ROADMAP.md](docs/SERVER-ARCHITECTURE-ROADMAP.md).
- Ausschließlich Planung und Dokumentation; keine neue Funktion, keine Änderung am produktiven Release. Die nachfolgenden Beta-Einträge dokumentieren den jeweiligen historischen Stand.

## 0.6.0-beta.5 (seit 17.12.2026 live)
- 3D-Streckenlabor neu im Gelände-Design und in die Seite integriert: eigener „3D“-Tab in der Navigation, gleicher Kopf wie die App, Seitenkarte mit Kennzahlen und Stopps, Player mit Höhenprofil, Vollbild.
- Eine gemeinsame 3D-Engine für alle 3D-Ansichten (Liste, Player, Labor), interaktiv per Ziehen, Pinch, Mausrad und Tastatur.
- Echtes Gelände: 3D-Ansichten laden, wenn online, Höhendaten (Terrarium-Kacheln über AWS) passend zum Standort; ohne Netz bleibt das stilisierte Relief. Abschaltbar unter Kartenstil.
- Wetter in 3D: Für Strecken mit Zeitstempel wird das Wetter zur Mitte des Wegs (Open-Meteo, gerundete Koordinaten) als Regen, Schnee, Nebel, Wolken oder Gewitter dargestellt, mit Hinweis-Chip. Abschaltbar unter Kartenstil.
- Mobil deutlich größere Karte, kompakterer Player; Zeitraum-Leiste zeigt auf Touchgeräten nicht mehr zwei aktive Knöpfe.
- „Mehr“: kurze Erklärung unter jeder Option, deutsche Auswahlwerte (Hell/Dunkel/Wie Gerät, Ortszeit), Importverlauf mit einzeiligem Datum.
- Echtes Gelände wird im selben WebGL-Kontext getauscht statt in einer zweiten Canvas (verhinderte in Safari/WebKit den Verlust der Hauptkarte durch das Kontextlimit).
- 3D-Szenen pausieren hinter offenen Dialogen und zeichnen Vorschauen mit höchstens ~30 Bildern/s (Import wurde sonst ausgebremst); Live-Anzeige baut ihre Knöpfe nicht mehr bei jedem Update neu.

## 0.6.0-beta.4 (seit 17.12.2026 live, zusammen mit beta.5)
- 3D-Streckenlabor: Die aus dem Player übergebene eigene Strecke bleibt erhalten. Neuladen oder späteres Öffnen von `tour.html?track=local` zeigt weiter „Meine Tour“ statt der Beispielroute (vorher nach einmaligem Lesen gelöscht und nur 60 s gültig). „Vergessen“ löscht sie. Kopf mit LH2GPX-Marke.

## 0.6.0-beta.3 (seit 17.12.2026 live)
- Live-Modus: „Live“-Knopf auf der Karte zeigt die neuesten Standort-Updates mit pulsierendem Punkt, Spur der letzten 600 Positionen und Anzeige (Stand, Tempo, Genauigkeit, Punkte), Folgen ein/aus.
- Austauschbare Quellen über `Live.register`: dieses Gerät (Browser-Standort), Server-Feed (nur gleiche Herkunft, Standard `live/latest.json`, alle 15 s; damals vorgesehen für GPS-Tracker-App oder Dawarich-Proxy; Dawarich-Vorschlag seit 17.12.2026 durch bestätigte eigenständige Webarchitektur überholt), Simulation.

## 0.6.0-beta.2 (seit 17.12.2026 live)
- 3D-Relief auf iPhone repariert: Shader ohne undefiniertes GLSL-Verhalten (schwarze Fläche auf Apple-GPUs), eigene Vertex-Arrays, Aufräumen entfernter Szenen, Kontextverlust abgefangen, höchstens vier aktive WebGL-Kontexte.
- Neues Diorama: schwebender Geländeblock mit Erdschichten, Bodenschatten, Höhenlinien und Raster, leuchtende Spur mit Lichthof, Lichtsäulen an Start und Ziel, Schwebeteilchen, Kamera-Einflug, per Ziehen drehbar.
- Zeitraum-Auswahl für Karte und Liste: 7/30/90 Tage, 1 Jahr, Alle, eigener Zeitraum mit Von/Bis und Jahresauswahl; Auswahl bleibt gespeichert.
- Liste: deutsche Bezeichnungen für Aktivitäten und Orte (Zu Fuß, Auto, Zuhause, Aufenthalt …), passende Symbole, Zeitspannen statt Startzeit, Tagesköpfe, Aufenthaltsdauer, Zeitachsenpfade unter 20 m ausgeblendet (auf der Karte sichtbar). Tage-Liste mit Routen-Silhouette.
- Zeiten standardmäßig in Gerätezeit (einmalige Umstellung bestehender Einstellungen; UTC bleibt unter „Mehr“ wählbar).
- Kartenstil-Sheet: Vorschaukarten mit aktivem Haken, Schalter für Höhenlinien (offline gesperrt), Heatmap-Gewichtung als Segmente, Datenschutzhinweis gebündelt.
- Eigene Checkboxen und Schalter, ruhiger Fokusrahmen (Sheet fokussiert sich selbst statt des Schließen-Knopfs), Tab-Leiste verdeckt den letzten Listeneintrag nicht mehr.

## 0.6.0-beta.1 (seit 17.12.2026 live)
- Komplettes Redesign nach dem Designsystem „Gelände“ aus LH2GPX 2.0 (iOS): neue Farb-/Typo-Tokens für Hell und Dunkel, deckende Kartenbedienung, Glas-Navigation (mobil schwebende Tab-Leiste), Konto-, Theme- und Sichtschutz-Knöpfe im Kopf.
- 3D: WebGL-Reliefs der eigenen Strecken (Einstieg, Seitenleiste, Tagesansicht, Wrapped) mit animierter Streckenspur; echte 3D-Karte mit Neigung, Drehung, Gelände (Terrarium/AWS) und Schummerung per „3D“-Schalter; bisheriger Globus heißt „Globus“.
- Bewegung: Seitenwechsel per View Transitions, Zahlen zählen hoch, gestaffelte Listen und Diagramme, Licht auf Karten. Reduzierte Bewegung und die Einstellung „Kartenanimationen“ schalten alles ab.
- Mobile Karte: Höhenprofil/Zeitachse im Dark Mode sichtbar (Fortschritt markiert), Attribution klappt ein und weicht dem Player aus, Standort/Aufnahme in rechter Spalte, Einpassen misst die Bedienelemente, „–“ statt „0 m“ ohne Höhendaten, Player-Uhrzeit in Gerätezeit, Tab-Leiste im Dark Mode korrekt.
- Anmeldung: neue Login-Seite (E-Mail und Passwort; Google und Apple vorbereitet) und eigenständiger Anmeldedienst `deploy/auth` mit Freischaltungen pro Konto. Basisfunktionen bleiben ohne Konto frei. Noch nicht auf dem Server eingerichtet.

## 0.5.1-beta.1 (Beta, seit 16.12.2026 live auf lh2gpx.devroeber.de)
- Dokumentation: geprüfter Betriebsstand und am Code geprüfte offene Punkte im README ergänzt; keine Änderung an `dist/`.
- WebKit-Import: Originaldateien werden vor der Prüfung in 4-MiB-Binärblöcken gespeichert, damit File-Objekte die Datenbank nicht blockieren.
- Importabschluss: sofort sichtbarer Status, gebündelte IndexedDB-Operationen, transaktionsinterne Journalprüfung, Wiederholung bei Tab-Sperre, Rückabwicklung bei Fehlern.
- Intervallindex, räumlicher Aufenthaltsindex, inkrementelle GPS-Linien, GPU-Reliefmesh mit CPU-Fallback, Wrapped als PNG und browserabhängiges Video.
- Deployment-Vorlagen auf tatsächliches Webroot /var/www/lh2gpx korrigiert; CI-geprüfter atomarer Server-Publisher mit Rollback und Timer, seit 16.12.2026 auf devroeber in Betrieb.

## 0.5.0-beta.1 (Beta, 16.12.2026 von 19:23 bis 20:10 MEZ live auf lh2gpx.devroeber.de)
- Eigenständige Weboberfläche: alte native Produktpräsentation samt Werbung entfernt; 3D-Streckenlabor als separate Seite, historische Links leiten weiter.
- WebGL-Globus, animierte Statistikvisualisierungen, Kalender, Aktivitätsdiagramm, Dark Mode, Kartenfilter.
- Strengere JSON-Validierung, Privatzonen-Segmentprüfung, Zeitintervall-Quellpriorität, Tagesgrenzen, GPS-Web-Lock.
- Sammlungssicherung und Wiederherstellung, optional verschlüsselt, weitere Exportformate.
- Datenbankindizes, Vorschaugeometrien, Syntax-, Kern- und Browserprüfungen, CI.
- Grenzen: keine vollständige aktive Datenbankverschlüsselung, kein weltweites 3D-Terrain mit Texturen, keine vollständige Geräteabnahme oder Veröffentlichung.

## Live-Stream
Migration 011 behebt den Abbruch beim ersten Ereignis durch fehlende Höhenspalten.
