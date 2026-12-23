from PIL import Image
import asyncio
import os
import signal
import time
from datetime import date, datetime
from pathlib import Path
from uuid import UUID

import psycopg
from fastapi import APIRouter, HTTPException, Request,Response

from .render import FORMATS,photo,photo_semaphore,render


def routes(connect,account,guard):
    router = APIRouter(prefix="/api/v1")

    @router.post("/photos")
    async def upload(request:Request,day:date|None=None,name:str="",taken:datetime|None=None,
                     track:str|None=None,dist:int|None=None):
        guard(request)
        if len(name)>200 or (track and len(track)>80) or (dist is not None and not 0<=dist<=100000):
            raise HTTPException(422)
        async with await connect() as db:
            await account(request,db)
        data = bytearray()
        async for block in request.stream():
            if len(data)+len(block)>8*1024**2:
                raise HTTPException(413)
            data.extend(block)
        async with photo_semaphore():
            try:
                content = await asyncio.to_thread(photo,data)
            except (ValueError,OSError,Image.DecompressionBombError):
                raise HTTPException(422) from None
        async with await connect() as db:
            uid,_ = await account(request,db)
            if not (await (await db.execute("SELECT web1.reserve(%s)",(len(content),))).fetchone())[0]:
                raise HTTPException(413)
            row = await (await db.execute("""INSERT INTO web1.photos(user_id,content,day,name,taken,track,dist)
                VALUES(%s,%s,%s,%s,%s,%s,%s) RETURNING id""",(uid,content,day,name or None,taken,track or None,dist))).fetchone()
        return {"id":row[0]}

    @router.get("/photos")
    async def gallery(request:Request,day:date|None=None,until:date|None=None,located:bool=False):
        async with await connect() as db:
            await account(request,db)
            if located:
                # App photos with a capture location (none inside privacy zones), for the map layer.
                rows = await (await db.execute("""SELECT p.id,p.taken,p.name,ST_Y(p.place::geometry),ST_X(p.place::geometry)
                    FROM web1.photos p WHERE p.place IS NOT NULL
                    AND NOT EXISTS(SELECT FROM web1.zones z WHERE ST_DWithin(z.center,p.place,z.radius))
                    ORDER BY p.taken DESC NULLS LAST LIMIT 5000""")).fetchall()
                return [dict(zip(("id","taken","name","lat","lon"),row,strict=True)) for row in rows]
            rows = await (await db.execute("""SELECT id,created,day,name,taken,track,dist FROM web1.photos
                WHERE %(d)s::date IS NULL OR day BETWEEN %(d)s AND %(u)s ORDER BY coalesce(taken,created) LIMIT 500""",{"d":day,"u":until or day})).fetchall()
        keys = ("id","created","day","name","taken","track","dist")
        return [dict(zip(keys,row,strict=True)) for row in rows]

    @router.get("/photos/{item}")
    async def image(request:Request,item:UUID):
        async with await connect() as db:
            await account(request,db)
            row = await (await db.execute("SELECT content FROM web1.photos WHERE id=%s",(item,))).fetchone()
            if not row:
                raise HTTPException(404)
            return Response(row[0],media_type="image/jpeg")

    @router.delete("/photos/{item}")
    async def remove(request:Request,item:UUID):
        guard(request)
        async with await connect() as db:
            await account(request,db)
            await db.execute("SELECT web1.remove_photo(%s)",(item,))
        return {"deleted":True}

    @router.post("/exports/{track}/{fmt}",status_code=202)
    async def export(request:Request,track:UUID,fmt:str,estimated:bool=False):
        guard(request)
        if fmt not in FORMATS:
            raise HTTPException(422)
        async with await connect() as db:
            uid,_ = await account(request,db)
            await db.execute("SELECT pg_advisory_xact_lock(hashtext(%s))",(str(uid),))
            if (await (await db.execute("SELECT count(*) FROM web1.exports")).fetchone())[0]>=5:
                raise HTTPException(429)
            row = await (await db.execute("""INSERT INTO web1.exports(user_id,track_id,format,estimated)
                SELECT user_id,track_id,%s,%s FROM web1.tracks WHERE track_id=%s RETURNING id""",(fmt,estimated,track))).fetchone()
            if not row:
                raise HTTPException(404)
        return {"id":row[0]}

    @router.get("/exports/{job}")
    async def result(request:Request,job:UUID):
        async with await connect() as db:
            await account(request,db)
            row = await (await db.execute("""SELECT state,format,content FROM web1.exports e
                WHERE id=%s AND created>now()-interval '1 hour' AND
                (state<>'done' OR version=(SELECT version FROM web1.map_version))""",(job,))).fetchone()
        if not row:
            raise HTTPException(404)
        if row[0]!="done":
            return {"state":row[0]}
        return Response(row[2],media_type="application/octet-stream",
                        headers={"Content-Disposition":"attachment; filename=track."+row[1]})
    return router


def process(db):
    with db.transaction():
        claim = db.execute("SELECT * FROM web1.export_next()").fetchone()
        if not claim:
            return False
        uid,job = claim
        db.execute("SELECT set_config('web1.user_id',%s,true)",(str(uid),))
        try:
            with db.transaction():
                track,fmt,estimated = db.execute("SELECT track_id,format,estimated FROM web1.exports WHERE id=%s",(job,)).fetchone()
                version = db.execute("SELECT version FROM web1.map_version").fetchone()[0]
                rows = db.execute("""SELECT ST_X(geom),ST_Y(geom),stamp,
                    CASE WHEN %s THEN height ELSE p.altitude_m END,reason,
                    CASE WHEN %s THEN p.dem_source END
                    FROM web1.legs(%s) l JOIN web1.points p ON p.track_id=%s AND p.segment_no=n
                    AND p.seq=seqno ORDER BY n,seqno LIMIT 50001""",(estimated,estimated,track,track)).fetchall()
                data = render(rows,fmt)
                db.execute("UPDATE web1.exports SET content=%s,state='done',version=%s WHERE id=%s",(data,version,job))
        except Exception:
            db.execute("UPDATE web1.exports SET state='failed' WHERE id=%s",(job,))
    return True


if __name__=="__main__":
    # Python runs as PID 1, where an unhandled SIGTERM is ignored: every release waited 10 s for SIGKILL.
    stopping = []
    signal.signal(signal.SIGTERM,lambda *_:stopping.append(True))
    with psycopg.connect(host=os.environ["WEB1_HOST"],dbname="web1",user="web1_api",
                         password=Path(os.environ["WEB1_PASSWORD"]).read_text().strip(),autocommit=True) as db:
        while not stopping:
            db.execute("SELECT web1.expire_exports()")
            if not process(db):
                time.sleep(5)
