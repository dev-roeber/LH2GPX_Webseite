# Web1 auf devroeber

## Abgleich vom 17.12.2026

Vor der Vereinheitlichung lief die Website mit 3b325be (PR #32 und #35, Cache map-3), die API und der Import mit 0e67cde, der Export mit ba3b327. Die private Vorschau enthielt noch redesign-9. Die API verarbeitet auch Tiles. Der Anmeldedienst und der öffentliche Caddy laufen außerhalb der fünf Web1-Container. Die vorherigen Web1-PRs #13–21, #23–27 und #31 bilden eine zusammenhängende Historie bis 58dc95a. #22 war bereits gemergt. #34 enthält deren Backend samt Korrekturen und Migration 012. Das frühere dist/web1.js war ein Prototyp. Die aktuelle Oberfläche bleibt erhalten. Der Gast-Prototyp ist nicht öffentlich aktiviert.

## Hinweise aus dem Betrieb (18.12.2026)

- Migrationen vor dem Merge anwenden: `main` geht automatisch live, die Aktivierung führt keine Migrationen aus.
- In einer Shell ohne Benutzersitzung Podman über `systemd-run --user --wait --pipe --quiet podman …` aufrufen.
- Skripte aus einem Archiv mit `bash deploy/…` starten (kein Ausführungsrecht im Archiv).
- Der Speicherfortschritt liegt im Speicher des einzelnen API-Prozesses; bei mehreren Workern in die Datenbank verlegen.

## Release auf dem bestehenden Host

Vorausgesetzt sind rootless Podman mit Quadlet, der getrennte Anmeldedienst, die vorhandenen Podman-Secrets, Storage Box, private Socket- und Datenvolumes, web1-hba.conf und eine initialisierte Web1-Datenbank mit allen Migrationen bis 016 (Stand 18.12.2026). Die Datenbank- und Staging-Basisimages sind in den Quadlets per Digest festgelegt. Sie müssen ebenso wie das Python-Basisimage vor dem Build lokal vorliegen. Kontodaten, Rasterdateien, Schlüssel und Backups gehören nicht ins Repository.

Nach grüner CI den vollständigen SHA von main prüfen. In einem sauberen Archiv dieses Commits als Dienstbenutzer ausführen. Die Befehle setzen ein Wartungsfenster für den kurzen API-Ausfall voraus. Der statische Webserver läuft weiter.

```bash
sha=$(git rev-parse origin/main)
dir=$(mktemp -d)
git archive "$sha" | tar -x -C "$dir"
cd "$dir"
bash deploy/web1-release.sh "$sha" build
bash deploy/web1-smoke.sh "$sha"
bash deploy/web1-release.sh "$sha" activate
bash deploy/web1-smoke.sh "$sha"
systemctl --user start lh2gpx-web-deploy.service
```

Der Publisher prüft den öffentlichen main-Stand und die Web-CI. Der Container-Build erzeugt ein Python-Image für API und beide Worker sowie Images für PostGIS und Staging mit unverändertem Basisdateisystem und Commit-Label. Die Aktivierung prüft Datenbankversion und Aufträge, sichert die Quadlets und die Vorschau, startet die Dienste und prüft Readiness. Sie führt keine Migrationen aus. Der isolierte Test verwendet die Loopback-Ports 18792 und 18793, eine temporäre Datenbank, eine Testsitzung, die versionierten API-Regeln und künstliche GPS-Punkte. Er prüft GPX, Export, Löschung sowie Kopplung und Live-Stream. Eine echte Anmeldung und ein iPhone-Test bleiben separate Abnahmeschritte.

## Caddy und Rückkehr zum vorherigen Stand

`subdomain.caddy` enthält nur die beiden öffentlichen LH2GPX-Blöcke. Beim Einrichten diese Blöcke einmalig auf oberster Ebene einsetzen. Niemals das gesamte gemeinsame Caddyfile ersetzen. Alle vier Freigaben und die OpenFreeMap-CSP sind enthalten. Die historischen Skripte enable-elevation.sh, enable-tracker.sh, enable-live-storage.sh und enable-imports.sh sind für ihre jeweiligen Ausgangsstände mit Prüfsummen archiviert. Nicht erneut über die fertige Konfiguration laufen lassen. apply-csp-openfreemap.sh ist bei vorhandener Freigabe überflüssig.

Vor Änderungen die aktive Konfiguration sichern. Mit dem installierten Caddy und dem Adapter caddyfile validieren. Nach Freigabe den öffentlichen Dienst aktualisieren und HTTPS, CSP, OPTIONS /api/v1/uploads (204) und GET /api/v1/tracks mit X-Web1 gleich 1 ohne Sitzung (401) prüfen. Im Fehlerfall nur die LH2GPX-Blöcke aus der Sicherung zurücksetzen, erneut validieren und den Dienst aktualisieren.

Für die Container im Release-Verzeichnis einmalig `bash deploy/web1-release.sh "$sha" rollback` ausführen. Das stellt die vorherigen Quadlets und Staging-Dateien aus ~/.local/share/lh2gpx-web1-stage/before-SHA wieder her. Frühere Images behalten. Eine neue Aktivierung desselben SHA bei vorhandenem Sicherungsordner wird abgelehnt. Für das öffentliche Frontend den Publisher-Timer pausieren, den Link current atomar auf den geprüften Vorgänger setzen und main mit einem geprüften Revert-PR korrigieren, bevor der Timer wieder startet.
