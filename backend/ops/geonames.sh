#!/bin/bash
# Fill web1.geonames from the local Photon geocoder (dawarich-photon, Germany extract). Nothing leaves the host.
set -euo pipefail
db=systemd-lh2gpx-web1-db
photon=${PHOTON_CONTAINER:-dawarich-photon}
batch=${1:-400}
sql(){ podman exec -i --user postgres "$db" psql -X -v ON_ERROR_STOP=1 -At -d web1 "$@"; }
podman container exists "$photon" || { echo "no $photon container"; exit 0; }
n=0
while IFS='|' read -r lat lon; do
 [[ $lat =~ ^-?[0-9]+\.[0-9]{3}$ && $lon =~ ^-?[0-9]+\.[0-9]{3}$ ]] || continue
 json=$(podman exec "$photon" wget -qO- "http://localhost:2322/reverse?lat=$lat&lon=$lon&limit=1&lang=de" || true)
 name=$(printf '%s' "$json" | python3 -c '
import json,sys
try: f=json.load(sys.stdin)["features"]
except Exception: sys.exit(0)
if not f: sys.exit(0)
p=f[0]["properties"]
street=" ".join(x for x in (p.get("street"),p.get("housenumber")) if x)
first=p.get("name") or street or p.get("district") or p.get("locality")
place=p.get("city") or p.get("town") or p.get("village") or p.get("county") or ""
print(", ".join(x for x in dict.fromkeys((first,place)) if x)[:160])')
 sql -v lat="$lat" -v lon="$lon" -v name="$name" <<'SQL' >/dev/null
INSERT INTO web1.geonames(lat,lon,name) VALUES(:'lat'::numeric,:'lon'::numeric,:'name')
ON CONFLICT(lat,lon) DO UPDATE SET name=EXCLUDED.name,at=now();
SQL
 n=$((n+1))
done < <(sql -c "SELECT DISTINCT round(ST_Y(position)::numeric,3),round(ST_X(position)::numeric,3)
 FROM web1.events e WHERE kind='visit' AND position IS NOT NULL
 AND NOT EXISTS (SELECT FROM web1.geonames g WHERE g.lat=round(ST_Y(e.position)::numeric,3) AND g.lon=round(ST_X(e.position)::numeric,3))
 LIMIT $batch")
echo "named $n cells"
