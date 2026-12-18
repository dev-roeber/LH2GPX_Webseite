#!/usr/bin/env bash
# Install Web1 point-in-time recovery as the rootless service user (no sudo).
#   bash deploy/enable-pitr.sh install   before web1-release.sh activate (hba + script + units)
#   bash deploy/enable-pitr.sh start     after activate (timers + first base backup + check)
set -Eeuo pipefail
cd "$(dirname "$0")/.."
[[ $EUID -ne 0 ]]
cfg=$HOME/.config/lh2gpx-web1
units=$HOME/.config/systemd/user
case ${1:-} in
 install)
  test -s "$cfg/recovery.pub"
  cp -p "$cfg/web1-hba.conf" "$cfg/web1-hba.conf.before-pitr.$(date -u +%Y%m%dT%H%M%SZ)"
  # postgres (uid 70 in the container) must read it: keep it world-readable like before.
  install -m 444 backend/db/web1-hba.conf "$cfg/web1-hba.conf"
  install -m 700 backend/ops/pitr.sh "$cfg/pitr.sh"
  install -m 644 backend/ops/lh2gpx-web1-pitr@.service backend/ops/lh2gpx-web1-pitr-*.timer "$units/"
  systemctl --user daemon-reload
  echo "PITR installed; now activate the release" ;;
 start)
  db=systemd-lh2gpx-web1-db
  [[ $(podman exec --user postgres $db psql -X -At -d web1 -c 'SHOW archive_mode') == on ]]
  podman exec --user postgres $db psql -X -At -d web1 -c 'SELECT pg_switch_wal()' >/dev/null
  sleep 3
  systemctl --user start lh2gpx-web1-pitr@base.service
  systemctl --user enable --now lh2gpx-web1-pitr-ship.timer lh2gpx-web1-pitr-base.timer lh2gpx-web1-pitr-prune.timer
  podman exec --user postgres $db psql -X -At -d web1 -c 'SELECT archived_count, failed_count FROM pg_stat_archiver'
  ls -l /mnt/storagebox/LH2GPX-Web/pitr/base | tail -2
  echo "PITR OK" ;;
 *) echo "usage: enable-pitr.sh install|start" >&2; exit 2 ;;
esac
