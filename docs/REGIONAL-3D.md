# Regionale 3D-Daten und Kameraschutz

Außerhalb der amtlichen Gebiete gilt weltweit das Terrarium-Modell (ca. 30 m, Oberfläche mit Bewuchs). Im Pilotgebiet Harz liegen amtliche 1-m-Daten bei.

## DGM1-Pilot Harz

- **Quelle.** LGLN Niedersachsen, STAC-Sammlung `dgm1`, Befliegung 2018, 16 Kacheln zu 1 km². Lizenz CC BY 4.0, Lagebezug EPSG:25832, Höhenbezug DHHN2016, NoData −9999. Dateinamen und SHA-256 stehen in `docs/dgm-pilot.json`.
- **Ausgabe.** `dist/dgm-{z}-{x}-{y}.webp`, verlustfrei, Terrarium-Kodierung, Zoom 14 bis 16, Höhenschritt 0,125 m. Am Rand blendet das Werkzeug über 150 m ins weltweite Modell, dadurch gibt es keine Stufe. Fehlende Werte werden nie zu 0 m.
- **Auswahl.** `region.js` kennt jede vorhandene Kachel und das Rechteck mit reinen DGM-Werten. Fehlt eine Kachel, springt das weltweite Modell ein. Die Anzeige nennt immer die wirklich verwendete Quelle.
- **Vergleich mit GPS.** GPS-Höhen beziehen sich je nach Gerät auf das Ellipsoid oder ein Geoidmodell. Das Werkzeug zeigt den Unterschied und korrigiert nichts.

```sh
uv run --with rasterio --with pillow --with numpy python tools/dgm_pilot.py ./dgm-out --cache ./dgm-cache --install dist
node scripts/cache-release.cjs
```

## Oldenburg, Wesermarsch und Ammerland

- **Umfang.** 1.822 Kilometerquadrate, Grenzen in `tools/geo_region.geojson` (© OpenStreetMap-Mitwirkende, ODbL). Befliegung 2020 und 2021, Lizenz und Höhenbezug wie im Harz.
- **Ablage.** Nicht im Repo, sondern auf dem Server unter `/var/www/lh2gpx/geo`, ausgeliefert als `/geo/` (`deploy/enable-geo.sh`, einmalig mit sudo). Freigeschaltet am 22.12.2026: 20.118 Geländekacheln, 2.963 Gebäudekacheln mit 348.575 Gebäuden, 298 MB.
- **Dateien.** `t/{z}/{x}/{y}.webp` (Gelände, Zoom 14 bis 16), `r/{x}/{y}.gz` (Gebäude, Zoom 15), `index.json` (vorhandene Kacheln). Fehlt etwas davon, zeigt die Karte das weltweite Gelände und die OSM-Gebäude.
- **Erzeugen.** Jeder Schritt lässt sich abbrechen und fortsetzen, Rohdaten werden nach Gebrauch gelöscht:

```bash
cd tools && for s in plan terrain roofs index; do
  uv run --with rasterio --with pillow --with numpy --with mapbox-earcut --with pyproj python ni_geo.py ../geo $s --work ../geo-work
done
```

## LoD2-Pilot Harz

- **Quelle.** LGLN Niedersachsen, LoD2 (CityGML 1.0), 9 Kacheln, Stand Juni 2024, Lizenz CC BY 4.0 steht in jedem Gebäude. Höhenbezug DHHN2016 wie beim DGM1. Adressen und SHA-256 stehen in `docs/lod2-pilot.json`.
- **Ausgabe.** `dist/lod2-harz.json` mit Kennung, Bodenhöhe, Gebäudehöhe, Dachform sowie Dach- und Wanddreiecken in Zentimetern. Keine Adressen, Funktionen oder Eigentümerangaben.
- **Darstellung.** `dist/lod2.js` zeichnet eine eigene MapLibre-Ebene. Die Überhöhung hebt nur den Boden, nie den Baukörper. Wände reichen unsichtbar 3 m in den Boden. Farben sind frei gewählt.

```sh
uv run --with mapbox-earcut --with numpy --with pyproj python tools/lod2_pilot.py ./lod2-gml
node scripts/cache-release.cjs
```

Weitere Gebiete brauchen eine eigene Entscheidung: etwa 0,25 MB je km² liegen im Repository und auf dem Server.

## Regionalpaket lokal erzeugen

Aus dem Repository-Stamm mit Python 3.12 und uv ausführen. Für einen Ausschnitt mit Meterkoordinaten in ETRS89 / UTM 32N gilt beispielsweise folgender Aufruf. Koordinatensystem und Quellenvermerk müssen zu den tatsächlich verwendeten Daten passen.

```sh
uv run --with-requirements tools/region-requirements.txt python tools/region-test.py
uv run --with-requirements tools/region-requirements.txt python tools/region.py ./regional-output \
  --dem ausschnitt.tif --city gebaeude.gml --crs EPSG:25832 --credit "Quellenvermerk des Datenanbieters"
```

Das Ziel muss neu sein. Beide Quelldateien sind einzeln nutzbar. Vor einer Veröffentlichung Lizenz, Namensnennung und tatsächliche Abdeckung prüfen. Für eine lokale Vorschau die erzeugten Dateien flach in eine separate Kopie von `dist` übernehmen. Dabei ersetzt die erzeugte region.js die mitgelieferte Datei samt Pilotgebiet. Versionskennung des Service Workers beim späteren Paketwechsel aktualisieren.

- **Gelände.** Georeferenziertes Höhenraster in Metern, Band 1. Das Werkzeug schreibt vollständig abgedeckte 256-Pixel-Kacheln im Terrarium-Format für Zoom 14 bis 17. Fehlende Kacheln verwenden den globalen Bestand, bei höheren Zoomstufen mit passendem Ausschnitt der übergeordneten Kachel. Ziel ist eine überschaubare Region mit höchstens 1024 Kacheln je Stufe.
- **Gebäude.** Unterstützt werden CityGML-Gebäude mit GroundSurface und RoofSurface, äußeren Polygonringen und dreidimensionaler posList. Die Karte nähert Dachneigungen durch maximal 16 gestapelte Höhenstufen an. Innenringe, XLinks und andere Geometrien sind von diesem Konverter nicht abgedeckt. Das GeoJSON ist auf 50000 Schichten begrenzt. Überschneidungen mit der globalen Bebauung auf dem Zielausschnitt prüfen.
- **Kamera.** Die App und die Landeseite verwenden die Kamerametriken von MapLibre. Die Korrektur nutzt vier Geländeproben und die maximale Höhe geladener Gebäudedaten. Ungeladene Hindernisse und Gelände zwischen den Proben bleiben Grenzen des Verfahrens. Kamerafahrten mit steilen Hängen und hohen Gebäuden auf realer Hardware prüfen.
- **Höhenband.** Das interaktive 3D-Streckenlabor stellt relative Höhen als farbiges Band dar. Ohne Höhenwerte bleibt die Bodenspur. Das Band verwendet die normalisierten Höhen der jeweiligen Szene.

Der Stand enthält keine Änderung der produktiven Serverkonfiguration.
- **Geoid.** `dist/geoid.png`: EGM96 (NGA, gemeinfrei) aus `us_nga_egm96_15.tif` von cdn.proj.org, auf 1° ausgedünnt, Grauwert = (Undulation + 110) × 1,25. Nur zur Erklärung von GPS-Höhen, nicht zur Korrektur.
