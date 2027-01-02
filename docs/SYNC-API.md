# Sync-API iOS-App ↔ Webkonto (v1)

## Gemeinsame Mitteilungen · 31.12.2026 (Migration 037)

Server, Website und beide Apps zeigen dieselbe Liste. Gelesen oder verworfen gilt überall und wird nie zurückgenommen.

- **Austausch:** `POST /sync/changes?tz=Europe/Berlin` mit `{"notices": [ … ]}` (0 bis 50 Einträge, sonst 422). Antwort `{"notices": [ … ]}` = ganze Liste des Kontos, höchstens 200, neueste `due` zuerst. Eine leere Liste senden heißt nur abrufen. Mehr braucht eine App nicht.
- **Nur lesen:** `GET /sync/changes?include_notices=true&tz=…` liefert zusätzlich `notices`. Ohne den Schalter bleibt der Feed unverändert, eine neue Art im Feed selbst gibt es nicht. Der Cursor ist davon unabhängig.
- `tz` ist die Zeitzone des Geräts (IANA-Name). Fehlt sie, gilt UTC.
- **Eintrag senden:** `key` (Pflicht), `title` (1–120 Zeichen, nur zum Anlegen), `body` (≤ 500), `link` (≤ 120), `due` (ISO mit Zone, sonst jetzt; höchstens 90 Tage alt und 366 Tage voraus), `read`, `dismissed`. Gibt es den Schlüssel schon, bleiben Text und Zeit des Servers, nur `read`/`dismissed: true` werden übernommen. `false` ändert nichts. Ohne `title` wird nichts angelegt. Wiederholen ist harmlos.
- **Eintrag erhalten:** `key, kind, title, body, link, created, due, read, dismissed`. `kind` ist der Teil des Schlüssels vor dem Doppelpunkt. Eine eigene `id` gibt es nicht, der Schlüssel ist eindeutig je Konto. `dismissed` setzt auch `read`. Unbekannte `kind` und `link` anzeigen, nicht abbrechen.

| Schlüssel | Wer legt an | `due` | `link` | Signal am Gerät |
|---|---|---|---|---|
| `memory:JJJJ-MM-TT` (Tag der Anzeige) | Server, 7 Tage im Voraus | 9 Uhr Ortszeit (`tz`) | `day=JJJJ-MM-TT` (Tag von damals) | alle Geräte |
| `month:JJJJ-MM` (Monat, **über den** berichtet wird) | Server, vom 1. bis 7. des Folgemonats | am 1. um 9 Uhr | `month=JJJJ-MM` | alle Geräte |
| `import:<id>:done`, `import:<id>:failed` | Server | sofort | `import=<id>` | alle Geräte |
| `recording:<client-UUID der Aufnahme>` | Gerät (Aufnahme unterbrochen) | sofort | `track=<client-UUID>` | nur das Gerät selbst |
| `autostart:<client-UUID der Aufnahme>` | Gerät (automatisch gestartet) | sofort | `track=<client-UUID>` | nur das Gerät selbst |

Schlüssel: `^[a-z][a-z_]{0,19}:[A-Za-z0-9:._-]{1,80}$`, UUIDs klein geschrieben.

- **Anzeigen:** Einträge mit `due` in der Zukunft als lokale Mitteilung mit dem Schlüssel als Kennung vormerken, in der Liste noch nicht zeigen. Ein Signal gibt es nur, wenn der Eintrag weder gelesen noch verworfen und höchstens 24 Stunden fällig ist, je Schlüssel und Gerät nur einmal.
- **Aufräumen:** Ist ein Eintrag gelesen oder verworfen oder fehlt er in der Antwort, vorgemerkte und gezeigte lokale Mitteilung mit diesem Schlüssel entfernen.
- **Ohne Netz:** Eine App darf `memory` und `month` selbst berechnen (gleicher Schlüssel, gleiche Uhrzeit) und reicht sie erst ein, wenn sie gezeigt, gelesen oder verworfen wurden. Der Server nimmt für `memory` nur Wege am **gleichen Datum** eines früheren Jahres ab 300 m Tagesstrecke, keine Tage daneben. Am 1. eines Monats ohne Weg im Vormonat gibt es keinen Bericht.
- **Schalter** für das ganze Konto über `PUT /sync/settings`: `notice_memory: false` und `notice_month: false` schalten Rückblick und Monatsbericht ab (fehlend = an).
- Einträge bleiben 90 Tage nach `due`, höchstens 500 je Konto. Texte sind deutsch und enthalten keine Orte.
- Website: gleicher Austausch mit Sitzung unter `POST /settings?tz=…`.
- Einen Push vom Server gibt es nicht. Geräte gleichen beim Öffnen und in ihrem üblichen Hintergrundtakt ab.

## Streckennamen und Pausen · 01.01.2027 (Migration 038)

- **Name setzen:** `POST /sync/changes` nimmt zusätzlich `names: [{track, name}]` an (höchstens 50). `track` ist die Strecken-ID des Servers oder die `client_id` der App, `name` höchstens 80 Zeichen ohne Steuerzeichen, leer löscht ihn. `notices` darf fehlen.
- Die Antwort enthält dann `renamed` mit den übernommenen IDs, so wie sie gesendet wurden. Fehlt eine ID, kennt der Server die Strecke noch nicht: nach dem Hochladen erneut senden. Der letzte Schreiber gewinnt.
- **Name lesen:** `track` im Änderungsfeed enthält `name` (`null` = keiner). Jede Umbenennung meldet die Strecke neu.
- **Website:** `GET /records/{jahr}` enthält `names: {track_id: name}` für die Strecken des Jahres. Umbenannt wird mit `names` an `POST /settings` (angemeldet, gleiche Regeln und Antwort wie oben).
- **Pause in einer Aufnahme:** Die App lässt nach einer Pause eine Sequenznummer aus. Der Server verbindet nur unmittelbar folgende Nummern, Strecke und Zeit der Pause zählen also nicht.
- **Ziele:** `goal_week` (ab Montag) und `goal_month` in Metern über `PUT /sync/settings`, fehlend = kein Ziel.

## Aktueller Vertragsnachtrag · 21.12.2026 (produktiv seit `acd4200`)

- `GET /sync/changes?include_imports=true`: optional zusätzlich `imports` (max. 100 aktive/jüngere Aufträge, u. a. id, name, state, points, size, received, phase, progress, error). Nur autorisierte Geräte; lesend, Cursor/übrige Antwort unverändert. Ohne Flag unverändert.
- `PUT /sync/tracks/{client_id}?strict=true`: vorhandene Sequenz mit abweichender Zeit oder Koordinate liefert HTTP 409 (`sequence_conflict`), keine stillschweigende Überschreibung; unveränderte Wiederholung weiterhin idempotent. Fix akzeptiert optional `accuracy_m` (0–100000), auch bei Live-Ingest. Bei älteren Messungen unbekannt; Rückgabe der bisherigen Punktarrays bleibt unverändert.
- Gzip für Einzelstrecken-Seiten und NDJSON bei explizitem `Accept-Encoding: gzip`; Cache-Control private, no-store. Paging-Grenzen unverändert.
- API/CI-Tests erfolgreich, physische Geräte- und vollständige Konflikt-/Offline-Abnahme offen. Die ursprüngliche 20.12.-Vertragsbeschreibung folgt als Ausgangsstand.

**Geprüft am 20.12.2026 gegen `backend/app/sync.py` und `tracker.py` in `5026836`.** Alle Kurzpfade beginnen mit `/api/v1`. Für Live-Versand und Abgleich gelten getrennte Geräteschalter. Einmalcodes sind 5 Minuten gültig, nach dem Scan bleiben wieder 5 Minuten zum Bestätigen (vor 2.56.0: 120 Sekunden insgesamt). Nach `POST /devices/claim` muss der Besitzer das Gerät im Browser bestätigen. `POST /live/ingest` erwartet eine stabile Batch-UUID, ausdrückliche Zustimmung und 1 bis 256 Punkte.

Einzelstrecken unterstützen `limit` von 1 bis 200000. Zum Fortsetzen `after_segment` und `after_seq` gemeinsam mit den Werten des letzten Punkts senden. Ohne Seiteneinteilung führen mehr als 200000 Punkte zu HTTP 413. Der NDJSON-Abruf mit der Null-UUID liefert sämtliche sichtbaren Strecken. Im Entwicklungszweig W2 kann der Server NDJSON als gzip senden. Der iOS-Zweig begrenzt den Sammelabruf auf vollständig ungeladene Sammlungen mit höchstens 100000 sichtbaren Punkten. Einzelstrecken werden separat geladen.

Der Server ist die Quelle der Wahrheit. Die App hält eine lokale Kopie und eine Warteschlange.

## Anmeldung
- QR-Pairing wie beim Tracker (`/api/v1/devices/claim`), danach erlaubt der Besitzer auf der Website „App-Abgleich“ für das Gerät (`POST /api/v1/devices/{slot}/sync?enabled=true`).
- Kopplung ab Version 2.56.0, alles nur ergänzt (Apps, die nur `code` und `name` senden, koppeln unverändert):
  - `POST /devices/claim` nimmt zusätzlich `platform` (`ios`, `android`) und `model` (bis 48 Zeichen). Antwort zusätzlich `expires_in` und `check` (zweistellige Prüfzahl, die auch die Website zeigt). `409` nennt in `detail`: `unknown`, `expired`, `used`, `full`.
  - `GET /sync/settings` = Stand dieses Geräts, auch vor der Bestätigung: `{state: pending|ready|gone, expires_in, label, check, sync, tracking, account}`. `?wait=20&have=pending` antwortet, sobald sich der Stand ändert, spätestens nach 20 Sekunden.
  - `DELETE /sync/settings` zieht die Anfrage zurück oder trennt das Gerät.
  - Website: `GET /devices?wait=20&have=<rev>` wartet ebenso. `POST /devices/pairings/{id}/confirm` nimmt `{accept, sync, tracking}`, ohne Inhalt wie früher.
  - `/pair#CODE` (Kamera-App) führt über `404.html` auf `pair.html` mit dem Knopf `lh2gpx://pair#CODE`. Die App darf daraus nie ohne „Anfrage senden“ koppeln.
- Jede Anfrage: `Authorization: Bearer <Geräte-Token>`, `Origin: https://lh2gpx.devroeber.de`, `X-Web1: 1`.
- `401` = Gerät entfernt oder Abgleich aus: lokale Kontodaten behalten, Sync pausieren, Hinweis zeigen.
- Limits: je 1.200 Anfragen/min für normale und für schwere Abrufe (Punkte, Fotos, Statistik). Gesamtabgleich und Kontoexport: höchstens 2 gleichzeitig je Konto und 4 insgesamt, Abbruch nach 60 Sekunden ohne Abnahme. Sonst `429` mit `Retry-After`.
- Eine spätere Umstellung der Anmeldung ist geplant. Der Geräte-Token wird aktuell benötigt.

## Ablauf eines Abgleichs
1. **Ziehen:** `GET /sync/changes?after=<cursor>&limit=500` wiederholen, solange `more` true ist. Cursor erst speichern, wenn die Seite lokal übernommen ist. Leerer Cursor = alles.
   - Einträge `{kind, id, deleted, …}` mit `kind` = `track | photo | zone | settings`.
   - `deleted: true` → lokal löschen (Server gewinnt).
   - `track`: `client, first, last, points` (ms seit 1970, nur sichtbare Punkte). Punkte neu laden: `GET /sync/tracks/{id}/points`; bei mehr als einer fehlenden Strecke alle auf einmal mit der Null-UUID `GET /sync/tracks/00000000-0000-0000-0000-000000000000/points` (NDJSON, eine Zeile `{track, points}` pro Strecke) → `[[segment, seq, ms, lat, lon, höhe], …]`. Eine neue Privatzone meldet betroffene Strecken erneut.
   - `photo`: `client, taken, day, name, track, lat, lon` (Ort `null`, wenn in einer Privatzone). Bild: `GET /sync/photos/{id}` (JPEG, max. 1600 px).
   - `zone`: `lat, lon, radius`. `settings`: `data` (JSON-Objekt), `changed`.
   - Änderungen laufender Importe erscheinen erst nach deren Abschluss.
2. **Schieben** (Warteschlange, je Eintrag Wiederholung mit Backoff):
   - Strecke: `PUT /sync/tracks/{client_id}` `{start, points:[{lat, lon, time, altitude?}]}` mit max. 2000 Punkten; `seq = start + index`. Bereits gespeicherte Punkte (gleiche Zeit und Ort, auch live gesendete) werden übersprungen. Antwort `{track, stored}`.
   - Foto: `POST /sync/photos/{client_id}?taken=<ISO mit Zone>&lat=&lon=&name=`, Body = JPEG/PNG ≤ 8 MB. Wiederholung liefert `duplicate: true`.
   - Löschen: `DELETE /sync/tracks/{id}`, `DELETE /sync/photos/{id}`, `DELETE /sync/zones/{id}`.
   - Privatzone: `POST /sync/zones` `{lat, lon, radius}`. Einstellungen: `PUT /sync/settings` als Änderung einzelner Schlüssel. Fehlende Schlüssel bleiben erhalten, `null` löscht. Bis zu 64 Schlüssel pro Anfrage, Schlüssellänge 1–64, maximal 8000 Zeichen nach Python-JSON-Serialisierung für Anfrage und Ergebnis. Auch `PUT /settings` im Webkonto nutzt diese Zusammenführung. Im Entwicklungszweig W2 gibt ein erneuter Aufruf mit gleichem Mittelpunkt und Radius die bestehende Zone des Kontos zurück. Nach 50 Zonen folgt HTTP 409.
3. **Statistik:** `GET /sync/stats/{jahr}?tz=Europe/Berlin` (dieselbe Engine wie die Website), nach Streckenänderungen neu laden.

## Regeln
- Erst ziehen, dann schieben. Konflikte löst der Server: der Feed überschreibt die lokale Kopie.
- Große Datenmengen (Punkte, Fotos) standardmäßig nur im WLAN, per Einstellung auch über Mobilfunk.
- iCloud ist vorerst nicht vorgesehen; das Datenmodell (stabile Server-IDs plus `client_id`) lässt es später zu.

## Entwicklungszweig W3 vom 20.12.2026

Migration 027 (im ursprünglichen W3-Entwurf 025) ist vor dem API-Wechsel erforderlich. Änderungen an Privatzonen erzeugen für betroffene Fotos reguläre Einträge im Änderungsfeed. Auch Fotometadaten zählen zum Seitenlimit. Die bisherige zusätzliche Auswahl von bis zu 5000 Fotos entfällt. Der einmalige Nachtrag stellt die aktuell gefilterten Koordinaten aller verorteten Fotos bereit. Ein Client muss alle Seiten verarbeiten, bevor er den neuen Stand als vollständig anzeigt.

Android liest den Änderungsfeed mit demselben Geräteschlüssel-Verfahren wie iOS. Der Android-Client lädt Punktseiten mit 2000 Zeilen, trennt lokale Originale von der Serverkopie und schreibt die Einheit über PUT /sync/settings. Einheiten und App-Abgleich sind vom Empfang der Live-Standorte unabhängig.
