from datetime import timedelta
import asyncio
import base64
import io
import json
import secrets
from uuid import UUID,uuid4

import qrcode
from fastapi import APIRouter,HTTPException,Request
from fastapi.responses import StreamingResponse
from pydantic import AwareDatetime,BaseModel,Field,StrictBool

from .accounts import SESSION,digest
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


def routes(connect,account,guard):
    per_device = AccountLimits()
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
        per_device.take(token,"ingest",60)
        async with await connect() as db:
            uid = (await (await db.execute("SELECT web1.receiver(%s)",(token,))).fetchone())[0]
            if not uid:
                raise HTTPException(401)
            await db.execute("SELECT set_config('web1.user_id',%s,true)",(str(uid),))
            await db.execute("SELECT pg_advisory_xact_lock(hashtext(%s))",(str(uid),))
            old = await (await db.execute("SELECT track_id FROM web1.receipts WHERE device=%s AND batch=%s",(token,data.batch))).fetchone()
            if old:
                return {"track":old[0],"duplicate":True}
            points = sorted(data.points,key=lambda p:p.time)
            # Skip fixes that are already stored (resent or overlapping batches).
            stored = {(t,round(y,7),round(x,7)) for t,y,x in await (await db.execute("""SELECT recorded_at,ST_Y(position),ST_X(position)
                FROM web1.points WHERE user_id=%s AND recorded_at BETWEEN %s AND %s""",
                (uid,points[0].time,points[-1].time))).fetchall()}
            points = [p for p in points if (p.time,round(p.lat,7),round(p.lon,7)) not in stored]
            # Continue the device's latest track when this batch follows within 10 minutes;
            # late or far-apart batches start a new track.
            last = await (await db.execute("""SELECT r.track_id,max(p.seq),max(p.recorded_at) FROM web1.receipts r
                JOIN web1.points p ON p.user_id=r.user_id AND p.track_id=r.track_id AND p.segment_no=0
                WHERE r.device=%s GROUP BY r.track_id ORDER BY 3 DESC LIMIT 1""",(token,))).fetchone()
            if not points:
                return {"track":last[0] if last else None,"duplicate":True}
            if not (await (await db.execute("SELECT web1.reserve(%s)",(256*len(points),))).fetchone())[0]:
                raise HTTPException(413)
            if points and last and last[2]<=points[0].time<=last[2]+timedelta(minutes=10):
                track,start = last[0],last[1]+1
            else:
                track,start = uuid4(),0
                await db.execute("INSERT INTO web1.tracks VALUES(%s,%s)",(uid,track))
                await db.execute("INSERT INTO web1.segments VALUES(%s,%s,0)",(uid,track))
            heights = await asyncio.to_thread(lambda:[sample(p.lat,p.lon,p.altitude) for p in points])
            async with db.cursor() as cur:
                await cur.executemany("""INSERT INTO web1.points VALUES(%s,%s,0,%s,%s,ST_Point(%s,%s,4326),%s,%s,%s)""",
                    [(uid,track,i,p.time,p.lon,p.lat,p.altitude,h,src) for i,(p,(h,src)) in enumerate(zip(points,heights,strict=True),start)])
            await db.execute("INSERT INTO web1.receipts VALUES(%s,%s,%s,%s,%s)",(uid,track,token,data.batch,len(points)))
        return {"track":track,"duplicate":False}

    @router.get("/live/stream")
    async def stream(request:Request):
        async with await connect() as db:
            await account(request,db)
        async def events():
            for _ in range(30):
                async with await connect() as db:
                    try:
                        await account(request,db)
                    except HTTPException:
                        return
                    row = await (await db.execute("""SELECT recorded_at,ST_Y(position),ST_X(position),
                       coalesce(altitude_m,estimate),dem_source FROM web1.visible JOIN web1.receipts USING(user_id,track_id)
                       JOIN web1.devices ON token_digest=device WHERE enabled ORDER BY recorded_at DESC LIMIT 1""")).fetchone()
                yield "data: "+json.dumps(row,default=str)+"\n\n"
                await asyncio.sleep(2)
        return StreamingResponse(events(),media_type="text/event-stream")
    return router
