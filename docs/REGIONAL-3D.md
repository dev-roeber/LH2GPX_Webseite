# Regionale 3D-Daten und Kameraschutz

Der Entwicklungszweig verwendet ohne Regionalpaket weiterhin die bisherigen Datenquellen. Die Programme laden keine amtlichen Bestände herunter. Das mitgelieferte `dist/region.js` enthält eine leere Konfiguration. Der Test erzeugt ein künstliches Raster und ein synthetisches geneigtes Dach.

## Regionalpaket lokal erzeugen

Aus dem Repository-Stamm mit Python 3.12 und uv ausführen. Für einen Ausschnitt mit Meterkoordinaten in ETRS89 / UTM 32N gilt beispielsweise folgender Aufruf. Koordinatensystem und Quellenvermerk müssen zu den tatsächlich verwendeten Daten passen.

```sh
uv run --with-requirements tools/region-requirements.txt python tools/region-test.py
uv run --with-requirements tools/region-requirements.txt python tools/region.py ./regional-output \
  --dem ausschnitt.tif --city gebaeude.gml --crs EPSG:25832 --credit "Quellenvermerk des Datenanbieters"
```

Das Ziel muss neu sein. Beide Quelldateien sind einzeln nutzbar. Vor einer Veröffentlichung Lizenz, Namensnennung und tatsächliche Abdeckung prüfen. Für eine lokale Vorschau die erzeugten Dateien flach in eine separate Kopie von `dist` übernehmen. Dabei ersetzt die erzeugte region.js den leeren Platzhalter. Versionskennung des Service Workers beim späteren Paketwechsel aktualisieren.

- **Gelände.** Georeferenziertes Höhenraster in Metern, Band 1. Das Werkzeug schreibt vollständig abgedeckte 256-Pixel-Kacheln im Terrarium-Format für Zoom 14 bis 17. Fehlende Kacheln verwenden den globalen Bestand, bei höheren Zoomstufen mit passendem Ausschnitt der übergeordneten Kachel. Ziel ist eine überschaubare Region mit höchstens 1024 Kacheln je Stufe.
- **Gebäude.** Unterstützt werden CityGML-Gebäude mit GroundSurface und RoofSurface, äußeren Polygonringen und dreidimensionaler posList. Die Karte nähert Dachneigungen durch maximal 16 gestapelte Höhenstufen an. Innenringe, XLinks und andere Geometrien sind von diesem Konverter nicht abgedeckt. Das GeoJSON ist auf 50000 Schichten begrenzt. Überschneidungen mit der globalen Bebauung auf dem Zielausschnitt prüfen.
- **Kamera.** Die App und die Landeseite verwenden die Kamerametriken von MapLibre. Die Korrektur nutzt vier Geländeproben und die maximale Höhe geladener Gebäudedaten. Ungeladene Hindernisse und Gelände zwischen den Proben bleiben Grenzen des Verfahrens. Kamerafahrten mit steilen Hängen und hohen Gebäuden auf realer Hardware prüfen.
- **Höhenband.** Das interaktive 3D-Streckenlabor stellt relative Höhen als farbiges Band dar. Ohne Höhenwerte bleibt die Bodenspur. Das Band verwendet die normalisierten Höhen der jeweiligen Szene.

Der Stand enthält keine amtlichen DGM1- oder LoD2-Daten und keine Änderung der produktiven Serverkonfiguration.
