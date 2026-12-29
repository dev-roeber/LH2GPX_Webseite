#!/usr/bin/env bash
# Map matching on the server as the rootless service user (no sudo).
#   enable-roads.sh build    fetch OpenStreetMap extracts and build the road network (hours, low priority)
#   enable-roads.sh          install or update the service; the API lays the ways by itself afterwards
# A new build gets a new id, so that all ways are matched again with it.
set -Eeuo pipefail
cd "$(dirname "$0")/.."
[[ $EUID -ne 0 ]]
unit=lh2gpx-web1-roads
units=$HOME/.config/containers/systemd
base=$HOME/.local/share/lh2gpx-roads
image=$(sed -n 's/^Image=//p' "backend/ops/$unit.container")
countries=(germany netherlands denmark sweden norway)
mkdir -p -m 700 "$base/run"
if [[ ${1:-} == build ]]; then
 work=$base/build
 rm -rf "$work"; mkdir -p "$work/pbf" "$work/tiles"
 podman pull -q "$image"
 for c in "${countries[@]}"; do
  curl -fsSL --retry 5 -o "$work/pbf/$c.osm.pbf" "https://download.geofabrik.de/europe/$c-latest.osm.pbf"
 done
 # Breakage distance: sparse recordings have kilometres between two points.
 podman run --rm --network none --memory 14g --cpus 5 -v "$work:/net" -w /net "$image" bash -euc '
  valhalla_build_config --mjolnir-tile-dir /net/tiles --mjolnir-tile-extract /net/roads.tar --mjolnir-admin /net/admins.sqlite \
   --mjolnir-timezone "" --mjolnir-concurrency 5 --meili-default-breakage-distance 12000 > valhalla.json
  valhalla_build_admins -c valhalla.json pbf/*.pbf
  valhalla_build_tiles -c valhalla.json pbf/*.pbf
  valhalla_build_extract -c valhalla.json -O'
 python3 - "$work/valhalla.json" <<'P'
import datetime,json,sys
c=json.load(open(sys.argv[1]));c["net"]=datetime.date.today().isoformat();json.dump(c,open(sys.argv[1],"w"))
P
 rm -rf "$work/pbf" "$work/tiles" "$base/net.old"
 [[ ! -d $base/net ]] || mv "$base/net" "$base/net.old"
 mv "$work" "$base/net"
fi
[[ -s $base/net/roads.tar ]] || { echo "Build the road network first: $0 build" >&2; exit 1; }
install -m 644 backend/ops/roads.py "$base/roads.py"
cp "backend/ops/$unit.container" "$units/"
systemctl --user daemon-reload
systemctl --user restart "$unit.service"
for i in {1..30}; do
 if curl -fsS --max-time 5 --unix-socket "$base/run/roads.sock" http://roads/ | grep -q net; then rm -rf "$base/net.old"; echo "Roads active"; exit 0; fi
 sleep 1
done
echo "Valhalla does not answer" >&2
exit 1
