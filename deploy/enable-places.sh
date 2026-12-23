#!/usr/bin/env bash
# Install or update the relay between the API and the local Photon as the rootless service user (no sudo).
# Uses the API image that is running right now, so activate a release that contains app/places.py first.
set -Eeuo pipefail
cd "$(dirname "$0")/.."
[[ $EUID -ne 0 ]]
units=$HOME/.config/containers/systemd
image=$(sed -n 's/^Image=//p' "$units/lh2gpx-web1-api.container")
[[ $image =~ ^localhost/lh2gpx-web1-api:[0-9a-f]{40}$ ]]
sed "s|^Image=.*|Image=$image|" backend/ops/lh2gpx-web1-places.container > "$units/lh2gpx-web1-places.container"
systemctl --user daemon-reload
systemctl --user restart lh2gpx-web1-places.service
for i in {1..20}; do
 if curl -fsS --max-time 5 --unix-socket "$HOME/.local/share/lh2gpx-places/photon.sock" 'http://photon/api?q=Oldenburg&limit=1' | grep -q Oldenburg; then echo "Places relay active"; exit 0; fi
 sleep 1
done
echo "Photon does not answer" >&2
exit 1
