# Versionen und Änderungen

`releases.json` ist die eine Quelle. Der oberste Eintrag ist die aktuelle Version der Website und des Backends.

## Ablauf bei jeder Änderung an `dist/` oder `backend/`

1. Oben in `releases.json` einen Eintrag anlegen: `version`, `datum`, Titel `de` und `en`, Punkte mit `art` (`neu`, `besser`, `behoben`), `de` und `en`. Kurz und für Besucher verständlich, ohne Dateinamen.
2. Oben in `CHANGELOG.md` den Abschnitt `## <Version> · TT.MM.JJJJ · <Titel>` anlegen, mit den technischen Einzelheiten.
3. `node scripts/version.cjs`, danach wie immer `node scripts/cache-release.cjs`.

Solange ein Stand noch nicht auf `main` ist, den vorhandenen Eintrag ergänzen statt einen zweiten anzulegen.

## Nummern

Erste Zahl: großer Umbau. Zweite: neue Funktion. Dritte: Verbesserung, behobener Fehler, Pflege.
Die Apps haben eigene Nummern. 1.1.0 bis 2.53.1 wurden am 02.01.2027 nachträglich aus `CHANGELOG.md` vergeben, davor gab es die Betas 0.5.0 bis 0.6.0.

## Was automatisch geschieht

- `scripts/version.cjs` setzt die Nummer in `package.json`, `package-lock.json`, `backend/app/version.py`, in den Fußzeilen und im Impressum und schreibt `dist/neuigkeiten.html` und `dist/whats-new.html`. Diese beiden nie von Hand ändern.
- `npm run check` schlägt fehl, wenn etwas davon nicht zusammenpasst.
- Im Pull Request schlägt `unit` fehl, wenn sich `dist/` oder `backend/` (ohne Tests) ohne höhere Version geändert hat.
- Nach dem Zusammenführen legt `.github/workflows/release.yml` Tag und GitHub-Release an.

Live prüfen: Fußzeile der Startseite (Website), `/api/v1/health` (Backend, nur auf dem Server: `curl 127.0.0.1:18762/api/v1/health`).
