#!/bin/bash
set -euo pipefail
umask 077
cfg=$HOME/.config/lh2gpx-web1
dst=/mnt/storagebox/LH2GPX-Web/backups
findmnt -rn -M /mnt/storagebox -t cifs >/dev/null
test "$(df -B1 --output=avail /mnt/storagebox|tail -1)" -gt 107374182400
test -s "$cfg/recovery.pub"
mkdir -p "$dst"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
tmp="$dst/$stamp.dump.age.partial"
test ! -e "$tmp"
test ! -e "$dst/$stamp.dump.age"
podman exec --user postgres systemd-lh2gpx-web1-db pg_dump -Fc -U postgres -d web1 \
 --exclude-table-data=web1.sessions --exclude-table-data=web1.proofs \
 --exclude-table-data=web1.pairings --exclude-table-data=web1.exports \
 | age -R "$cfg/recovery.pub" > "$tmp"
test -s "$tmp"
mv -n "$tmp" "$dst/$stamp.dump.age"
# State for the admin cockpit. A failure here must not fail the finished backup.
podman exec --user postgres systemd-lh2gpx-web1-db psql -X -q -U postgres -d web1 -c \
 "INSERT INTO web1.backups VALUES('dump',now(),$(stat -c %s "$dst/$stamp.dump.age")) ON CONFLICT(kind) DO UPDATE SET at=excluded.at,bytes=excluded.bytes" ||
 echo 'backup state not recorded' >&2
printf '%s\n' "$dst/$stamp.dump.age"
