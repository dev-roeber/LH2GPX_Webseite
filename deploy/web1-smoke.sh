#!/usr/bin/env bash
set -euo pipefail
umask 077
root=$(cd "$(dirname "$0")/.." && pwd)
sha=${1:?release SHA}
[[ $sha =~ ^[0-9a-f]{40}$ ]]
cd "$(mktemp -d "$HOME/.local/share/lh2gpx-web1-stage/gpxtest.XXXXXX")"
d=$PWD
pod=web1check-${d##*.}
img=localhost/lh2gpx-web1-api:$sha
cleanup(){
 if [[ -n ${pid:-} ]]; then kill "$pid" || true; fi
 podman rm -ft 5 "$pod-api" "$pod-worker" >/dev/null || true
 podman rm -ft 5 "$pod-db" >/dev/null || true
 cd ..
 rm -rf -- "$d"
}
trap cleanup EXIT
cp "$root"/backend/db/0*.sql .
openssl rand -hex 32 > pw
openssl rand -hex 32 > key
chmod 444 pw key
podman run -d -p 127.0.0.1:18793:8000 --name "$pod-db" --memory=512m --pull=never --tmpfs /var/lib/postgresql/data:size=256m -v "$d/pw:/tmp/pw:ro" -e POSTGRES_PASSWORD_FILE=/tmp/pw -e POSTGRES_DB=web1 localhost/lh2gpx-web1-db:$sha >/dev/null
for i in {1..20}; do podman exec "$pod-db" pg_isready -h 127.0.0.1 -U postgres >/dev/null && break; sleep 1; done
sid=$(openssl rand -hex 32)
hash=$(printf %s "$sid"|sha256sum|cut -d' ' -f1)
{ cat 0*.sql; echo "ALTER ROLE web1_api PASSWORD '$(cat pw)'; SELECT web1.link_account(gen_random_bytes(32),gen_random_bytes(32),decode('$hash','hex'));"|sed 's/gen_random_bytes(32)/decode(repeat(md5(random()::text),2),\x27hex\x27)/g'; } | podman exec -i "$pod-db" psql -X -U postgres -d web1 -v ON_ERROR_STOP=1 >/dev/null
start(){
 podman run --pull=never -d --network "container:$pod-db" --name "$pod-$2" --memory=384m -v "$d/pw:/tmp/pw:ro" -v "$d/key:/tmp/key:ro" -e WEB1_HOST=127.0.0.1 -e WEB1_PASSWORD=/tmp/pw -e WEB1_KEY=/tmp/key "$img" python -m "$1" >/dev/null
}
start app api
start app.worker worker
cat >Caddyfile <<'CFG'
{
 admin off
 persist_config off
}
http://127.0.0.1:18792 {
 bind 127.0.0.1
CFG
sed -n '/^    @tracker_read {/,/^    @lh2gpx_elevation {/ { /@lh2gpx_elevation {/d; s/127.0.0.1:18761/127.0.0.1:18793/g; p; }' "$root/deploy/subdomain.caddy" >>Caddyfile
echo '}' >>Caddyfile
/usr/local/libexec/devroeber-caddy/caddy run --config Caddyfile --adapter caddyfile >log 2>&1 &
pid=$!
cp "$root/backend/tests/fixtures/walk.gpx" .
curl --retry 5 --retry-delay 1 --retry-all-errors -fs http://127.0.0.1:18793/api/v1/ready
printf 'cookie = "__Host-web1=%s"\n' "$sid" > jar
api(){
 curl -K jar -fsS -H 'X-Web1: 1' -H 'Origin: https://lh2gpx.devroeber.de' -H 'Tus-Resumable: 1.0.0' "http://127.0.0.1:18792/api/v1/$@"
}
id=$(api uploads -X POST -H "Upload-Length: $(wc -c <walk.gpx)"|python3 -c 'import json,sys;print(json.load(sys.stdin)["id"])')
api uploads/$id -X PATCH -H 'Content-Type: application/offset+octet-stream' -H 'Upload-Offset: 0' --data-binary @walk.gpx
api uploads/$id -I |grep -i upload-offset
for i in {1..10}; do api imports/$id/status >state; grep -q preview state && break; sleep 1; done
cat state
[[ $(api tracks) = '[]' ]]
api imports/$id/commit -X POST >/dev/null
api tracks |python3 -c 'import json,sys;t=json.load(sys.stdin);assert len(t)==1 and t[0][2]==2; print("tracks OK, two points")'
api account/export|python3 -c 'import json,sys;assert len(json.load(sys.stdin)["points"])==2;print("export OK")'
api imports/$id -X DELETE -H "X-Confirm-Delete: $id"
[[ $(api tracks) = '[]' ]]
python3 -S - <<'PY'
import json, http.client
cookie=open('jar').read().split('"')[1]
def request(path, data=None, token=None):
    con=http.client.HTTPConnection('127.0.0.1',18792,timeout=8)
    headers={'Origin':'https://lh2gpx.devroeber.de','X-Web1':'1','Content-Type':'application/json'}
    if token:
        headers['Authorization']='Bearer '+token
    else:
        headers['Cookie']=cookie
    if path=='live/stream':
        headers['Accept']='text/event-stream'
    con.request('GET' if data is None else 'POST','/api/v1/'+path,None if data is None else json.dumps(data),headers)
    res=con.getresponse()
    assert res.status==200,(path,res.status)
    if path=='live/stream':
        assert res.headers['Content-Type'].startswith('text/event-stream')
        for line in res:
            if line.startswith(b'data: '):
                return json.loads(line.removeprefix(b'data: '))
        raise AssertionError('missing live snapshot')
    return json.load(res)
assert request('auth/me')['quota']==2**30
pair=request('devices/pairings',{})
device=request('devices/claim',dict(code=pair['code'],name='Test'))
request('devices/pairings/'+pair['id']+'/confirm',{})
request('devices/1/tracking?enabled=true',{})
batch=dict(consent=True,batch='12345678-0000-0000-0000-000000000001',points=[dict(lat=1,lon=2,time='2026-01-01T00:00:00Z')])
assert not request('live/ingest',batch,device['token'])['duplicate']
assert request('live/stream')[1:3]==[1,2]
assert request('live/ingest',batch,device['token'])['duplicate']
print("Session, tracker, SSE, deduplication OK")
PY
api account -X DELETE -H 'X-Confirm-Delete: account'
echo PASS
