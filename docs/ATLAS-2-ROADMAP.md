# Atlas 2.0 – Cinematic 3D Experience

**Aktueller Stand 22.12.2026:** Die erste Ausbaustufe von A01–A10 ist gebaut und live. Was umgesetzt und was offen ist, steht nur im [Umsetzungsstand](ATLAS-2-STATUS.md). Dieses Dokument bleibt als Plan und Abnahmeliste erhalten, Aussagen über den damaligen Code sind überholt.

Planungsstand 21.12.2026 (damals nicht implementiert) · Nutzerauftrag: zehn Pakete detailliert dokumentieren; alle existierenden Funktionen erhalten, hochwertige und flüssige Animationen auf der gesamten LH2GPX-Weboberfläche. Unterprogramm von O07; bestehende O-/R-Prioritäten und andere Roadmap-Pakete nicht ersetzen. Keine Freigabe zur Implementierung, Beschaffung kostenpflichtiger Daten oder Änderung der Produktion durch dieses Dokument.

## 0. Ausgangspunkt, Architektur und gemeinsame Regeln

Verifizierter Bezug: Atlas 1.0, Merge PR #145 `b76bcb33104c163118ca2db1669b0373641ca3f6`, am 21.12.2026 um 22:22 MEZ produktiv. Siehe [ATLAS-DESIGN.md](ATLAS-DESIGN.md) und [MAP-3D-AUDIT.md](MAP-3D-AUDIT.md). MapLibre-Hauptkarte (Raster-DEM, Hillshade, Gebäudeextrusion, Wetter, regionale Metadaten); getrennte WebGL2-Reliefengine `dist/scene3d.js` für Streckendioramen mit 97×97 Höhen-Abtastung bei vorhandenem DEM; ohne DEM existiert ein illustrativer Ersatz. `dist/terrain.js` verwendet Terrarium-Höhenkacheln; regionales DGM1/LoD2 ist im Audit als noch nicht aktiv belegt, DOP20 als regionale Luftbildquelle vorhanden. Adaptive Qualität und reduzierte Bewegung sind teilweise vorhanden; keine konstante FPS oder flächendeckende Meterauflösung belegt. Vor Beginn jedes Pakets main, produktives Release, aktuelle Roadmap, Code, Tests, Lizenz- und Betriebsstatus erneut prüfen.

**Verbindliche Produktgrenzen:** sämtliche bestehenden Kartenmodi, Filter, Importe, Konten/Gäste, Statistiken, Zeitachsen, Live-Tracking, Geräte-Kopplung, Export/Freigaben, Datenschutzfunktionen, Admin, Demo/SEO/DE-EN und Rechtsseiten erhalten. Keine ungefragte Entfernung oder Umbenennung bestehender IDs, Actions, API-Endpunkte, Einstellungen, URL-Parameter oder Daten. Backend bleibt fachliche Source of Truth; Animationen dürfen keine Werte erfinden. Roh-GPS, Höhenmessung, Korrekturen und Darstellungsüberhöhung getrennt behandeln. Keine externen Anfragen mit privaten Tracks/Koordinaten ohne geklärte Nutzungsbedingungen und Datenschutz; keine GPS-Werte in Telemetrie. Keine globale neue Datenquelle oder kostenpflichtige Dienste ohne separate Freigabe. Gäste-/Paketrechte, RLS, Privatzonen, Freigabe- und Löschsemantik erhalten. Keine Fake-Interaktionen, keine automatisch startenden Geräusche, keine Kopie eines fremden Produkts.

**Technik:** vorhandene MapLibre- und WebGL2-Renderer gemeinsam nutzen statt paralleler Engines ohne belegten Gewinn; zentrale Motion-/Qualitätssteuerung, ein aktiver Haupt-3D-Renderer je Ansicht, bei Bedarf kontrollierter Kontextwechsel. Renderer/DOM nur darstellen, schwere Geoprozessierung, Kachelung, Höhenanalyse und aufwendige Exportjobs serverseitig/Worker; Bild- und Tile-Abrufe abbrechbar, begrenzte Warteschlangen, LRU und expliziter Dispose. Keine per-Frame Netzwerk-/DB-Abfrage, keine ungebremsten RAF-Schleifen, keine volle Datenneuberechnung pro Tastendruck. Offline/kein WebGL/Datenfehler eindeutig kennzeichnen und 2D weiter nutzbar halten. Einstellungen versioniert und abwärtskompatibel, bestehende Werte respektieren; neue Defaults erst nach Messung. Reduzierte Bewegung systemweit und per Nutzereinstellung, Pause/Stopp, Tastatur-/Touch-Bedienung, Fokus, Screenreader, ausreichende Kontraste; Animationen nie allein als Informationsträger.

**Design:** vorhandene Atlas-Tokens (Navy/Graphit/Türkis, Light/Dark) weiterverwenden; Karte visuell dominant, klare Legenden/Attribution, Bedienelemente nicht verdecken; geografische Genauigkeit vor Dekoration. Mobile einhändig bedienbar, Safe Areas, keine horizontale Überbreite. Pro Ansicht klare visuelle Hierarchie, konsistente Bewegungsrichtung und Dauer, keine permanenten Effekte ohne Funktion.

**Zielwerte (Plan, keine gemessenen Zusagen):** auf Referenzgerät iPhone 15 Pro Max/Safari, aktueller Desktop Chromium/Firefox/Safari und repräsentativem Android messen, zusätzlich leistungsschwaches Gerät. Interaktion möglichst 60 FPS (16,7 ms Framebudget), adaptive Untergrenze Ziel 30 FPS (33,3 ms), nur während aktiver Interaktion; p95 Framezeit, dropped frames, Long Tasks, Speicher, Tile-Fehler, Kontextzahl, Kalt-/Warmstart, Panning, Zoom und Player messen. Ziel für sichtbare UI-Interaktion p95 ≤ 200 ms unter repräsentativer Testlast; kein starres SLA ohne Baseline. Vorher-/Nachher-Benchmarks mit identischen Demo-/synthetischen anonymisierten Daten und Netzprofilen. Bestehende Lighthouse-/CI-Grenzen beibehalten, keine Regressionen verdecken. Dokumentierte Messabweichungen, echte Geräteabnahme und visuelle Screenshots sind Pflicht.

## A01 – Hochauflösende 3D-Geländeengine

**Ziel:** geografisch überprüfbares Relief mit echter regionaler Detailsteigerung, stabiler globaler Rückfallstufe und interaktiver Geländeanalyse.

**Implementierung:**
- Stack und Datenadapter: `dist/terrain.js`, `dist/region.js`, `dist/mapx.js`, `dist/scene3d.js` und serverseitiger Geo-/Tile-Pfad; vor Änderung tatsächliche aktuelle Schnittstellen prüfen. Höhenquellenregister mit ID, CRS, vertikalem Bezug, horizontaler Auflösung, Messzeit/Version, Abdeckung, attribution/license, zulässigem Cache, NoData und Fallback. Für Niedersachsen begrenzte DGM1-Pilotfläche (z. B. Oldenburg/Harz nur nach Verfügbarkeits- und Lizenzprüfung); kein flächendeckendes Versprechen. Globales Terrarium-DEM beibehalten.
- Serverpipeline: verfügbare freigegebene Raster georeferenzieren, validieren, NoData erhalten, in passende Gelände-Kacheln reprojizieren, Höhenkodierung testen, gekachelte Pyramide mit nachgewiesenen Zoomgrenzen, Metadaten und versionierter URL erzeugen. Größen-/Zeitlimits, Prüfsummen, resumierbare Jobs, Backpressure, Cachebudget; keine vollständige Deutschland-Datenbeschaffung ohne separate Kapazitäts-/Lizenzprüfung.
- Auswahl nach geografischer Abdeckung und Zoom; LOD mit Hysterese, asynchroner Austausch nur bei vollständiger Kachel, Rand-/Überlappungsprüfung und gleiche vertikale Referenz. Auflösung in HUD sichtbar; Überzoom niemals als echte höhere Auflösung bezeichnen. Fehlende Daten nicht zu Nullhöhe umwandeln; globales Fallback/NoData sichtbar.
- Relief-Engine: adaptives Mesh statt starrem 97×97-Raster (z. B. Qualitätsstufen 65/97/129/193/257 Samples nur bei ausreichender Quellauflösung und GPU-Budget); bilineare Abtastung, stabile Normalen über Kachelränder, indexed geometry, bei Bedarf UInt32-Indizes oder Teilmeshes; kein Mesh-Upgrade während kritischer Interaktion, atomarer Austausch und Freigabe alter GPU-Ressourcen.
- UI: Relief/Stadt/Hybrid/Topografie-Preset, Höhenüberhöhung 0–3× als Darstellungsparameter mit Rücksetzen auf 1× (gültigen bestehenden Bereich abgleichen), dynamische Haupt-/Nebenhöhenlinien nach Zoom, Höhenbeschriftung, Höhenabfrage am Kartenpunkt, Querschnitt zwischen zwei Punkten, Strecken-Höhenprofil und Karte bidirektional synchronisieren. GPS-Höhe, Gelände und fehlende Werte getrennt kennzeichnen. GPS-Lücken nicht überbrücken.
- Ergebnis: nachvollziehbarer Höhenvergleich, sichtbarer Quellenstatus und qualitativ hochwertiges Relief in Hauptkarte, Tour und Vorschauen; Raster- vs. Vektor- und 2D-Fallback erhalten.

**Abnahme:** Referenzhöhen gegen Quelldaten prüfen (Toleranz abhängig von Quellenauflösung/vertikalem Bezug), Abdeckungsrand, NoData, Zoom-/Kachelnaht, steile und flache Regionen, Datenfehler, 2D und WebGL-Kontextverlust testen. Keine künstliche Auflösungsbehauptung. Vergleichsscreenshots gleicher Region/Kamera vor/nach, Quellenmetadaten sichtbar; Performance und Lizenz dokumentiert. Abhängig: A10 Grundgerüst; Grundlage für A02/A03/A04/A09.

## A02 – Realistische Gebäude und Oberflächen

**Ziel:** realistische Stadt- und Landschaftsdarstellung statt bloßer Blockextrusion, ohne Lesbarkeit der Routen zu mindern.

**Implementierung:**
- Vorhandene OSM-/Vektor-Gebäudeextrusion in `dist/mapx.js` und regionale Quelle in `dist/region.js` beibehalten; LoD2-Pilot nur nach Lizenz, Speicher- und Datengenauigkeitsprüfung. Versionierte Geometriekacheln, stabile IDs, Höhen/Dachtypen/Grundriss, Geländeanschluss, korrekter vertikaler Bezug; keine doppelten Gebäude aus zwei Quellen.
- Baukörper, Dachflächen, Gebäudehöhe und Basis sauber trennen; realistische Materialien/Farbpaletten statt wahlloser Fenstertexturen. Hochdetaillierte Dächer nur im Nahbereich; vereinfachte Geometrien in Distanz, Instancing bei repetitiven Objekten, Frustum-Culling und feste GPU-/Tilebudgets. Keine ungeprüfte Übernahme proprietärer 3D-Modelle.
- Landbedeckung (Wald, Wiese, Fels, versiegelte Fläche), Luftbilder aus genehmigten Quellen und Wasserflächen an reale Geometrie binden. Texturen mit passenden Mipmap-/LOD-Stufen, Farbanpassung bei Light/Dark; keine schwebenden Waldplatten, keine verdeckte Attribution. Vegetations-/Wasser-Effekte nur, wo Quellen/Geometrie dies stützen; illustrative Dekoration ausdrücklich unterscheiden.
- UI: Stil-Presets Stadt, Luftbild/Hybrid, Relief; Gebäude/Vegetation separat schaltbar, Transparenz und Dachdetails nach Profil, bei Auswahl Tooltip mit belegten Attributen; GPS-Strecke via Kontrastkontur und Layerreihenfolge sichtbar.

**Abnahme:** reale Pilotstadt gegen Quelle visuell/geometrisch abgleichen, Gebäudeanschluss auf Hang, keine Duplikate oder negative Höhen, kein Flackern an Kachelgrenzen, Fallback außerhalb Region, Offline/2D weiterhin bedienbar. Speicher-/Dreieckbudget messen; Lizenz/Attribution nachweisen. Abhängig: A01, A10; Grundlage für A03/A04.

## A03 – Beleuchtung, Schatten und Atmosphäre

**Ziel:** plastisches, hochwertiges Terrain mit sinnvoller Lichtführung und klarer Streckenlesbarkeit.

**Implementierung:**
- Bestehendes MapLibre-Hillshade/Sky und WebGL-Shader in `dist/mapx.js`, `dist/scene3d.js`, ggf. `dist/weather3d.js` ausbauen; Beleuchtung aus Oberflächennormalen, Sonnenrichtung und Intensität. Tageszeitwahl (aktuell, feste Uhrzeit, optional Track-Zeitpunkt), koordinaten-/zeitbezogene Berechnung; Zeitzone eindeutig darstellen. Kein historischer Schatten als gesicherte Messung ausgeben.
- Szenenpresets Neutral/Tag, Morgen/Abend, Nacht, Relief/Studio; weiche Übergänge über interpolierte Parameter, keine plötzlichen Helligkeitssprünge. Terrain-Schatten über vorhandene Hillshade-/Normalenmethoden; echt berechnete Schatten erst nach Renderer-/Performanceprüfung, approximierte Schatten entsprechend benennen. Ambient-/Fog-/Haze-Effekte distanzabhängig, saubere Tiefenwirkung, Schattendetails ohne verschluckte Labels. Wasser-/Materialreflexionen dezent, nicht in allen Ansichten dauerhaft.
- Bedienung: Licht-/Schattenintensität, Tag/Nacht, Automatik, Jahreszeit optional; Presets speicherbar, Reset. Nachtkarte und Dark-UI unabhängig. Überblendung bei reduced-motion unmittelbar; keine dauerhafte RAF für statische Szenen.

**Abnahme:** gleiche Strecke bei Tag/Nacht/Relief vergleichen; Licht- und Schattenrichtung plausibel, Kartenlabels/GPS jederzeit lesbar, kein Flackern bei Zoom/Stylewechsel, GPU-Budget und reduzierte Bewegung prüfen. A01/A02 optional für Detailqualität, A10 Pflicht.

## A04 – Cinematic-Kameraengine

**Ziel:** stufenlose, steuerbare Kamerafahrten vom Globus zur lokalen 3D-Szene und entlang einer Route.

**Implementierung:**
- `dist/landing.js`, `dist/mapx.js`, `dist/camguard.js`, `dist/tour.js` auf gemeinsame Kamerazustände und Abbruchlogik prüfen; Kameramodul mit State machine Idle / Transition / Playing / Paused / Manual / Error/Fallback. Jede Fahrt besitzt ID/Abort-Signal; neue Interaktion bricht alte Animation deterministisch ab. Touch/Mouse/Keyboard hat Vorrang, kein Zurückspringen durch verspätete Events.
- Keyframes enthalten Zeit (ms), Zentrum/Lat-Lon, Zoom/Höhe, Pitch, Bearing, Zielpunkt, easing; definierte Koordinaten-/Winkeleinheiten. Antimeridian und kürzesten Winkelweg berücksichtigen, Interpolation in geeigneter Koordinatenprojektion, weiche Geschwindigkeit/Acceleration (Bezier/Spline), harte Sprünge bei GPS-Lücken nur gekennzeichnet. Keine künstliche GPS-Strecke aus Kameraweg erzeugen.
- Kamera aus Streckenprogress, Tangente und Geschwindigkeit ableiten; Look-ahead, dynamische Distanz, Höhen-/Neigungslimits, Ausgleich bei sehr kurzen oder stationären Tracks. Terrain/Gebäudekollision mit adaptiven Sichtstrahlproben und Mindestabstand; bei fehlender Geometrie konservativ höher/flacher ausweichen statt garantierter Kollisionsfreiheit. Sicherheitsbereich bei nicht geladenen Kacheln.
- Presets Orbit, Follow, Vogelperspektive, Street-oblique, Relief, Globe-to-local; interaktive Keyframe-Zeitleiste (erstellen, verschieben, löschen, Preview, reset), Tour speichern/erneut öffnen ohne überschreibende Defaults; Pause/Resume/Seek, Geschwindigkeitsregler, Ausstieg, Tastatur und reduced-motion (statische Sprünge statt Flug) bereitstellen.
- Animation nach Visibility/Intersection, nur sichtbare aktive Karte; RAF-Timestamps, Delta clamp für Hintergrundtab, Kamera- und Style-Abbruch beim Navigieren. Fehler fallback auf sichere Kamera, keine Blockade des app navigation.

**Abnahme:** reproduzierbare Start-/Endkamera, kein unerwarteter Sprung beim Abbruch, keine Endlosschleife, Querung Datumsgrenze/steiles Relief/Hochhaus, GPS-Lücke, manuelles Eingreifen, Reduced Motion, Hintergrundtab und Context loss. Auf realem iPhone/desktop prüfen. Abhängig: A10, A01 für Gelände; A02 für detaillierte Baukörper; Grundlage für A08/A09.

## A05 – Webweites Motion- und Interaktionssystem

**Ziel:** flüssige, konsistente und funktionale Animationen auf sämtlichen Seiten, ohne Bedienung oder Zugänglichkeit einzuschränken.

**Implementierung:**
- Gemeinsame Motion-Tokens in `dist/tokens.css`: schnelle Rückmeldung 100–180 ms, Standard 180–280 ms, komplexe Transition 300–500 ms als Startwerte; easing für Enter/Exit/Move, Radius/Tiefe kompatibel mit Atlas. CSS transform/opacity bevorzugen, layout-/paint-intensive Animationen nur nach Messung, keine permanente Layerpromotion. Gemeinsame Motion-Helfer mit Cancel/cleanup, One-shot IntersectionObserver, Sequenzsteuerung und system-/appweiter Reduzierung.
- Navigation, Seitenwechsel, Tabs, Kartenfokus, Sidebar/Drawer, Dialoge, Akkordeons, Dropdowns, Tooltips, Fokus- und Hoverzustände: Richtung entspricht Hierarchie; Übergang beendet/abgebrochen ohne verlorenen Fokus, inert/hidden/ARIA korrekt setzen; keine Klickverzögerung. Auf Touch keine Pflicht-Hovereffekte. Kein ViewTransition-Snapshot einer aktiven WebGL-Fläche (bekannte Navigationseinschränkung).
- Interaktive Buttons, Icons/Morphing mit statischem Fallback, dezentes Federverhalten, Karten-/Card-Tiefe, Themewechsel ohne Flash, Desktop-/Mobile-Safe-Area. Parallax nur auf öffentlichen/geeigneten Szenen und abschaltbar; keine Bedienung durch dekoratives Scrolljacking. Mehrstufige Einblendung nur einmal pro Sichtbarkeit, Inhalte vor Animation zugänglich.
- Import-/Sync-/Live-/Konto-/Admin-Zustände: echte Fortschrittswerte aus Backend, indeterminate wenn unbekannt, animate changes ohne künstliche Prozentwerte; Erfolg/Fehler/Warnung textlich, keine blockierende Animation oder Neuordnung beim Fokus. Zeitachse/Kalender/Statistik über A06. SEO/Rechtstexte lesbar bleiben; statischer Inhalt ohne JS.

**Abnahme:** Funktionsinventar vor/nach, alle Seiten und Themes, 320–1440 px, 200 % Zoom, Screenreader/Keyboard, no-JS/statische Seiten, Reduce Motion, Dialog-Fokus und Escape, schnelle Wiederholtklicks, Tabs im Hintergrund. Screenshot/Video und Performanceprofil pro Hauptflow; bestehende Tests nicht abschwächen. Abhängig: A10; Basis für A06/A08.

## A06 – Interaktive 3D-Statistiken und Datenvisualisierung

**Ziel:** interaktive visuelle Auswertungen von realen Nutzerdaten, semantisch korrekt und auch ohne 3D lesbar.

**Implementierung:**
- Bestehende Statistik-/Zeitachsen-/Kalenderansichten und serverseitige API/Cache als Quelle erhalten (Dateien/Endpunkte vor Umsetzung inventarisieren); eindeutige Aggregation (Distanz, Dauer, Höhe, Geschwindigkeit, Besuche, GPS-Dichte, Verkehrsmittel, Rekorde), Einheiten/Zeitzone/Zeitraum/Filter sichtbar, Unknown/NoData getrennt von Null. Keine Vermischung von Punktdichte und Besuchshäufigkeit.
- Animierte KPI-Änderung nur vom letzten echten Wert zum neuen echten Wert, finalen Wert zugänglich; Balken/Linien/Höhenprofil mit markiertem Punkt, Zoom/Brush und Tooltip/Keyboard, Vergleich von Reisen/Jahren, Kalender-Heatmap, interaktive 3D-Hexagone nur für sinnvolle räumliche Aggregation. Skalen, Legende und 2D-/Tabellenansicht, keine perspektivische Volumenverzerrung als quantitative Aussage.
- Karte, Player, Diagramm und Tagesliste über gemeinsame selektierte Track-ID/Position/Zeit/Filter synchronisieren; entprellte Requests, Abort, nur relevante Tiles/aggregierte Daten, Datensatzversion prüfen, leere/fehlerhafte/limitierte Ergebnisse zeigen. Keine GPS-Daten in Analyse-/Trackingtelemetrie. 3D-Jahresrückblick (Globus, Länder, Städte, Monate, Touren, Rekorde/Fotos) nur mit tatsächlich vorhandenen/autorisierten Daten; kein erfundener Ort.
- Bedienung: Tages-/Wochen-/Monats-/Jahresfilter, Vergleich, Drilldown, Pause, Export vorhandener Werte; Scroll-/Animationen gehen nicht zulasten des Fokus. Integrationsgrenzen zu O08/O09/O10/O13/O14 dokumentieren.

**Abnahme:** fixture-basierte Werte gegen Serverantworten/Rechenreferenz, Filter-/Zeitzonen-/GPS-Lücken-/Nullfälle, Privatzonen/Quoten, zwei Benutzer/ Gasttrennung, 100k+ synthetische Punkte, 2D/Reduced Motion und visuelle Lesbarkeit. Abhängig: A05, A10 und bestehende Statistik-/Heatmap-/Zeitachsen-APIs; A01 optional für Höhendarstellung.

## A07 – Realistische 3D-Wetterwelt

**Ziel:** Wetter, Jahreszeiten und Atmosphäre als verständliche, abschaltbare Kartenebene.

**Implementierung:**
- `dist/weather3d.js`, `dist/mapx.js`, `dist/scene3d.js` und vorhandene Wetter-API/DWD-Radar prüfen. Wetterzustand enthält Quelle, Mess-/Prognose-/Historienzeit, Abrufzeit, Ort/Zellauflösung, Temperatur, Niederschlag, Windrichtung/-stärke, Wolken und Gewitter nur falls geliefert; Missing/Expired getrennt. Aktuelles Wetter, Vorhersage, tatsächlich dokumentierte Historie und illustrative Demo deutlich trennen.
- Bestehende Layer für Wind, Regen, Schnee, Wolken, Nebel, Gewitter, Radar, animierte Wellen verbessern; Partikel instanziert/gebündelt, skalierbare Dichte, clipping/culling, Welt-/Bildschirmkoordinaten korrekt trennen. Windrichtung und Kartenrotation konsistent, Niederschlag und Wolken nicht physikalisch exakt darstellen wenn rein illustrativ; keine erfundenen historischen Werte. Keine ständigen Lichtblitze; Gewitter statisch/subtil bei reduzierter Bewegung, Flacker-/Kontrastgrenzen.
- Servercache mit TTL/Quellenlimit und Anfrageabbruch, keine Abfrage pro Frame/Trackpunkt; Zeitreihen nach Aufzeichnungszeit und räumlich/zeitlich zulässiger Aggregation. Regenradar-Zeitraffer, Datum/Legende/Einheit/Zeitzone; Jahreszeiten-/Schneebedeckungsvisual als stilisiert markieren falls keine belegten Daten. Schalter pro Effekt, Intensität und Pause. Bei Datenfehler ruhiger neutraler Hintergrund statt Halluzination.
- Wetter auf Karte, Tour/Replay und Demo synchronisieren; gemeinsame Lichtsteuerung A03, Kamera A04, Performance A10. Externe Quellen, Kosten, Lizenz, Datenschutz und Caching separat vor Aktivierung prüfen.

**Abnahme:** bekannte Fixture-Zustände/Zeitzonen, Windwinkel bei Kartenrotation, Datenlücke, alte Prognose, offline, Pause, Reduced Motion, Kartenlesbarkeit, Radar-/Zeitabgleich, Lastmessung bei allen Effekten; keine falsche Echtzeitbehauptung. Abhängig: A03, A10; A04/A09 für Fahrten.

## A08 – Animierte Landingpage 2.0

**Ziel:** überzeugende, hochwertige Produktvorstellung mit echter interaktiver Kartenbühne und schneller Navigation.

**Implementierung:**
- Bestehende acht benannte Landing-Kapitel, DE/EN, CTAs, Demo/Anmeldung, SEO-Metadaten/Links/Canonical, strukturierte Daten und zugängliche Texte aus `dist/index.html`, `dist/landing.js`, `dist/landing.css`, `dist/boot.js` erhalten und ausbauen. Kein neuer obligatorischer Download, kein Scrollzwang. Semantisches HTML, statischer Poster-/Fallback über vorhandene CSS, CTA jederzeit funktionsfähig.
- Kapitel-Storyboard: Globus → reale Demo-Region → detaillierte 3D-Stadt/Terrain → Route/Heatmap → Zeitachse/Statistik → Wetter/Videoexport → Import/Datenschutz → CTA. Nur verfügbare und klar als Demo gekennzeichnete Daten; keine privaten Kontostrecken auf öffentlicher Seite. Texte/Werte aus Demo-Fixtures, Label und Kartenprovider-Attribution sichtbar.
- Scroll/Tab/Touch-Interaktion über gemeinsame Kapitelstate; sichtbare Kapitelposition, Skip/Pause/Play, Rückwärtsnavigation; Kamerafahrten über A04, Motion A05. Animierte KPIs und Kartenlayer nur im sichtbaren Kapitel, offscreen stoppen/dispose. Poster zuerst, WebGL lazy und ausschließlich wenn geeignet; bei slow connection/Reduce Motion/kleinem Gerät statische interaktive Alternative. Keine WebGL-Snapshot-Navigation.
- Hochwertige Übergänge mit adaptivem Timing, Parallax dezent, Kartenbewegung nicht durch Scroll blockierend; alle CTAs und Offline-Fallbacks, Deep Links #karte/#mehr etc. erhalten. Bestehende mobile Lightweight-Landing und SEO-Performance-Gates unverändert als Mindeststandard.

**Abnahme:** DE/EN, Desktop/mobile Breakpoints, iPhone Safari, Low-end, langsame Verbindung, no WebGL/Reduce Motion; Links, Kapitel, Vor-/Rückwärts, sofortiger App-Wechsel, kein Hänger/kein Kontext-Leak. Lighthouse bestehende Schwellen, LCP/CLS/INP messen, keine versteckten Inhalte. Abhängig: A04/A05/A10; A01/A03/A07 für zusätzliche Qualität.

## A09 – Filmreife Streckenwiedergabe und Export

**Ziel:** GPS-Reisen zeitgetreu, plakativ und frei steuerbar als 3D-Replay, ohne Originaldaten zu manipulieren.

**Implementierung:**
- Bestehenden Player `dist/geo.js`, `dist/tour.js`, `dist/scene3d.js`, Kartenlayer und Export-/Backendjobs prüfen; gemeinsame Playback-Clock in Originalzeit (UTC intern, lokale Zeitzone UI), Seek/Play/Pause/Stop/Speed (bestehende Werte erhalten, zusätzliche nur geprüft), Timeline/Profil/Position synchron. RAF auf monotone Zeit, bei Tab-Wechsel keine Sprünge, deterministische Frame-/Exportzeit.
- Streckengeometrie und Marker geländegebunden darstellen, GPS-Höhe/Abstand zur Oberfläche getrennt; Richtungspfeile mit zoomabhängigem Abstand, Aktivitäts-/Geschwindigkeits-/Steigungsfarben und Legende, sichtbarer bereits abgespielter Abschnitt, optional Glow nur für aktive Route. Geschwindigkeiten aus validen Zeit-/Distanzdaten, Null/Unknown und GPS-Lücken korrekt; kein Verbinden getrennter Segmente/Datumsgrenze. Privatzonen und freigegebene Sichtbarkeit bei Playback/Export identisch mit serverseitiger Autorisierung.
- Kamera A04 (Follow, Orbit, Übersicht, individuelle Keyframes), Wetter A07 zur Aufzeichnungszeit nur bei verfügbarer Quelle, Orts-/Foto-/Statistik-Overlays A06, Zeitraffer/Slowmotion und Wechsel der Perspektive. Benutzer kann jederzeit eingreifen, Overlay-Texte in Video und Bildschirm getrennt lesbar. Reale Exportdauer, Auflösung und Bildrate als Optionen (z. B. 720p/1080p 30 FPS, 60 FPS nur bei ausreichender Ressource/Entitlement), kein 4K-Versprechen.
- Vorhandenen Videoexport/Jobqueue serverseitig kontrolliert erweitern: reproduzierbarer Frameplan, Fortschritt, Cancel, Wiederholung, Quoten, Limits und temporäre Datenlöschung; keine unautorisierte Speicherung/Freigabe, Attribution auch im Video. Bestehende Formatexporte unverändert. Kein ungeprüfter clientseitiger Download großer Rohdaten für 3D.

**Abnahme:** Framepositionen gegen Track-Zeitmarken/Seek prüfen, variable Abtastraten, GPS-Lücken, stationär, Datumsgrenze, Pause/Resume, Privatzonen, Konto/Gast, große synthetische Tracks; Export verifizierbar abspielbar mit erwarteter Laufzeit/Geometrie/Attribution, Abbruch/Quota/Fehler. Abhängig: A01/A04/A05/A06/A07/A10; bestehender Export (O14) und Live-/Track-Datenpfade.

## A10 – Adaptive Grafikqualität und Performance

**Ziel:** gemeinsame Grundlage für stabile, flüssige, zugängliche Grafik auf iPhone, Desktop, Android und langsameren Geräten.

**Implementierung:**
- Zentralen Qualitätscontroller auf vorhandenen Geräte-/Motion-Optionen aufsetzen, kein zweiter widersprüchlicher Schalter. Profile Eco / Balanced / Ultra / Adaptiv (Auto). Eco: niedrige Mesh-/DPR-/Partikeldichte, statische Schatten/Wetter, kein Parallax; Balanced: mittlere LOD, selektive Effekte; Ultra: höchste nachgewiesen unterstützte Detailstufe; Auto startet konservativ, passt automatisch an. Bestehende persönliche Einstellungen behalten; Wahl/Automatik, sichtbarer aktiver Level und Grund der Reduktion, manuell 2D möglich. Reduced-motion unabhängig vom Qualitätsprofil und ohne Override durch Ultra.
- GPU-Fähigkeiten/WebGL-Kontext, Viewport, DPR, Framezeit (rolling window), Speicher-/Netzindikatoren soweit im Browser verfügbar, Gerätezustand ohne Fingerprinting oder persistente personenbezogene Telemetrie. Qualitätsänderung hysteretisch (z. B. erst nach mehreren Sekunden stabiler Last, Downgrade bei anhaltender Überschreitung; Upgrade nur nach längerem stabilen Fenster), keine Oszillation, keine abrupten Mesh-/Kameraverluste. Zielwerte 60/30 FPS wie oben; keine Batteriedaten voraussetzen, die Safari nicht bereitstellt.
- Gemeinsamer Scheduler: RAF nur bei aktiver/animierter sichtbarer Szene, visibilitychange/IntersectionObserver, Cancel/Dispose, Kontextverlust-/Recovery, Tile-Request-Priorität nach Viewport, Abort, bounded LRU, GPU-Buffers/Textures löschen, Workers für schwere Datentransformation; keine Mehrfach-RAF für gleiche Karte. Decode-/Upload-Budget pro Frame, lazy load, responsive Images und progressive visuelle Fallbacks.
- Instrumentierung: Dev-/Testmodus mit Framezeitverteilung, Dropped Frames, Anzahl aktiver RAF/Renderer/Tilejobs, Payload, Kalt-/Warmstart; lokale synthetische Daten und anonymisierte Leistungsmetriken ohne private Koordinaten, keine neue kostenpflichtige Telemetrie. Dokumentierte Szenarien: Landing→App, Zoom/Pan, 3D-Relief, 100k+ Punkte, Replay, alle Wettereffekte, mehrere Tabs, Background, Low-net, Recover. Bestehende Lighthouse-/Mobile-/Browser-/Backend-Tests erweitern statt reduzieren.
- Qualitäts-/Motion-/WebGL-Fallbacks auf jeder Ansicht; 2D-Funktionen und bestehende Rechte/Tokens bleiben. Profilwechsel atomar, Konfig-Migration versioniert; Rollback über Feature-Schalter und normales Releaseverfahren.

**Abnahme:** vergleichbare Messmatrix Referenzgeräte/Browser, p50/p95/Framezeiten und Peak-Speicher, keine ansteigenden Renderer-/RAF-Zahlen bei wiederholter Navigation, 5 Kontextverlust-/Recovery-Zyklen soweit Tests dies erlauben, keine Leaks/Animationen in Hintergrundtabs, Reduced Motion durchgängig, 2D und Offline nutzbar; dokumentierte Zielabweichungen. A10 ist interner Startpunkt und Querschnittsaufgabe für A01–A09.

## Reihenfolge, Freigabepunkte und Übergabe

Vorgeschlagene Umsetzungsreihenfolge innerhalb O07 (keine Änderung der globalen O-/R-Roadmap):
1. A10 Grundgerüst + Baseline, A05 Motion-Tokens/Regressionen (parallel bearbeitbar, gemeinsame Schnittstellen vorher definieren).
2. A01 regionale Pilotdaten und Relief-LOD, A02 Gebäude/Oberflächen, A03 Licht.
3. A04 Kamera, A07 Wetter; A06 Statistik nach Datenverträgen und in Abstimmung mit O08–O10.
4. A08 Landingpage und A09 Playback/Videoexport; A10 Abschlussmessung und reale Geräteabnahme.

**Jede KI/Implementierungssitzung:** zuerst aktuellen Vault/Repo-Stand, lokale AGENTS-Regeln und offene PRs prüfen; Plan gegen Code abgleichen, bestehende Arbeit schützen. Für jedes Paket eigene Branch/PR, kleine reversible Commits, Ist- und Soll-Verhalten, betroffene Dateien/APIs, Testfixtures, Vorher-/Nachher-Screenshots, Messergebnisse und bekannte Grenzen angeben. Falls neue Quellen/APIs relevante Kosten, Datenschutz, Speicher-/Ressourcenbedarf oder Lizenzänderungen verursachen: separat fragen, keine ungeklärte Aktivierung. Datenmigrationen nur mit isolierten Tests/Backup/Recovery und Freigabe; reine Grafikarbeit bevorzugt ohne DB-Migration. Fehlgeschlagene oder ausstehende Pflichtchecks blockieren Merge; kein Direktpush, kein Force-Push, kein Test-Bypass. Normales CI-/Release-Verfahren, Live-Health und funktionale Regression prüfen. Erfolgreich geprüfte Änderungen nach standing rule mergen, bei Blockern stoppen und ehrlich melden. Vault und Repo nachpflegen; geplant, implementiert, getestet und produktiv getrennt markieren.

**Definition of Done (jedes Paket):** klarer Scope und vollständige Akzeptanztests, bestehende Funktionalität und Zugriffstrennung erhalten; relevantes Feature-Flag/Fallback und Rollback; alle Pflichtchecks grün, echte Geräteabnahme soweit für Grafik/Performance erforderlich; dokumentierte Datenquellen/Attribution, Grenzen und gemessene Leistung; keine offenen kritischen Fehler. Ohne belegte Abnahme bleibt Teilstatus (geplant/teilimplementiert/getestet), nicht pauschal „fertig“.
