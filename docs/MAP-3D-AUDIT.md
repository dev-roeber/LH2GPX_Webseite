# Karten- und 3D-Audit

**Nachtrag 22.12.2026.** Der Audit unten beschreibt den Stand vor Atlas 2.0 und ist in diesen Punkten überholt ([Umsetzungsstand](ATLAS-2-STATUS.md)):

- DGM1 und LoD2 sind für ein Harz-Gebiet, Oldenburg, Wesermarsch und Ammerland aktiv, nicht mehr nur Metadaten.
- Höhe und Quelle, Querschnitt, Schatten, Kamerafahrt, räumliches Wetter und Kontextverlust der Reliefs sind umgesetzt.
- Offen bleiben Abnahme auf echten Geräten, Screenreader, große Konten und die Backend-Punkte unter „4. Karten-Backend“.

**Funktionaler Kartenstand 21.12.2026 · Web-Commit `a58c679022a566c9e46d922a0e6df24b2199fa23` (PR #142, live)**

## Geprüfter Ist-Stand

### Frontend und Darstellung

- `dist/web.js` initialisiert eine MapLibre-GL-Karte. `dist/mapx.js` verwaltet Kartenstile, Track-/Heatmap-Layer, Gelände, Hillshade, Gebäude, Licht, Jahreszeiten, Wettereffekte, DWD-Radar und 3D-Perspektiven. Einstellungen liegen im Kartenstil-Dialog mit separaten Tabs für Karte, 3D, Wege, Heatmap und Wetter.
- Die Hauptkarte kann Online-Vektor- und Rasterstile, Hybrid-/Luftbilddarstellung, Höhenlinien, Trackfarben, Route-Playback und 3D-Säulen darstellen. Track-Geometrien liegen lokal zunächst als GeoJSON vor. Server-MVT werden erst für vollständige Cloud-Bestände ab 100.000 Punkten ohne aktive Tages-, Quellen- oder Typfilter verwendet; lokale und gefilterte Bestände bleiben im lokalen Renderpfad.
- Im 3D-Modus verwendet MapLibre Raster-DEM, Hillshade, extrudierte OSM-Gebäude, Licht und Himmel. Wetter-/Wellen-/Wolkeneffekte und der Sonnenlauf liegen darüber. `dist/scene3d.js` ist eine getrennte WebGL2-Engine für Streckendioramen in Liste, Player und 3D-Tour; sie ist keine Geländemeshing-Engine für die Hauptkarte.
- Die Geräte-Stufen begrenzen Pixelverhältnis und Effekte. „Adaptive Qualität“ ist vorhanden, aber standardmäßig nicht aktiv. Die letzte Änderung ergänzt rechts ein transparentes Statusfeld mit Kartenmittelpunkt-Höhe, Herkunftshinweis und direkter Perspektivensteuerung. `prefers-reduced-motion` schaltet dessen Animation ab.
- Auf schmalen Mobilansichten sind Wetterstatus und 3D-HUD in getrennte Spuren gesetzt; das HUD sitzt unter den Karten- und Standorttasten. Playwright prüft diese sichtbaren Boxen bei fünf Bildschirmbreiten zwischen 320 und 560 px.

### Gelände- und Kartendaten

- Global wird Terrarium DEM von Mapzen/AWS verwendet (ungefähr 30 m, maximal Zoom 14). Höhen und Datenabdeckung hängen vom Anbieter ab. Der Browser fragt für DEM- und Basiskarten-Ausschnitte externe Kartendienste ab; dadurch können IP-Adresse und betrachtete Region beim Anbieter sichtbar werden.
- `dist/region.js` registriert LGLN-DOP20 als aktiv für Niedersachsen. Regionale DGM1- und LoD2-Einträge sind nur Metadaten: `live:false`, `tiles=[]`, `roofs=false`. Ein flächendeckendes DGM1- oder LoD2-Angebot ist daher nicht belegt.
- Die Anzeige „Echtes Gelände“ war bis zum aktuellen Release in der Hauptkarte ohne Wirkung: `cfg.realTerrain` wurde für Streckendioramen ausgewertet, aber nicht in `apply3D()`. Sie steuert nun MapLibre-Terrain, Hillshade und DEM-Kacheln. Gebäude und LGLN-Luftbilder bleiben getrennt bedienbar.
- Der Kameraschutz in `dist/camguard.js` nutzt Kamerametriken, fünf Proben entlang des Sichtstrahls sowie geladene Gebäudeflächen. Das ist eine Näherung; nicht geladene Hindernisse und Gelände zwischen den Proben werden nicht garantiert erkannt.

### Backend und MVT

- `backend/app/tiles.py` liefert PostGIS-MVT für Heatmaps (`/api/v1/map/tiles/...`) und Tracks (`/api/v1/map/vectors/...`). Der Track-Endpunkt liest über `web1.visible` unter DB-RLS und Tenant-Kontext, vereinfacht nach Zoom, begrenzt SQL auf 15 s und Payloads auf 512 KiB. Der Prozesscache ist nutzerbezogen.
- Der Backend-Cache-Schlüssel enthielt zuvor Nutzer, Zeitraumstart und -ende, der HTTP-ETag aber nicht zuverlässig alle Dimensionen. Zwei Nutzer konnten bei gleichem tenantlokalem Versionszähler dieselben Validatoren erhalten; bei angepasstem Start war außerdem ein geändertes Ende nicht im ETag. ETags sind jetzt kontogebunden und enthalten beide benutzerdefinierten Zeitgrenzen.
- Die Trackabfrage suchte vor dem Clipping nur innerhalb der unvergrößerten Tilebox. Dadurch konnten Segmente an Tilekanten zu wenig Nachbarpunkte erhalten. Sie liest jetzt Punkte mit 64 px MVT-Puffer ein.
- Backend und Frontend-Fallbacks sind damit nachvollziehbarer, ersetzen aber keine Abnahme mit großen echten Konten, Netzwechseln und realen Geräten. CI deckt synthetische, Browser- und PostGIS-Pfade ab.

## Ausbauplan

### 1. Sichtbarkeit und Bedienung

- Die vorhandene Funktionsbreite über klare Szenen-Presets erreichbar machen: Relief, Stadt, Luftbild, Nacht und Tour. Jeder Preset soll Stil, Kamerawinkel und Layerzustand als sichtbare Vorschau zusammenfassen.
- Die erweiterten 3D-Schalter nach „Schnellwahl“ und „Details“ ordnen; aktuelle Quelle, Auflösung und Verfügbarkeit an einem Ort erklären. Nicht verfügbare Datenbereiche eindeutig als solche markieren.
- Tastatur, Screenreader, 200-%-Text, reduzierte Bewegung, Fokusführung und schmale Mobilansichten vollständig für die Kartenwerkzeuge abnehmen. Das neue HUD ist ein erster Status-/Kameraschritt, keine vollständige Abnahme.

### 2. Gelände mit sichtbarem Detailgewinn

- Für klar abgegrenzte Pilotregionen DGM1, LoD2 und Luftbilder mit automatisierter Erzeugung, Kachelung, Lizenzprüfung, Attributionsmetadaten und überprüfbarer Abdeckung bereitstellen. Erst nach dokumentierter Quelle und Lizenz aktiv schalten.
- Zoomabhängige DEM- und Gebäudedetails mit sauberem globalem Fallback ausliefern; Tilecache, Abrufgrenzen, Abbruch, Speicherverbrauch und Hoch-/Runterstufung messen.
- Route und Höhenprofil in der Karte synchronisieren: Hover-/Touch-Punkt, Streckenhöhe über Terrain, Steigungsabschnitt und Kamerafahrt müssen dieselbe Position verwenden. Höhenfehler und vertikalen Bezug sichtbar machen.

### 3. Grafik, Kamera und Leistung

- Kamera- und Licht-Presets auf Desktop, iPhone Safari und Android real messen. Startzustand, Pitch, Überhöhung, Hillshade und Gebäudetransparenz nach Lesbarkeit der Tracks und nach Bildrate abstimmen.
- Terrain-/Gebäudekollisionen mit realen Hochhäusern und steilem Relief prüfen; die aktuelle Fünf-Punkt-Probe nicht als vollständigen Kollisionsschutz behandeln.
- WebGL-Kontextverlust, Tilefehler, niedrigen Speicher, lange Strecken und reduzierte Bewegung abnehmen. Für schwache Geräte eine klare 2D-/reduzierte Qualitätsstufe mit sichtbarer Kontrolle beibehalten.

### 4. Karten-Backend

- MVT-Validierung erweitern: benachbarte Kacheln einer durchgehenden Route, Grenzfälle im Zeitfilter, Cache-Invalidierung nach Daten-/Privatzonenänderung, zwei Konten mit gleichem Versionszähler sowie 413-/15-s-Grenzen.
- Ab 100.000 Punkten SQL- und Clientkosten mit repräsentativen, anonymisierten Lastdaten messen; Rasterheatmap und Vektorkachel sollen dieselben Filter und Zeitsemantiken abbilden.
- Cachegröße/TTL und Kalt-/Warmcache auf echten Geräten festlegen. Jede Kennzahl muss tenantgebunden und ohne GPS-Werte in Telemetrie bleiben.

## Abnahmestand

Der Code- und Funktionsaudit ist durchgeführt; bekannte Fehler sind im Hauptrelease behoben. Die vollständige visuelle Produktabnahme für „Wow“-Wirkung, reale Geräte, Grafikbudgets, hochauflösende regionale Daten, Barrierefreiheit und große Konten bleibt offen. Der nächste größte sichtbare Qualitätssprung hängt an einer dokumentierten, tatsächlich aktiven DGM1-/LoD2-Pipeline und anschließender Hardwareabnahme.
