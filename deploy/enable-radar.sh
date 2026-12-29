#!/usr/bin/env bash
# Richtet das Regenradar für Europa als Nutzerdienst ein (kein sudo, keine Änderung an Caddy oder Datenbank).
# Aus: systemctl --user disable --now lh2gpx-web1-radar.timer; die Karte zeigt dann nach 40 Minuten wie früher nur Deutschland.
set -Eeuo pipefail
cd "$(dirname "$0")/.."
[[ $EUID -ne 0 && -w /var/www/lh2gpx/geo ]]
install -m 600 backend/ops/radar.py "$HOME/.config/lh2gpx-web1/radar.py"
install -m 644 backend/ops/lh2gpx-web1-radar.service backend/ops/lh2gpx-web1-radar.timer "$HOME/.config/systemd/user/"
systemctl --user daemon-reload
systemctl --user enable --now lh2gpx-web1-radar.timer
systemctl --user start --no-block lh2gpx-web1-radar.service
echo "Radar timer active"
