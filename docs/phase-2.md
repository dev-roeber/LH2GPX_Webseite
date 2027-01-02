# Phase 2 · Web, Datenbank und mobile Schnittstellen

## Geprüfter Betriebsstand am 20.12.2026

[Phase 1, PR #111](https://github.com/dev-roeber/LH2GPX_Webseite/pull/111) ist seit 17:43 MEZ mit `b926bff14dfed174224b12b880ea93f0531c92f1` auf der Website und allen fünf Web1-Diensten aktiv. Schema 026. Der WebKit-Lauf auf main war im zweiten Versuch erfolgreich. Nach Aktivierung wurden der öffentliche Dateistand, die Bereitschaft der API, die Anmeldeanbieter und der isolierte Release-Test geprüft. Die [iOS-Simulator-CI](https://github.com/dev-roeber/iOS-App/actions/runs/50646310304/attempts/2) auf `66048d4` und der [Android-Build](https://github.com/dev-roeber/devroeber_android/actions/runs/50652023176) auf `a07e7be` waren erfolgreich. Android erzeugte das Artefakt LH2GPX-debug. E-Mail-Funktionen sind vertagt.

## Entwicklungszweig Phase 2

- **R02** führt den Serverimport mit blockweiser Pause, Fortsetzung, erneuter Offset-Abfrage nach Verbindungsfehlern und optionaler Vorschau fort. Nach Abschluss des Uploads arbeitet der Server unabhängig vom Browser weiter. Die Übernahme kann aus der Importliste erfolgen. Der erneute Aufruf mit `?retry=1` liefert nach erfolgreicher Übernahme die gespeicherten Zähler. Ohne diesen Parameter bleibt der bisherige HTTP-409-Vertrag erhalten.
- **R03** übernimmt die relevanten Änderungen aus W3 und W4. Fotoänderungen durch Privatzonen laufen paginiert über den Änderungsfeed. In der Geräteverwaltung gelten getrennte Freigaben für Live-Standorte und Abgleich. Der Zwei-Geräte-Test nutzt synthetische API-Clients. Siehe [Abgleichbericht](ABGLEICH-W3.md).
- **R06** behält den bisherigen Stream bei. `GET /api/v1/live/stream?details=true&slot=1` liefert zusätzlich an Position 5 des Arrays Geräteinformationen und bis zu 256 sichtbare Punkte des letzten zusammenhängenden Abschnitts. Slot 1 bis 3 ist optional. Der Client kann pro Fix `accuracy_m` und pro Batch `battery_percent` übermitteln. Fehlende Messwerte bleiben leer. Seit 2.54.0 nennt `details.track` die laufende Strecke, die Website lädt sie über `/api/v1/tracks/{id}` ganz nach. `details.others` enthält den letzten sichtbaren Standort der übrigen Geräte (höchstens 24 Stunden alt).
- **R04** ergänzt versionierte Statistik-Caches pro Konto, Jahr und Zeitzone, progressive Darstellung und eine gekachelte Heatmap für große Konten ab 100.000 Punkten bei ungefilterter Gesamtansicht. Die lokale Darstellung bleibt für Filter und als Fallback erhalten. Auf Mobilgeräten startet die Gastseite ohne die Anwendungskarte. Die mobile Lighthouse-Prüfung umfasst jeweils drei Messungen für Einstieg und Login.

## Prüfung und Freigabe

65 Backend-Tests mit isoliertem PostGIS, Schema- und Restore-Test, 32 Webtests. Der synthetische Test mit `POINTS=10000000` prüft den Import-Worker im JavaScript-Test einschließlich Abbruch und Wiederaufnahme. Er belegt keinen vollständigen Datenbankimport dieser Größe.

Für die Aktivierung müssen das Backup, die Laufzeit des Fotoabgleichs, Migration 027, die API und die zusätzliche authentifizierte Kachelroute in Caddy gemeinsam geprüft werden. Keine Migration in Produktion durch diesen Branch. Bei einem Rollback den bisherigen Stand der Routen und der Dienste wiederherstellen und die Versionsprüfung des alten Release-Skripts berücksichtigen. Keine Datenbankänderungen automatisch rückgängig machen.

Offen bleiben insbesondere die Prüfung echter Android- und iOS-Exporte, Lasttests mit mehreren großen Serveraufträgen, Mobilbudgets auf echter Hardware, Gerätesynchronisierung bei Netzwechsel und ein vollständiger historischer Live-Player. Kein Produktionsnachweis für Phase 2.
