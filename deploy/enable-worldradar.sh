#!/usr/bin/env bash
# Richtet Regen weltweit, Niederschlagsart und Vorhersage als Nutzerdienst ein (kein sudo, keine Änderung an Caddy oder Datenbank).
# Eigene Python-Umgebung mit festen Prüfsummen, weil NOAA und DWD die Daten als NetCDF, HDF5 und GRIB liefern.
# Aus: systemctl --user disable --now lh2gpx-web1-worldradar.timer; die Karte zeigt dann nach 75 Minuten wie früher nur Europa.
set -Eeuo pipefail
cd "$(dirname "$0")/.."
[[ $EUID -ne 0 && -w /var/www/lh2gpx/geo ]]
HOME_DIR="$HOME/.config/lh2gpx-web1"; ENV_DIR="$HOME_DIR/worldradar-venv"
if ! cmp -s backend/ops/worldradar.txt "$ENV_DIR/worldradar.txt"; then
  NEW="$ENV_DIR.new"; rm -rf "$NEW"
  /usr/bin/python3 -m venv "$NEW"
  "$NEW/bin/python" -I -m pip install --quiet --disable-pip-version-check --only-binary=:all: --require-hashes --no-deps -r backend/ops/worldradar.txt
  "$NEW/bin/python" -I -c "import numpy, h5py, eccodes"
  cp backend/ops/worldradar.txt "$NEW/worldradar.txt"
  rm -rf "$ENV_DIR.old"; [[ ! -d $ENV_DIR ]] || mv "$ENV_DIR" "$ENV_DIR.old"
  mv "$NEW" "$ENV_DIR"; rm -rf "$ENV_DIR.old"
fi
install -m 600 backend/ops/worldradar.py "$HOME_DIR/worldradar.py"
install -m 644 backend/ops/lh2gpx-web1-worldradar.service backend/ops/lh2gpx-web1-worldradar.timer "$HOME/.config/systemd/user/"
systemctl --user daemon-reload
systemctl --user enable --now lh2gpx-web1-worldradar.timer
systemctl --user start --no-block lh2gpx-web1-worldradar.service
echo "World radar timer active"
