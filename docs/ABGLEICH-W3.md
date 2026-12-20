# LH2GPX · Abgleich zwischen Android, iOS und Web

Stand 20.12.2026. Entwicklungszweige, keine Produktionsfreigabe. Geprüft wurden die Änderungen an [Android bf7aee4](https://github.com/dev-roeber/devroeber_android/tree/bf7aee4), [iOS cace9c1](https://github.com/dev-roeber/iOS-App/tree/cace9c1) und [Web 142b715](https://github.com/dev-roeber/LH2GPX_Webseite/tree/142b715). Der Bericht deckt die Datenwege und die zugehörigen Bedienabläufe ab. Die Prüfung umfasst keine vollständige Abnahme aller Ansichten auf realen Geräten.

## Was beim Abgleich passiert

Im Web unter **Meine Daten → Geräte verwalten** einen Code erzeugen, die Kopplung in der App unter **Konto** starten, im Browser bestätigen und **App-Abgleich erlauben**. Die Erlaubnis zum Empfang von Live-Standorten ist davon unabhängig. **Jetzt abgleichen** aktualisiert die Daten. Android kann Webdaten beim Start und über WorkManager im Hintergrund abrufen. Beide Optionen sind zunächst ausgeschaltet. Unter Android werden lokale Originalaufnahmen nur nach ausdrücklicher Bestätigung hochgeladen. Die Webkopie kann durch Privatzonen weniger Punkte enthalten.

| Aktion | Schnittstelle unter /api/v1 | Ergebnis und Grenzen |
|---|---|---|
| Gerät koppeln | devices/claim, devices/pairings/{id}/confirm, devices/{slot}/sync | Beide Apps verwenden Gerätezugänge. Android unterstützt Codeeingabe. iOS bietet auch QR-Scan. |
| Änderungen lesen | sync/changes | Typ, ID, Löschmarker und Cursor. Android schreibt eine Seite und ihren Cursor gemeinsam. Ein gespaltener Download wird erst nach Abschluss als Webkopie angezeigt. |
| Strecke laden | sync/tracks/{id}/points | Android lädt Seiten zu 2000 Punkten. Die Fortsetzung verwendet Segment und Sequenz. iOS verwendet je nach Umfang auch Sammelabrufe. |
| Strecke senden | PUT sync/tracks/{client} | Wiederholungen verwenden dieselben Punktnummern. Android speichert bestätigte Paketgrenzen für einen erneuten manuellen Versuch. |
| Strecke löschen | DELETE sync/tracks/{id} | Löscht im Webkonto. Der nächste Abgleich übernimmt den Löschmarker. Ein Android-Original bleibt im lokalen Bestand. |
| Privatzone | sync/zones und privacy | Der Server filtert Koordinaten. Android kann eine Zone mit 100 m Radius am letzten sichtbaren Punkt erstellen. Bezeichnungen im Browser bleiben lokal. |
| Foto | sync/photos/{id} | Android lädt Bilder einzeln auf Anfrage und sendet neu kodierte JPEGs ohne EXIF mit dem Auswahldatum. Originalzeit, Orientierung und Ortszuordnung auf Geräten prüfen. |
| Darstellung | sync/settings und settings | Einheit und Design werden je Schlüssel aktualisiert. Gleichzeitige Änderungen desselben Schlüssels haben keine Konfliktansicht. |
| Statistik | sync/stats/0000 | Android zeigt Gesamtwerte und lokale Streckenwerte. Jahresdetails und alle Auswertungen sind noch nicht gleichwertig. |

## Befunde und Prüfungen

| Risiko | Änderung | Beleg |
|---|---|---|
| Neue iOS-Kopplung konnte den bisherigen Datenordner samt Warteschlange übernehmen | Neuer Speicherbereich beim Entkoppeln. Alte Aufnahmen vorher sichern. | SyncCoreTests prüft getrennte Ordner und erneutes Öffnen. |
| iOS meldete bei leerer Warteschlange bereits Erfolg | Eigene Anzeigen für Fehler, offenen Download und fehlenden Erstabgleich | SyncCoreTests prüft Rücksetzung und stillstehenden Cursor. |
| Kurze Lücken konnten auf der Karte als Linien erscheinen | Sequenzwechsel trennen Strecken in iOS-Karte, Analytics und Linienexporten sowie Android-Skizze und Distanz | Test mit fehlendem Zwischenpunkt auf beiden Plattformen |
| Bei einer Zonenänderung wurden höchstens 5000 Fotostandorte neu gemeldet | Migration 027 (W3 ursprünglich 025) erzeugt reguläre Feed-Einträge und einmalig einen Nachtrag für verortete Fotos | test_sync.py prüft das Seitenlimit und das Verbergen und Wiederanzeigen von Koordinaten. |
| Ein verspäteter Abruf konnte den Browsercache erneut mit alten Kontodaten füllen | Veraltete Ladeergebnisse werden nach dem Leeren verworfen | check.cjs simuliert zwei Antworten in umgekehrter Reihenfolge. |
| Wiederholtes Speichern derselben Zone konnte im Browser einen zweiten Eintrag erzeugen | Vorhandene Server-ID aktualisieren und Schaltfläche während der Anfrage sperren | Quellcodeprüfung, zusätzlicher Browserfall offen |
| Android konnte bisher keine Webstrecken übernehmen | Eigene SQLite-Kopie, Vollabgleich, Fortsetzung und Löschungen | MirrorTest prüft Unterbrechung nach 2000 Punkten, zweiten Gerätebestand und Transaktionsfehler. |

[Backend-Test mit zwei Gerätezugängen](../backend/tests/test_cross_device.py) verwendet eine synthetische Websitzung, zwei separate Tokens und eine isolierte PostGIS-Datenbank. Er prüft die Freigabe, 1001 Punkte mit wiederholtem erstem Paket, den Seitenwechsel, Einstellungen, JPEG, Zonenfilter, Löschmarker und selektiven Widerruf. Die nativen Apps laufen bei diesem Test nicht mit.

## Geprüfter Stand vom 20.12.2026

[57 Backend-Integrationstests](https://github.com/dev-roeber/LH2GPX_Webseite/actions/runs/50588356780) sowie [32 Webtests, Benchmark und Browserprüfungen](https://github.com/dev-roeber/LH2GPX_Webseite/actions/runs/50588356813) bestanden. In einem separaten PostGIS-Test wurden 5002 verortete Fotodatensätze nachgetragen. Beim Anlegen und Entfernen der Zone wurden jeweils 5001 betroffene Einträge aktualisiert. Der Eintrag des zweiten Kontos blieb unverändert. Das war ein Datenbanktest mit synthetischen Daten.

## Offene Abnahme vor dem Rollout

1. Migration 027 (W3 ursprünglich 025) in einer Staging-Kopie mit vielen Fotos testen. Laufzeit, Sperren und Feed-Größe erfassen. Vorher sichern. Erst nach geprüfter Migration die API wechseln.
2. Android und iPhone mit einem Testkonto verbinden. Eine Aufnahme je Richtung senden, während eines Pakets das Netz wechseln, neu starten und sichtbare Zeitstempel sowie Punktzahlen vergleichen.
3. Eine Zone bei ausgeschaltetem WLAN ändern. Nach erneutem Abgleich Karte, Detailansicht, Fotos und Exporte vergleichen. Test mit mehr als 5000 verorteten Fotos wiederholen.
4. App-Abgleich eines Gerätes widerrufen, lokale Originale und Zugriff des anderen Geräts prüfen. Das erste Gerät trennen, neu koppeln und sicherstellen, dass kein alter Auftrag an ein anderes Konto geht.
5. Hintergrundbetrieb, Speichergrenzen, Akku, größere Schrift, TalkBack, VoiceOver und Tablet-Layouts prüfen. Android lädt die ausgewählte Strecke vollständig in den Arbeitsspeicher.
6. Android fehlen dauerhafte automatische Wiederholungen im Hintergrund, vollwertige Karten-, Live-, Datei- und Fotoabläufe und vollständige Statistikansichten. Eine automatische Übertragung privater Originalaufnahmen ist nicht aktiviert.

## Vorschläge

- **Abgleichprotokoll** mit Zeitpunkt, offenen Paketen, abgelehnten Änderungen und Wiederholen pro Eintrag. Keine Koordinaten im Protokoll.
- **Privatsphäre-Vorschau** mit getrennten Darstellungen für Original, Webkonto und Export sowie Anzahl ausgeblendeter Punkte.
- **Konfliktansicht** bei gleichzeitigen Änderungen derselben Einstellung. Vor dem Überschreiben beide Werte mit Gerät und Zeitpunkt anzeigen.
- **Lokale Sicherung vor dem Entkoppeln** mit Dateiexport und anschließender Prüfung, ob alle noch nicht übertragenen Strecken enthalten sind.
