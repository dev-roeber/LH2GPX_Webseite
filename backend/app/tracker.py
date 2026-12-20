from datetime import timedelta
import asyncio
import base64
import io
import json
import secrets
from time import monotonic

import psycopg
import psycopg_pool
from uuid import UUID,uuid4

import qrcode
from fastapi import APIRouter,HTTPException,Request
from fastapi.responses import StreamingResponse
from starlette.background import BackgroundTask
from pydantic import AwareDatetime,BaseModel,Field,StrictBool

from .accounts import SESSION,digest,peer
from .dedup import insert_fixes, lock_account, unseen_fixes
from .elevation import sample
from .ownership import AccountLimits


class Claim(BaseModel):
    code: str = Field(pattern=r"^[A-Z2-7]{20}$")
    name: str = Field(min_length=1,max_length=48)


class Fix(BaseModel):
    lat: float = Field(ge=-90,le=90)
    lon: float = Field(ge=-180,le=180)
    time: AwareDatetime
    altitude: float|None = Field(default=None,ge=-12000,le=100000)


class Batch(BaseModel):
    batch: UUID
    consent: StrictBool
    points: list[Fix] = Field(min_length=1,max_length=256)


STREAM_LIFETIME = 300
HEARTBEAT = 12
FALLBACK = 4
MIN_UPDATE = .5


def routes(connect,account,guard,broker):
    per_device = AccountLimits()
    bad_ingest = AccountLimits()
    router = APIRouter(prefix="/api/v1")

    @router.post("/devices/pairings")
    async def create(request:Request):
        guard(request)
        code = base64.b32encode(secrets.token_bytes(12)).decode().rstrip("=")
        async with await connect() as db:
            uid,_ = await account(request,db)
            session = digest(request.cookies[SESSION])
            await db.execute("DELETE FROM web1.pairings WHERE expires<=now() OR session_hash=%s",(session,))
            row = await (await db.execute("""INSERT INTO web1.pairings(user_id,session_hash,code)
               VALUES(%s,%s,%s) RETURNING id""",(uid,session,digest(code)))).fetchone()
        url = "https://lh2gpx.devroeber.de/pair#"+code
        out = io.BytesIO()
        qrcode.make(url).save(out,format="PNG")
        return {"id":row[0],"code":code,"url":url,"ttl":120,"qr":base64.b64encode(out.getvalue()).decode()}

    @router.post("/devices/claim")
    async def claim(request:Request, data:Claim):
        guard(request)
        token = secrets.token_urlsafe(32)
        async with await connect() as db:
            res = await (await db.execute("SELECT web1.claim_pair(%s,%s,%s)",
                         (digest(data.code),data.name,digest(token)))).fetchone()
            if not res[0]:
                raise HTTPException(409)
        return {"token":token,"state":"pending"}

    @router.get("/devices")
    async def devices(request:Request):
        async with await connect() as db:
            await account(request,db)
            rows = await (await db.execute("""SELECT slot,label,enabled,coalesce(sum(points),0),sync
                  FROM web1.devices LEFT JOIN web1.receipts ON device=token_digest GROUP BY slot,label,enabled,sync""")).fetchall()
            pending = await (await db.execute("""SELECT id,device_name FROM web1.pairings
                 WHERE expires>now() AND claim IS NOT NULL AND session_hash=%s""",
                 (digest(request.cookies[SESSION]),))).fetchall()
        return dict(devices=rows,pending=pending)

    @router.post("/devices/pairings/{pair}/confirm")
    async def confirm(request:Request,pair:UUID):
        guard(request)
        async with await connect() as db:
            uid,_ = await account(request,db)
            await db.execute("SELECT pg_advisory_xact_lock(hashtext(%s))",(str(uid),))
            claimed = await (await db.execute("""DELETE FROM web1.pairings WHERE id=%s AND expires>now()
                 AND session_hash=%s AND claim IS NOT NULL RETURNING claim,device_name""",
                 (pair,digest(request.cookies[SESSION])))).fetchone()
            if not claimed:
                raise HTTPException(409)
            slot = await (await db.execute("""INSERT INTO web1.devices(user_id,slot,token_digest,label)
                SELECT %s,n,%s,%s FROM generate_series(1,3) n WHERE n NOT IN
                (SELECT slot FROM web1.devices) ORDER BY n LIMIT 1 RETURNING slot""",(uid,*claimed))).fetchone()
            if not slot:
                raise HTTPException(409)
        return {"slot":slot[0],"enabled":False}

    @router.post("/devices/{slot}/tracking")
    async def activate(request:Request,slot:int,enabled:bool):
        guard(request)
        async with await connect() as db:
            await account(request,db)
            result = await db.execute("UPDATE web1.devices SET enabled=%s WHERE slot=%s",(enabled,slot))
            if not result.rowcount:
                raise HTTPException(404)
        return {"enabled":enabled}

    @router.post("/live/ingest")
    async def ingest(request:Request,data:Batch):
        guard(request)
        auth = request.headers.get("authorization","")
        if not auth.startswith("Bearer ") or not data.consent:
            raise HTTPException(403)
        token = digest(auth[7:])
        async with await connect() as db:
            uid = (await (await db.execute("SELECT web1.receiver(%s)",(token,))).fetchone())[0]
            if not uid:
                bad_ingest.take(peer(request),"bad_ingest",30)
                raise HTTPException(401)
            per_device.take(token,"ingest",60)
            await db.execute("SET LOCAL statement_timeout='30s'")
            await db.execute("SELECT set_config('web1.user_id',%s,true)",(str(uid),))
            await lock_account(db, uid)
            old = await (await db.execute("SELECT track_id FROM web1.receipts WHERE device=%s AND batch=%s",(token,data.batch))).fetchone()
            if old:
                return {"track":old[0],"duplicate":True}
            # Use exactly the same identity as imports and sync, including duplicates
            # in this batch itself. Keep genuinely distinct coordinates.
            points = [p for _, p in await unseen_fixes(db, uid,
                       enumerate(sorted(data.points, key=lambda p:p.time)))]
            # Continue the device's latest track when this batch follows within 10 minutes;
            # late or far-apart batches start a new track.
            # Latest point per receipt track via the primary key (index-only, ~1 ms)
            # instead of joining all points against every receipt (~400 ms at 240k points).
            last = await (await db.execute("""SELECT t.track_id,l.seq,l.recorded_at
                FROM (SELECT DISTINCT track_id FROM web1.receipts WHERE user_id=%s AND device=%s) t
                CROSS JOIN LATERAL (SELECT p.seq,p.recorded_at FROM web1.points p
                  WHERE p.user_id=%s AND p.track_id=t.track_id AND p.segment_no=0
                  ORDER BY p.seq DESC LIMIT 1) l
                ORDER BY l.recorded_at DESC LIMIT 1""",(uid,token,uid))).fetchone()
            if not points:
                return {"track":last[0] if last else None,"duplicate":True}
            if points and last and last[2]<=points[0].time<=last[2]+timedelta(minutes=10):
                track,start = last[0],last[1]+1
            else:
                track,start = uuid4(),0
                await db.execute("INSERT INTO web1.tracks VALUES(%s,%s)",(uid,track))
                await db.execute("INSERT INTO web1.segments VALUES(%s,%s,0)",(uid,track))
            heights = await asyncio.to_thread(lambda:[sample(p.lat,p.lon,p.altitude) for p in points])
            inserted = await insert_fixes(db, uid, track, enumerate(points, start), heights)
            if inserted and not (await (await db.execute("SELECT web1.reserve(%s)",(256*inserted,))).fetchone())[0]:
                raise HTTPException(413)
            await db.execute("INSERT INTO web1.receipts VALUES(%s,%s,%s,%s,%s)",(uid,track,token,data.batch,inserted))
        return {"track":track,"duplicate":False}

    @router.get("/live/stream")
    async def stream(request:Request):
        async with await connect() as db:
            uid, _ = await account(request,db)
        per_device.take(uid, "stream", 20)
        signal = broker.subscribe(uid)
        if signal is None:
            raise HTTPException(429,headers={"Retry-After":"15"})

        async def events():
            deadline = monotonic() + STREAM_LIFETIME
            previous = object()
            sequence = 0
            try:
                while True:
                    # Clear before the read: a commit during the query wakes the
                    # next iteration. Reauth and re-read on every heartbeat too.
                    signal.clear()
                    try:
                        async with await connect() as db:
                            owner, _ = await account(request,db)
                            if owner != uid:
                                raise HTTPException(401)
                            tids = [r[0] for r in await (await db.execute("""SELECT DISTINCT r.track_id
                               FROM web1.receipts r JOIN web1.devices d
                                 ON d.user_id=r.user_id AND d.token_digest=r.device AND d.enabled
                               WHERE r.user_id=%s""",(uid,))).fetchall()]
                            row = None
                            hidden_last = None
                            if tids:
                                row = await (await db.execute("""SELECT p.recorded_at,ST_Y(p.position),ST_X(p.position),
                                   coalesce(p.altitude_m,p.estimate),p.dem_source FROM web1.visible p
                                   WHERE p.user_id=%s AND p.track_id = ANY(%s)
                                   ORDER BY p.recorded_at DESC,p.track_id DESC,p.segment_no DESC,p.seq DESC LIMIT 1""",
                                   (uid,tids))).fetchone()
                                latest_raw = (await (await db.execute("""SELECT max(p.recorded_at)
                                   FROM web1.points p WHERE p.user_id=%s AND p.track_id = ANY(%s)""",
                                   (uid,tids))).fetchone())[0]
                                if latest_raw is not None and (row is None or latest_raw > row[0]):
                                    hidden_last = latest_raw
                    except HTTPException as exc:
                        yield "event: auth\ndata: null\n\n" if exc.status_code == 401 else "event: unavailable\ndata: null\n\n"
                        return
                    except (psycopg.Error, psycopg_pool.PoolTimeout):
                        yield "event: unavailable\ndata: null\n\n"
                        return
                    state = (row, hidden_last)
                    if state != previous:
                        sequence += 1
                        previous = state
                        # Preserve the old array/null JSON protocol for existing clients.
                        yield f"id: {sequence}\ndata: "+json.dumps(row,default=str)+"\n\n"
                        if hidden_last is not None:
                            yield "event: privacy\ndata: "+json.dumps({"hidden":True,"last":hidden_last},default=str)+"\n\n"
                    else:
                        yield "event: heartbeat\ndata: "+json.dumps({"mode":"push" if broker.ready else "fallback"})+"\n\n"
                    remaining = deadline - monotonic()
                    if remaining <= 0 or await request.is_disconnected():
                        return
                    try:
                        await asyncio.wait_for(signal.wait(), min(remaining,HEARTBEAT if broker.ready else FALLBACK))
                        # Coalesce bursts; never flood a browser with per-fix updates.
                        await asyncio.sleep(min(MIN_UPDATE,max(0,deadline-monotonic())))
                    except asyncio.TimeoutError:
                        pass
                    if monotonic() >= deadline:
                        return
            finally:
                broker.unsubscribe(uid,signal)
        return StreamingResponse(events(),media_type="text/event-stream",
            headers={"Cache-Control":"no-store","X-Accel-Buffering":"no"},
            background=BackgroundTask(broker.unsubscribe,uid,signal))
    return router
