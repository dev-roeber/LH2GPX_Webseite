# Fehlende Höhen aus Koordinaten · Plan vom 17.12.2026

## Umsetzung am 20.12.2026

`backend/app/elevation.py` liest lokale Copernicus-GLO-30-Kacheln. Live-Eingang und App-Abgleich rufen `sample` auf. Die Sicht `web1.visible` unterscheidet Originalhöhe und Schätzung. Beim Abruf über die Sync-API hat der Originalwert Vorrang. Die Verfügbarkeit aller Kacheln und eine vollständige Nachberechnung des Bestands wurden hier nicht geprüft.

## Ursprüngliche Planung vom 17.12.2026

**Entschieden** – Fehlende Standort-Höhen über Koordinaten ergänzen. Status geplant. Keine Bestandsübertragung. Die aktuelle Karten-Zeitachse zeigt bis dahin bei fehlenden Höhen Distanzbalken.

## Datenquellen und Auswahl

1. [Copernicus DEM](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM) ist ein Oberflächenmodell mit Vegetation und Bauwerken. Empfehlung für devroeber sind regional vorab geladene [GLO-30 Public und GLO-90 GeoTIFFs](https://registry.opendata.aws/copernicus-dem/). Die öffentliche 30-m-Sammlung hat Lücken. Nur bei zulässiger Abdeckung auf 90 m zurückfallen. Rasterweite beschreibt keine vertikale Genauigkeit. Höhenbezug [EGM2008, EPSG 3855](https://developers.google.com/earth-engine/datasets/catalog/COPERNICUS_DEM_GLO30). Ausgabe und Quellenhinweise vor Release gegen die jeweilige [Lizenz und Produktversion](https://copernicus-dem-30m.s3.amazonaws.com/readme.html) prüfen. Release-ID und Prüfsummen festhalten.
2. Bestehende [Terrarium-Kacheln](https://github.com/tilezen/joerd/blob/master/docs/formats.md) für 3D weiterverwenden. Kachelabruf verrät die Region. Keine Vermischung von Quellen ohne Prüfung des vertikalen Bezugs. [Attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) je Quelle.
3. [Open-Meteo Elevation](https://open-meteo.com/en/docs/elevation-api) nutzt GLO-90 und akzeptiert bis zu 100 Koordinaten pro Abruf. Zwei Millionen Punkte ergäben bis zu 20.000 Aufrufe ohne Gruppierung. Kein automatischer Fallback. Wetter-Opt-in umfasst keine Höhenanfragen. Kommerzielle Nutzung gesondert klären.

## Umsetzung nach P7

1. Regionales Rasterpaket aus vorab festgelegten Regionen laden. Keine Downloads anhand privater Strecken. Lokales, schreibgeschütztes Rasterarchiv mit Größenlimit, Manifest und gekacheltem Cache. Bei fehlender Abdeckung Höhe offen lassen. Vor erstem größeren Download Regionen, Plattenbudget und Nutzungsrechte klären.
2. Import und Tracker erhalten gültige Originalwerte inklusive 0 und negativer Werte. Unbekannte Bezugssysteme kennzeichnen. Separater PostgreSQL-Job für Punkte ohne Höhe, gruppiert nach Kachel, mit Checkpoints, RLS und Abbruch. Gast ausschließlich flüchtig unter denselben Gastlimits. Bereits vorhandene lokale Daten nur nach ausdrücklichem Import.
3. WGS84 Länge/Breite in Pixelkoordinaten der konkreten Datei transformieren. Mit GDAL/Rasterio Rastertransform, Pixelzentren, variable Breite und Randnachbarn beachten. Vier gültige Zellen bilinear interpolieren. NoData, Ozeanlücken, ungültige Koordinaten und nicht verfügbare Nachbarn niemals als Null interpretieren. Eindeutiger Schlüssel je Punkt, Modell und Release. Keine Standortwerte in Logs oder gemeinsamen Ergebnis-Caches.
4. Abgeleitete Werte separat über Nutzer-, Track-, Segment- und Punktschlüssel speichern, mit Quelle, Meterwert, Rasterweite, Höhenbezug und Version. Löschkaskade und Speicherkontingent berücksichtigen. Keine Ersetzung der Originale. Bei Widerruf oder Änderung Profil- und Statistikcaches invalidieren.
5. API liefert Höhe und Herkunft pro Punkt. Zeitachse durchgezogen für Original, gestrichelt für Schätzung mit Hinweis „Geländehöhe geschätzt“, Lücken für unbekannte Werte. GPS-Lücken und Privatzonen nicht verbinden. Brücken, Tunnel, Gebäude und Flüge können stark abweichen. Höhengewinn separat glätten, keine Sprünge an Quellenwechseln summieren. Export standardmäßig Original, ergänzte Werte nur auf Wunsch mit Quellenhinweis.

## Abnahme vor Aktivierung

Synthetische Ebene und Kontrollpunkte mit bekanntem Bezug prüfen. Fälle für Küsten, negative Höhen, Kachelränder, Datumsgrenze, Tunnel, gemischte Messwerte und GPS-Lücken. Abweichung gegenüber unabhängigen Referenzen nach Geländeart messen. Isolation, Gastablauf, Crash-Recovery und Netzwerkfreiheit prüfen. Für 25.000 und 2 Mio. synthetische Punkte Laufzeit, Speicher, I/O und Cachetreffer protokollieren. Kein Kapazitätsversprechen.

## Implementierungsstand 17.12.2026

Der Backend-Branch #23 ergänzt einen Offline-Leser. Die Europa-Auswahl auf der Storage Box umfasst 2.300 Kacheln mit 58,08 GB, einschließlich Randgebieten und Inseln. Für den öffentlich verfügbaren weltweiten 30-m-Bestand mit 25 Ergänzungen aus GLO-90 sind es 589,25 GB. Quelle ist das S3-Verzeichnis gemäß tools/inventory.py in backend.

„Mehr → Geländehöhen ergänzen“ erfordert Bestätigung für die lokale Sammlung. An die eigene Domain gehen nur die Koordinaten fehlender Höhen. Messwerte bleiben unangetastet. Temporäre Ansichten für Karte, Zeitachse, 3D-Übergabe, Auswertungen und optional GPX verwenden die ergänzten Punkte. Kein Schreiben ergänzter Punkte in die ursprünglichen Wegdaten. Der öffentliche Endpunkt benötigt noch eine eigene Caddy-Regel, eine Zugriffsbeschränkung, deaktivierte Request-Logs und Lasttests. Bis dahin steht nur die interne API bereit. Keine automatische externe Ausweichanfrage.

## Weltweite Erweiterung · 17.12.2026

Sebastian hat die weltweite Installation auf der Storage Box freigegeben. Der festgelegte Datenstand enthält 26.450 öffentliche GLO-30-Kacheln und 25 ergänzende GLO-90-Kacheln. Unveränderte europäische Dateien werden weiterverwendet. Hinzu kommen 24.175 Dateien mit 531.174.691.063 Bytes. Zusammen 589.253.929.212 Bytes, ohne optionale Nebenprodukte. Offene Ozeane sind nicht flächendeckend enthalten. Die nominale Rasterweite entspricht keiner vertikalen Genauigkeit.

Der Dienst lädt öffentliche Dateien aus einem vorab festgelegten Verzeichnis. Nutzerkoordinaten gehen dabei nicht an den Datenanbieter. Ein Fehler oder eine fehlende Datei ist keine Höhenangabe von null Metern. Die Stichproben auf sieben Kontinenten prüfen die interne API, keine unabhängige Höhenreferenz.
