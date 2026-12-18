# Sync-API iOS-App ↔ Webkonto (v1)

Der Server ist die Quelle der Wahrheit. Die App hält eine lokale Kopie und eine Warteschlange.

## Anmeldung
- QR-Pairing wie beim Tracker (`/api/v1/devices/claim`), danach erlaubt der Besitzer auf der Website „App-Abgleich“ für das Gerät (`POST /api/v1/devices/{slot}/sync?enabled=true`).
- Jede Anfrage: `Authorization: Bearer <Geräte-Token>`, `Origin: https://lh2gpx.devroeber.de`, `X-Web1: 1`.
- `401` = Gerät entfernt oder Abgleich aus: lokale Kontodaten behalten, Sync pausieren, Hinweis zeigen.
- Limits: 600 Anfragen/min, 300/min für schwere Abrufe (Punkte, Fotos, Statistik). `429` mit `Retry-After`.
- Ab Phase 4 ersetzt die Konto-Anmeldung den Geräte-Token; Endpunkte bleiben.

## Ablauf eines Abgleichs
1. **Ziehen:** `GET /sync/changes?after=<cursor>&limit=500` wiederholen, solange `more` true ist. Cursor erst speichern, wenn die Seite lokal übernommen ist. Leerer Cursor = alles.
   - Einträge `{kind, id, deleted, …}` mit `kind` = `track | photo | zone | settings`.
   - `deleted: true` → lokal löschen (Server gewinnt).
   - `track`: `client, first, last, points` (ms seit 1970, nur sichtbare Punkte). Punkte neu laden: `GET /sync/tracks/{id}/points`; beim ersten Abgleich alle auf einmal mit der Null-UUID `GET /sync/tracks/00000000-0000-0000-0000-000000000000/points` (NDJSON, eine Zeile `{track, points}` pro Strecke) → `[[segment, seq, ms, lat, lon, höhe], …]`. Eine neue Privatzone meldet betroffene Strecken erneut.
   - `photo`: `client, taken, day, name, track, lat, lon` (Ort `null`, wenn in einer Privatzone). Bild: `GET /sync/photos/{id}` (JPEG, max. 1600 px).
   - `zone`: `lat, lon, radius`. `settings`: `data` (JSON-Objekt), `changed`.
   - Änderungen laufender Importe erscheinen erst nach deren Abschluss.
2. **Schieben** (Warteschlange, je Eintrag Wiederholung mit Backoff):
   - Strecke: `PUT /sync/tracks/{client_id}` `{start, points:[{lat, lon, time, altitude?}]}` mit max. 2000 Punkten; `seq = start + index`. Bereits gespeicherte Punkte (gleiche Zeit und Ort, auch live gesendete) werden übersprungen. Antwort `{track, stored}`.
   - Foto: `POST /sync/photos/{client_id}?taken=<ISO mit Zone>&lat=&lon=&name=`, Body = JPEG/PNG ≤ 8 MB. Wiederholung liefert `duplicate: true`.
   - Löschen: `DELETE /sync/tracks/{id}`, `DELETE /sync/photos/{id}`, `DELETE /sync/zones/{id}`.
   - Privatzone: `POST /sync/zones` `{lat, lon, radius}`. Einstellungen: `PUT /sync/settings` (ganzes Objekt, ≤ 8 KB).
3. **Statistik:** `GET /sync/stats/{jahr}?tz=Europe/Berlin` (dieselbe Engine wie die Website), nach Streckenänderungen neu laden.

## Regeln
- Erst ziehen, dann schieben. Konflikte löst der Server: der Feed überschreibt die lokale Kopie.
- Große Datenmengen (Punkte, Fotos) standardmäßig nur im WLAN, per Einstellung auch über Mobilfunk.
- iCloud ist vorerst nicht vorgesehen; das Datenmodell (stabile Server-IDs plus `client_id`) lässt es später zu.
