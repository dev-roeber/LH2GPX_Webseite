#!/usr/bin/env bash
# Install the Photon place-name filler as the rootless service user (no sudo). Needs migration 023.
set -Eeuo pipefail
cd "$(dirname "$0")/.."
[[ $EUID -ne 0 ]]
install -m 700 backend/ops/geonames.sh "$HOME/.config/lh2gpx-web1/geonames.sh"
install -m 644 backend/ops/lh2gpx-web1-geonames.service backend/ops/lh2gpx-web1-geonames.timer "$HOME/.config/systemd/user/"
systemctl --user daemon-reload
systemctl --user enable --now lh2gpx-web1-geonames.timer
echo "Geonames timer active"
