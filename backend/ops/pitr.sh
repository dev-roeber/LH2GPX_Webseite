#!/bin/bash
# Point-in-time recovery for Web1: WAL shipping, weekly base backups, pruning, restore test.
# Everything that leaves the host is age-encrypted with recovery.pub; only recovery.agekey can read it.
set -euo pipefail
umask 077
cfg=$HOME/.config/lh2gpx-web1
dst=/mnt/storagebox/LH2GPX-Web/pitr
db=systemd-lh2gpx-web1-db
spool=/var/lib/postgresql/wal
pg(){ podman exec --user postgres "$db" "$@"; }
ready(){
 findmnt -rn -M /mnt/storagebox -t cifs >/dev/null
 test -s "$cfg/recovery.pub"
 mkdir -p "$dst/wal" "$dst/base"
}
seal(){ # stdin -> $1 atomically
 age -R "$cfg/recovery.pub" > "$1.partial"
 test -s "$1.partial"
 mv -f "$1.partial" "$1"
}
note(){ # kind bytes: state for the admin cockpit, WAL at most hourly to keep the log small
 pg psql -X -q -d web1 -c "INSERT INTO web1.backups AS b VALUES('$1',now(),$2) ON CONFLICT(kind) DO UPDATE
  SET at=excluded.at,bytes=excluded.bytes WHERE b.kind<>'wal' OR b.at<now()-interval '1 hour'" ||
  echo 'backup state not recorded' >&2
}
ship(){
 ready
 local n=0
 for f in $(pg ls "$spool"); do
  [[ $f =~ ^([0-9A-F]{24}(\.[0-9A-F]{8}\.backup)?|[0-9A-F]{8}\.history)\.zst$ ]] || continue
  pg cat "$spool/$f" | seal "$dst/wal/$f.age"
  pg rm -f "$spool/$f"
  n=$((n+1))
 done
 left=$(pg ls "$spool" | wc -l)
 [[ $left -lt 300 ]] || { echo "WAL spool has $left files" >&2; exit 1; }
 note wal NULL
 echo "shipped $n"
}
base(){
 ready
 ship
 stamp=$(date -u +%Y%m%dT%H%M%SZ)
 touch "$dst/base/$stamp.start"
 pg pg_basebackup -D - -Ft -X none -c fast | zstd -q -T2 | seal "$dst/base/$stamp.tar.zst.age"
 # The backup-end WAL is archived right away; ship it so the base is usable at once.
 pg psql -X -d web1 -Atc 'SELECT pg_switch_wal()' >/dev/null
 sleep 5
 ship
 note base "$(stat -c %s "$dst/base/$stamp.tar.zst.age")"
 echo "$dst/base/$stamp.tar.zst.age"
}
prune(){
 ready
 # Keep 5 weekly bases and every WAL newer than the oldest kept base (plus a day of slack).
 mapfile -t bases < <(ls -1 "$dst/base" | grep -E '\.tar\.zst\.age$' | sort -r)
 (( ${#bases[@]} > 5 )) || { echo "nothing to prune"; return; }
 for b in "${bases[@]:5}"; do rm -f "$dst/base/$b" "$dst/base/${b%.tar.zst.age}.start"; done
 find "$dst/wal" -name '*.age' -not -newer "$dst/base/${bases[4]%.tar.zst.age}.start" -mmin +1440 -delete
 find /mnt/storagebox/LH2GPX-Web/backups -name '*.dump.age' -mtime +30 -delete
}
test_restore(){ # $1 = recovery.agekey
 local key=${1:?age identity file required}
 test -r "$key"
 b=$(ls -1 "$dst/base" | grep -E '\.tar\.zst\.age$' | sort | tail -1)
 test -n "$b"
 mark="$dst/base/${b%.tar.zst.age}.start"
 test -e "$mark"
 work=$(mktemp -d)
 id=
 trap 'if [[ -n $id ]]; then podman rm -fv "$id" >/dev/null; fi; podman unshare rm -rf "$work"' EXIT
 mkdir "$work/data" "$work/wal"
 printf "local all all trust\n" > "$work/hba"
 age -d -i "$key" "$dst/base/$b" | zstd -dq | tar -x -C "$work/data"
 for f in "$dst/wal/"*.age; do
  [[ $f -nt "$mark" || $f == *.history.zst.age ]] || continue
  w=${f##*/}; age -d -i "$key" "$f" > "$work/wal/${w%.age}"
 done
 touch "$work/data/recovery.signal"
 chmod 700 "$work/data"
 podman unshare chown -R 70:70 "$work"
 id=$(podman run --pull=never -d --network none --cpus=1 --memory=2g --user 70:70 \
  -v "$work/data:/var/lib/postgresql/data" -v "$work/wal:/restore:ro" -v "$work/hba:/hba:ro" \
  docker.io/postgis/postgis@sha256:894f570c0cf0664ed5576a8fd5d5bfb8fb1b19d592885b686c3a88c8bd90c41f \
  postgres -c listen_addresses= -c archive_mode=off -c hba_file=/hba \
  -c "restore_command=zstd -dq -o %p /restore/%f.zst" -c recovery_target_action=promote)
 for i in $(seq 1 120); do
  podman exec "$id" psql -U postgres -d web1 -Atc 'SELECT NOT pg_is_in_recovery()' 2>/dev/null | grep -qx t && break
  sleep 2
 done
 podman exec "$id" psql -U postgres -d web1 -X -v ON_ERROR_STOP=1 -Atc \
  "SELECT 'migration', max(version) FROM web1.migrations;
   SELECT 'users', count(*) FROM web1.users;
   SELECT 'points', count(*) FROM web1.points;
   SELECT 'newest', max(created) FROM web1.imports;"
 echo "PITR restore OK from $b"
}
case ${1:-} in
 ship) ship ;;
 base) base ;;
 prune) prune ;;
 test) test_restore "${2:-}" ;;
 *) echo "usage: pitr.sh ship|base|prune|test KEY" >&2; exit 2 ;;
esac
