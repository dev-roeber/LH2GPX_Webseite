"""Two-way sync with the iOS and Android apps. The server is the source of truth.

The app authenticates with its paired device token (Bearer), and only after the owner
allowed sync for that device on the website. It pulls /sync/changes (with tombstones)
first, then pushes its own data. Uploads carry app-side ids, so retries are harmless.
"""
import asyncio
import json
import zlib
from contextlib import aclosing
from time import monotonic
from uuid import UUID

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.encoders import jsonable_encoder
from PIL import Image
from psycopg.types.json import Jsonb
from pydantic import AwareDatetime, BaseModel, Field

from .accounts import digest
from .dedup import insert_fixes, lock_account, unseen_fixes
from .downloads import Download
from .elevation import sample
from .geo import Circle, ensure_zone
from .notices import Notices, listed, store
from .ownership import AccountLimits
from .render import photo, photo_semaphore
from .stats import cached, zone
from .tracker import Fix


class Points(BaseModel):
    start: int = Field(ge=0, le=10_000_000)
    points: list[Fix] = Field(min_length=1, max_length=2000)
    name: str | None = Field(default=None, max_length=200)


class Name(BaseModel):
    track: UUID
    name: str = Field(max_length=80, pattern=r"^[^\x00-\x1f\x7f]*$")


class Exchange(Notices):
    names: list[Name] = Field(default=[], max_length=50)


async def rename(db, names: list[Name]) -> list[UUID]:
    """Takes over names by server or client id; returns the ids this account has."""
    done = []
    for item in names:
        if (await db.execute("UPDATE web1.tracks SET name=%s WHERE track_id=%s OR client_id=%s",
                             (item.name.strip() or None, item.track, item.track))).rowcount:
            done.append(item.track)
    return done


KINDS = ("photo", "settings", "track", "zone")
# Nil UUID in /sync/tracks/{id}/points: all tracks at once (same Caddy route).
ALL = UUID(int=0)


def cursor(value):
    """Cursor "tx.kind.item" of the last delivered change; empty means from the start."""
    if not value:
        return 0, "", UUID(int=0)
    try:
        tx, kind, item = value.split(".")
        if kind not in KINDS or not tx.isdigit():
            raise ValueError
        return int(tx), kind, UUID(item)
    except ValueError:
        raise HTTPException(422) from None


SYNC_LIMIT = 1200
SYNC_HEAVY_LIMIT = 1200


def sync_routes(connect, account, guard):
    router = APIRouter(prefix="/api/v1")
    limits = AccountLimits()
    seen = {}

    async def device(request, db, cost=1):
        auth = request.headers.get("authorization", "")
        if not auth.startswith("Bearer ") or len(auth) > 100:
            raise HTTPException(401)
        token = digest(auth[7:])
        uid = (await (await db.execute("SELECT web1.syncer(%s)", (token,))).fetchone())[0]
        if not uid:
            raise HTTPException(401)
        limits.take(token, "sync" if cost == 1 else "sync-heavy", SYNC_LIMIT if cost == 1 else SYNC_HEAVY_LIMIT)
        await db.execute("SELECT set_config('web1.user_id',%s,true)", (str(uid),))
        # "Last synced" on the website: once a minute is enough.
        if monotonic() - seen.get(token, -60) >= 60:
            if len(seen) > 4096:
                seen.clear()
            seen[token] = monotonic()
            await db.execute("""INSERT INTO web1.device_seen(user_id,slot)
                SELECT user_id,slot FROM web1.devices WHERE token_digest=%s
                ON CONFLICT(user_id,slot) DO UPDATE SET seen=now()""", (token,))
        return uid

    @router.post("/devices/{slot}/sync")
    async def allow(request: Request, slot: int, enabled: bool):
        guard(request)
        async with await connect() as db:
            await account(request, db)
            result = await db.execute("UPDATE web1.devices SET sync=%s WHERE slot=%s", (enabled, slot))
            if not result.rowcount:
                raise HTTPException(404)
        return {"sync": enabled}

    @router.get("/sync/changes")
    async def changes(request: Request, after: str = "", limit: int = 500, include_imports: bool = False,
                      include_notices: bool = False, tz: str = "UTC"):
        guard(request)
        if not 1 <= limit <= 1000:
            raise HTTPException(422)
        tx, kind, item = cursor(after)
        async with await connect() as db:
            uid = await device(request, db)
            rows = await (await db.execute("""SELECT tx::text,kind,item,deleted FROM web1.changes
                WHERE (tx,kind,item)>(%s::text::xid8,%s,%s) AND tx<pg_snapshot_xmin(pg_current_snapshot())
                ORDER BY tx,kind,item LIMIT %s""", (tx, kind, item, limit))).fetchall()
            imports = None
            if include_imports:
                jobs = await (await db.execute("""SELECT id,name,state,total,size,received,phase,progress,error
                    FROM web1.imports ORDER BY (state IN ('done','failed')),created DESC LIMIT 100""")).fetchall()
                imports = [dict(id=r[0],name=r[1],state=r[2],points=r[3],size=r[4],received=r[5],
                                phase=r[6],progress=r[7],error=r[8]) for r in jobs]
            wanted = {k: [r[2] for r in rows if r[1] == k and not r[3]] for k in KINDS}
            data = {}
            if wanted["track"]:
                for r in await (await db.execute("""SELECT t.track_id,t.client_id,
                    extract(epoch FROM min(v.recorded_at))*1000,extract(epoch FROM max(v.recorded_at))*1000,count(v.seq),t.name
                    FROM web1.tracks t LEFT JOIN web1.visible v USING(user_id,track_id)
                    WHERE t.track_id=ANY(%s) GROUP BY t.track_id,t.client_id,t.name""", (wanted["track"],))).fetchall():
                    data[r[0]] = dict(client=r[1], first=r[2], last=r[3], points=r[4], name=r[5])
            if wanted["photo"]:
                for r in await (await db.execute("""SELECT p.id,p.client_id,p.taken,p.day,p.name,p.track,
                    CASE WHEN hidden THEN NULL ELSE ST_Y(p.place::geometry) END,
                    CASE WHEN hidden THEN NULL ELSE ST_X(p.place::geometry) END
                    FROM web1.photos p, LATERAL (SELECT EXISTS(SELECT FROM web1.zones z
                     WHERE ST_DWithin(z.center,p.place,z.radius)) hidden) h
                    WHERE p.id=ANY(%s)""", (wanted["photo"],))).fetchall():
                    data[r[0]] = dict(client=r[1], taken=r[2], day=r[3], name=r[4], track=r[5], lat=r[6], lon=r[7])
            if wanted["zone"]:
                for r in await (await db.execute("""SELECT id,ST_Y(center::geometry),ST_X(center::geometry),radius
                    FROM web1.zones WHERE id=ANY(%s)""", (wanted["zone"],))).fetchall():
                    data[r[0]] = dict(lat=r[1], lon=r[2], radius=r[3])
            if wanted["settings"]:
                r = await (await db.execute("SELECT data,changed FROM web1.settings")).fetchone()
                if r:
                    data[wanted["settings"][0]] = dict(data=r[0], changed=r[1])
            notices = await listed(db, uid, tz) if include_notices else None
        out = []
        for t, k, i, gone in rows:
            entry = dict(kind=k, id=i, deleted=gone)
            if not gone:
                if i not in data:  # removed between feed and detail read: next page has the tombstone
                    continue
                entry.update(data[i])
            out.append(entry)
        last = rows[-1] if rows else None
        result = dict(changes=out, more=len(rows) == limit,
                      cursor=f"{last[0]}.{last[1]}.{last[2]}" if last else after)
        if include_imports:
            result["imports"] = imports
        if include_notices:
            result["notices"] = notices
        return result

    @router.post("/sync/changes")
    async def exchange(request: Request, data: Exchange, tz: str = "UTC"):
        """Hands in notices made, read or dismissed and track names given on the device. Returns the notices of
        the account and the names taken over; a track missing there has not been uploaded yet."""
        guard(request)
        async with await connect() as db:
            uid = await device(request, db)
            await store(db, uid, data.notices)
            renamed = await rename(db, data.names)
            result = {"notices": await listed(db, uid, tz)}
            return result | {"renamed": renamed} if data.names else result

    @router.get("/sync/tracks/{track}/points")
    async def points(request: Request, track: UUID, after_segment: int | None = None,
                     after_seq: int | None = None, limit: int | None = None):
        guard(request)
        if track == ALL:
            return await everything(request)
        if (after_segment is None) != (after_seq is None):
            raise HTTPException(422)
        paged = after_segment is not None or limit is not None
        page_limit = 200000 if limit is None else limit
        if not 1 <= page_limit <= 200000:
            raise HTTPException(422)
        async with await connect() as db:
            await device(request, db, cost=2)
            if after_segment is not None:
                rows = await (await db.execute("""SELECT segment_no,seq,extract(epoch FROM recorded_at)*1000,
                    ST_Y(position),ST_X(position),coalesce(altitude_m,estimate) FROM web1.visible
                    WHERE track_id=%s AND (segment_no,seq)>(%s,%s) ORDER BY segment_no,seq LIMIT %s""",
                    (track, after_segment, after_seq, page_limit))).fetchall()
            else:
                fetch_limit = page_limit if paged else 200001
                rows = await (await db.execute("""SELECT segment_no,seq,extract(epoch FROM recorded_at)*1000,
                    ST_Y(position),ST_X(position),coalesce(altitude_m,estimate) FROM web1.visible
                    WHERE track_id=%s ORDER BY segment_no,seq LIMIT %s""", (track, fetch_limit))).fetchall()
        if not paged and len(rows) > 200000:
            raise HTTPException(413)
        # Version-compatible compressed page; never cache private coordinates.
        headers = {"Vary": "Accept-Encoding", "Cache-Control": "private, no-store"}
        accepts = {part.strip().lower() for part in request.headers.get("accept-encoding","").split(",")}
        payload = json.dumps(jsonable_encoder(rows), separators=(",",":")).encode()
        if "gzip" in accepts:
            headers["Content-Encoding"] = "gzip"
            encoder = zlib.compressobj(level=3,wbits=31)
            payload = encoder.compress(payload) + encoder.flush()
        return Response(payload, media_type="application/json", headers=headers)

    async def everything(request):
        """All visible points of every track in one streamed response (first sync):
        one JSON line {"track": id, "points": [[segment, seq, ms, lat, lon, alt], ...]} per track."""
        async with await connect() as db:
            uid = await device(request, db, cost=2)

        async def lines():
            async with await connect() as db:
                await db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ")
                await db.execute("SET LOCAL statement_timeout='120s'")
                if await device(request, db) != uid:
                    return
                current, rows = None, []
                async with db.cursor(name="everything") as cur:
                    cur.itersize = 5000
                    await cur.execute("""SELECT track_id,segment_no,seq,(extract(epoch FROM recorded_at)*1000)::float8,
                        ST_Y(position),ST_X(position),coalesce(altitude_m,estimate) FROM web1.visible
                        ORDER BY track_id,segment_no,seq""")
                    async for track, *row in cur:
                        if track != current:
                            if rows:
                                yield json.dumps({"track": str(current), "points": rows}) + "\n"
                            current, rows = track, []
                        rows.append(row)
                if rows:
                    yield json.dumps({"track": str(current), "points": rows}) + "\n"
        async def compressed():
            encoder = zlib.compressobj(level=3, wbits=31)
            async with aclosing(lines()) as source:
                async for line in source:
                    chunk = await asyncio.to_thread(encoder.compress, line.encode())
                    if chunk:
                        yield chunk
            yield encoder.flush()

        headers = {"Vary": "Accept-Encoding", "Cache-Control": "private, no-store"}
        # Bare gzip tokens only. Parameterised or unknown offers fall back to identity.
        accepts = {part.strip().lower() for part in request.headers.get("accept-encoding", "").split(",")}
        if "gzip" in accepts:
            headers["Content-Encoding"] = "gzip"
            return Download(uid, compressed(), media_type="application/x-ndjson", headers=headers)
        return Download(uid, lines(), media_type="application/x-ndjson", headers=headers)

    @router.put("/sync/tracks/{client}")
    async def upload(request: Request, client: UUID, data: Points, strict: bool = False):
        """Append points recorded in the app (seq = start + index); repeated parts are ignored."""
        guard(request)
        async with await connect() as db:
            uid = await device(request, db)
            await db.execute("SET LOCAL statement_timeout='30s'")
            await lock_account(db, uid)
            row = await (await db.execute("SELECT track_id FROM web1.tracks WHERE client_id=%s", (client,))).fetchone()
            track = row[0] if row else None
            occupied = set()
            if track is not None:
                # A resent sequence slot is idempotent even if the client changed its
                # payload. Exclude it before sampling heights or charging storage.
                existing = await (await db.execute("""SELECT seq,recorded_at,ST_Y(position),ST_X(position) FROM web1.points
                    WHERE user_id=%s AND track_id=%s AND segment_no=0 AND seq BETWEEN %s AND %s""",
                    (uid, track, data.start, data.start+len(data.points)-1))).fetchall()
                occupied = {i for i,*_ in existing}
                if strict:
                    for i,stamp,lat,lon in existing:
                        fix = data.points[i-data.start]
                        if (stamp,lat,lon) != (fix.time,fix.lat,fix.lon):
                            raise HTTPException(409, detail="sequence_conflict")
            indexed = await unseen_fixes(db, uid, ((i,p) for i,p in enumerate(data.points,data.start)
                                                   if i not in occupied))
            inserted = 0
            if indexed:
                if track is None:
                    track = (await (await db.execute("""INSERT INTO web1.tracks(user_id,client_id) VALUES(%s,%s)
                        RETURNING track_id""", (uid, client))).fetchone())[0]
                    await db.execute("INSERT INTO web1.segments VALUES(%s,%s,0)", (uid, track))
                heights = await asyncio.to_thread(lambda: [sample(p.lat, p.lon, p.altitude) for _, p in indexed])
                inserted = await insert_fixes(db, uid, track, indexed, heights)
                if inserted and not (await (await db.execute("SELECT web1.reserve(%s)", (256*inserted,))).fetchone())[0]:
                    raise HTTPException(413)
            return {"track": track, "stored": inserted}

    @router.delete("/sync/tracks/{track}")
    async def remove(request: Request, track: UUID):
        guard(request)
        async with await connect() as db:
            uid = await device(request, db)
            # Rehoming overlapping imports can take longer than the ordinary 3s query budget.
            await db.execute("SET LOCAL statement_timeout='300s'")
            await lock_account(db, uid)
            if await (await db.execute("SELECT 1 FROM web1.imports WHERE id=%s AND state='preview'", (track,))).fetchone():
                raise HTTPException(409, detail="saving")
            found = (await (await db.execute("SELECT web1.remove_track(%s)", (track,))).fetchone())[0]
        return {"deleted": bool(found)}

    @router.post("/sync/photos/{client}")
    async def add_photo(request: Request, client: UUID, taken: AwareDatetime,
                        lat: float | None = None, lon: float | None = None, name: str = ""):
        """A photo taken in the app, shown on the map where it was taken."""
        guard(request)
        if len(name) > 200 or (lat is None) != (lon is None) or (
                lat is not None and not (-90 <= lat <= 90 and -180 <= lon <= 180)):
            raise HTTPException(422)
        async with await connect() as db:
            await device(request, db, cost=2)
            old = await (await db.execute("SELECT id FROM web1.photos WHERE client_id=%s", (client,))).fetchone()
        if old:
            return {"id": old[0], "duplicate": True}
        body = bytearray()
        async for block in request.stream():
            if len(body)+len(block) > 8*1024**2:
                raise HTTPException(413)
            body.extend(block)
        async with photo_semaphore():
            try:
                content = await asyncio.to_thread(photo, body)
            except (ValueError, OSError, Image.DecompressionBombError):
                raise HTTPException(422) from None
        async with await connect() as db:
            uid = await device(request, db)
            await db.execute("SELECT pg_advisory_xact_lock(hashtext(%s))", (str(uid),))
            old = await (await db.execute("SELECT id FROM web1.photos WHERE client_id=%s", (client,))).fetchone()
            if old:
                return {"id": old[0], "duplicate": True}
            if not (await (await db.execute("SELECT web1.reserve(%s)", (len(content),))).fetchone())[0]:
                raise HTTPException(413)
            row = await (await db.execute("""INSERT INTO web1.photos(user_id,content,client_id,taken,day,name,place)
                VALUES(%s,%s,%s,%s,%s,%s,CASE WHEN %s::float8 IS NULL THEN NULL
                ELSE ST_Point(%s,%s,4326)::geography END) RETURNING id""",
                (uid, content, client, taken, taken.date(), name or None, lat, lon, lat))).fetchone()
        return {"id": row[0], "duplicate": False}

    @router.get("/sync/photos/{item}")
    async def get_photo(request: Request, item: UUID):
        guard(request)
        async with await connect() as db:
            await device(request, db, cost=2)
            row = await (await db.execute("SELECT content FROM web1.photos WHERE id=%s", (item,))).fetchone()
        if not row:
            raise HTTPException(404)
        return Response(row[0], media_type="image/jpeg")

    @router.delete("/sync/photos/{item}")
    async def remove_photo(request: Request, item: UUID):
        guard(request)
        async with await connect() as db:
            await device(request, db)
            await db.execute("SELECT web1.remove_photo(%s)", (item,))
        return {"deleted": True}

    @router.post("/sync/zones")
    async def add_zone(request: Request, circle: Circle):
        guard(request)
        async with await connect() as db:
            uid = await device(request, db)
            return await ensure_zone(db, uid, circle)

    @router.delete("/sync/zones/{item}")
    async def remove_zone(request: Request, item: UUID):
        guard(request)
        async with await connect() as db:
            await device(request, db)
            await db.execute("DELETE FROM web1.zones WHERE id=%s", (item,))
        return {"deleted": True}

    def validate_settings(patch):
        if not isinstance(patch, dict) or len(patch) > 64:
            raise HTTPException(422)
        try:
            raw = json.dumps(patch)
        except (TypeError, ValueError):
            raise HTTPException(422) from None
        if len(raw) > 8000 or "\\u0000" in raw or "\x00" in raw:
            raise HTTPException(422 if len(raw) <= 8000 else 413)
        for k in patch:
            if not isinstance(k, str) or not (1 <= len(k) <= 64) or "\x00" in k:
                raise HTTPException(422)

    async def merge_settings(db, uid, patch):
        validate_settings(patch)
        await lock_account(db, uid)
        prev = await (await db.execute("SELECT data FROM web1.settings")).fetchone()
        merged = dict(prev[0]) if prev and isinstance(prev[0], dict) else {}
        for k, v in patch.items():
            if v is None:
                merged.pop(k, None)
            else:
                merged[k] = v
        if len(json.dumps(merged)) > 8000:
            raise HTTPException(413)
        row = await (await db.execute("""INSERT INTO web1.settings(user_id,data) VALUES(%s,%s)
            ON CONFLICT(user_id) DO UPDATE SET data=excluded.data,changed=now() RETURNING changed""",
            (uid, Jsonb(merged)))).fetchone()
        return {"data": merged, "changed": row[0]}

    @router.put("/sync/settings")
    async def settings(request: Request, data: dict):
        guard(request)
        validate_settings(data)
        async with await connect() as db:
            uid = await device(request, db)
            return await merge_settings(db, uid, data)

    @router.get("/settings")
    async def web_settings_get(request: Request):
        async with await connect() as db:
            await account(request, db)
            row = await (await db.execute("SELECT data,changed FROM web1.settings")).fetchone()
        return {"data": row[0], "changed": row[1]} if row else {"data": {}, "changed": None}

    # Next to the settings because the front server lets this address through already.
    @router.post("/settings")
    async def web_notices(request: Request, data: Exchange, tz: str = "UTC"):
        """Notices and track names from the website, same as /sync/changes for devices."""
        guard(request)
        async with await connect() as db:
            uid, _ = await account(request, db)
            await store(db, uid, data.notices)
            renamed = await rename(db, data.names)
            result = {"notices": await listed(db, uid, tz)}
            return result | {"renamed": renamed} if data.names else result

    @router.put("/settings")
    async def web_settings_put(request: Request, data: dict):
        guard(request)
        validate_settings(data)
        async with await connect() as db:
            uid, _ = await account(request, db)
            return await merge_settings(db, uid, data)

    @router.get("/sync/stats/{year}")
    async def stats(request: Request, year: int, tz: str = "UTC"):
        guard(request)
        if year != 0 and not 1971 <= year <= 9998:
            raise HTTPException(422)
        zone(tz)
        async with await connect() as db:
            await device(request, db, cost=2)
            uid = (await (await db.execute("SELECT web1.tenant()")).fetchone())[0]
            return await cached(db, uid, year, tz)

    return router
