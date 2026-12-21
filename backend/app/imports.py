import base64
from uuid import UUID

from fastapi import APIRouter, HTTPException, Request, Response

from .dedup import lock_account

TUS = "1.0.0"
BATCH = 50000
# Bound duplicate-source metadata separately from the unique GPS point quota.
# 1 GiB / 256 bytes (the current free account's logical point capacity).
MAX_POINT_REFERENCES = 2**30 // 256


def upload_routes(connect, account, guard):
    router = APIRouter(prefix="/api/v1")

    def check(req):
        guard(req)
        if req.headers.get("tus-resumable") != TUS:
            raise HTTPException(412, headers={"Tus-Version": TUS})

    async def lookup(db, job, lock=False):
        if lock:
            # Advisory lock instead of FOR UPDATE: the save progress is written to the same row
            # from a second connection while the save transaction runs.
            await db.execute("SELECT pg_advisory_xact_lock(hashtext(%s))", (str(job),))
        row = await (await db.execute(
            "SELECT size,received,state,total FROM web1.imports WHERE id=%s", (job,))).fetchone()
        if not row:
            raise HTTPException(404)
        return row

    @router.options("/uploads/{job}")
    @router.options("/uploads")
    async def options(job: UUID | None = None):
        return Response(status_code=204, headers={"Tus-Version":TUS, "Tus-Resumable":TUS,
                                                  "Tus-Extension":"creation,termination"})

    @router.post("/uploads", status_code=201)
    async def create(request: Request, response: Response):
        check(request)
        length = request.headers.get("upload-length","")
        if not length.isascii() or not length.isdigit() or len(length)>10 or not 0<int(length)<=2**30:
            raise HTTPException(413)
        size = int(length)
        name = None
        for item in request.headers.get("upload-metadata","").split(",")[:8]:
            key, _, value = item.strip().partition(" ")
            if key == "filename":
                try:
                    name = base64.b64decode(value, validate=True).decode()[:200].strip() or None
                except ValueError:
                    pass
        async with await connect() as db:
            uid, _ = await account(request, db)
            if not (await (await db.execute("SELECT web1.reserve(%s)",(size,))).fetchone())[0]:
                raise HTTPException(413)
            job = (await (await db.execute(
                "INSERT INTO web1.imports(user_id,size,name) VALUES(%s,%s,%s) RETURNING id",
                (uid,size,name))).fetchone())[0]
            if (await (await db.execute("SELECT count(*) FROM web1.imports WHERE state<>'done'")).fetchone())[0]>3:
                raise HTTPException(429)
        response.headers["Location"] = f"/api/v1/uploads/{job}"
        response.headers["Tus-Resumable"] = TUS
        return {"id":job}

    @router.head("/uploads/{job}")
    async def head(job: UUID, request: Request):
        async with await connect() as db:
            await account(request, db)
            size, offset, *_ = await lookup(db, job)
        return Response(headers={"Upload-Offset":str(offset),"Upload-Length":str(size),"Tus-Resumable":TUS})

    @router.patch("/uploads/{job}")
    async def append(job: UUID, request: Request):
        check(request)
        if request.headers.get("content-type") != "application/offset+octet-stream":
            raise HTTPException(415)
        async with await connect() as db:
            uid, _ = await account(request, db)
            size, offset, state, _ = await lookup(db, job)
            if state != "upload" or request.headers.get("upload-offset") != str(offset):
                raise HTTPException(409)
        content = bytearray()
        async for part in request.stream():
            if len(content)+len(part)>min(size-offset, 4*1024**2):
                raise HTTPException(413)
            content.extend(part)
        end = offset+len(content)
        if end<size and len(content)<65536:
            raise HTTPException(400)
        async with await connect() as db:
            if (await account(request, db))[0] != uid:
                raise HTTPException(403)
            if (await lookup(db, job, True))[1:3] != (offset,"upload"):
                raise HTTPException(409)
            await db.execute("INSERT INTO web1.chunks VALUES(%s,%s,%s,%s)", (uid,job,offset,content))
            await db.execute("UPDATE web1.imports SET touched=now(),received=%s,state=%s WHERE id=%s",
                             (end,"queued" if end==size else "upload",job))
        return Response(status_code=204, headers={"Upload-Offset":str(end),"Tus-Resumable":TUS})

    @router.delete("/uploads/{job}")
    async def cancel(job: UUID, request: Request):
        check(request)
        async with await connect() as db:
            await account(request, db)
            if (await lookup(db,job,True))[2]=="done":
                raise HTTPException(409)
            await db.execute("SELECT web1.cancel_import(%s)", (job,))
        return Response(status_code=204,headers={"Tus-Resumable":TUS})

    @router.get("/imports/{job}/status")
    async def status(job: UUID, request: Request, compare: bool = False):
        async with await connect() as db:
            await account(request, db)
            size, received, state, total = await lookup(db,job)
            events, skipped, error, source, phase, progress, quality = await (await db.execute(
                "SELECT events,skipped,error,source,phase,progress,quality FROM web1.imports WHERE id=%s",(job,))).fetchone()
            overlap = None
            if compare and state == "preview":
                overlap = (await (await db.execute("""SELECT count(*) FROM web1.preview v
                    WHERE v.id=%s AND EXISTS (SELECT FROM web1.points p WHERE p.user_id=v.user_id
                    AND p.recorded_at=v.recorded_at AND ST_X(p.position)=ST_X(v.position)
                    AND ST_Y(p.position)=ST_Y(v.position))""", (job,))).fetchone())[0]
        return dict(size=size,received=received,state=state,points=total,events=events,overlap=overlap,
                    skipped=skipped,error=error,source=source,phase=phase,progress=progress,quality=quality)

    @router.post("/imports/{job}/commit")
    async def commit(job: UUID, request: Request):
        return await save(job, request)

    async def report(uid, job, progress):
        # Committed on its own connection, so every API process sees it while the save transaction runs.
        async with await connect() as side:
            await side.execute("SELECT set_config('web1.user_id',%s,true)", (str(uid),))
            await side.execute("UPDATE web1.imports SET phase='save',progress=%s WHERE id=%s AND state='preview'",
                               (progress, job))

    async def save(job, request):
        guard(request)
        async with await connect() as db:
            uid, _ = await account(request, db)
            # Imports, live ingestion, sync and deletion must serialize per account.
            await lock_account(db, uid)
            size, _, state, total = await lookup(db,job,True)
            if state == "done" and request.query_params.get("retry") == "1":
                events, duplicates = await (await db.execute(
                    "SELECT events,duplicate_count FROM web1.imports WHERE id=%s", (job,),
                )).fetchone()
                return {"track":job,"points":total,"events":events,"duplicates":duplicates,"replayed":True}
            if state != "preview":
                raise HTTPException(409)
            await db.execute("SET LOCAL statement_timeout='300s'")
            await db.execute("INSERT INTO web1.tracks VALUES(%s,%s)", (uid,job))
            await db.execute("INSERT INTO web1.segments SELECT DISTINCT user_id,id,segment FROM web1.preview WHERE id=%s", (job,))
            # Account-wide deduplication: skip points and stays/activities that are already stored.
            # Batches by sequence number so that the status endpoint can report progress.
            last = (await (await db.execute("SELECT coalesce(max(seq),-1) FROM web1.preview WHERE id=%s",(job,))).fetchone())[0]
            points, start = 0, 0
            refs = (await (await db.execute(
                "SELECT count(*) FROM web1.point_refs WHERE user_id=%s", (uid,))).fetchone())[0]
            await report(uid, job, 0.0)
            while start <= last:
                points += (await db.execute("""INSERT INTO web1.points (user_id,track_id,segment_no,seq,recorded_at,position,altitude_m,estimate,dem_source)
                    SELECT v.user_id,v.id,v.segment,v.seq,v.recorded_at,v.position,v.altitude,v.estimate,v.dem_source
                    FROM web1.preview v WHERE v.id=%s AND v.seq>=%s AND v.seq<%s AND NOT EXISTS(SELECT FROM web1.points p
                     WHERE p.user_id=v.user_id AND p.recorded_at=v.recorded_at
                     AND ST_X(p.position)=ST_X(v.position) AND ST_Y(p.position)=ST_Y(v.position))""",
                    (job,start,start+BATCH))).rowcount
                # Link duplicate positions to their actual stored owner; do not
                # double-charge. If the owner is later deleted, another import
                # holding this reference can receive the point.
                refs += (await db.execute("""INSERT INTO web1.point_refs
                    (user_id,import_id,source_segment,source_seq,point_track,point_segment,point_seq)
                    SELECT v.user_id,v.id,v.segment,v.seq,p.track_id,p.segment_no,p.seq
                    FROM web1.preview v
                    CROSS JOIN LATERAL (
                        SELECT track_id,segment_no,seq FROM web1.points p
                        WHERE p.user_id=v.user_id AND p.recorded_at=v.recorded_at
                          AND ST_X(p.position)=ST_X(v.position) AND ST_Y(p.position)=ST_Y(v.position)
                        ORDER BY (p.track_id=v.id) DESC,p.track_id,p.segment_no,p.seq LIMIT 1
                    ) p
                    WHERE v.id=%s AND v.seq>=%s AND v.seq<%s AND p.track_id<>v.id
                    ON CONFLICT DO NOTHING""",(job,start,start+BATCH))).rowcount
                if refs > MAX_POINT_REFERENCES:
                    raise HTTPException(413, detail="point_reference_limit")
                start += BATCH
                await report(uid, job, .95*min(1,start/(last+1)))
            # Keep genuinely different events: a common start alone does not identify a
            # journey. DISTINCT ON also removes duplicates within this import statement.
            events = (await db.execute("""WITH candidates AS (
                SELECT DISTINCT ON (kind,started,ended,ST_X(position),ST_Y(position),
                    ST_X(finish),ST_Y(finish),name,mode,metres) *
                FROM web1.preview_events WHERE id=%s
                ORDER BY kind,started,ended,ST_X(position),ST_Y(position),
                    ST_X(finish),ST_Y(finish),name,mode,metres,seq
                )
                INSERT INTO web1.events(user_id,track_id,seq,kind,started,ended,position,finish,name,mode,metres)
                SELECT v.user_id,v.id,v.seq,v.kind,v.started,v.ended,v.position,v.finish,v.name,v.mode,v.metres
                FROM candidates v WHERE NOT EXISTS(SELECT FROM web1.events e
                 WHERE e.user_id=v.user_id AND e.kind=v.kind AND e.started IS NOT DISTINCT FROM v.started
                 AND e.ended IS NOT DISTINCT FROM v.ended
                 AND ST_X(e.position)=ST_X(v.position) AND ST_Y(e.position)=ST_Y(v.position)
                 AND ST_X(e.finish) IS NOT DISTINCT FROM ST_X(v.finish)
                 AND ST_Y(e.finish) IS NOT DISTINCT FROM ST_Y(v.finish)
                 AND e.name IS NOT DISTINCT FROM v.name AND e.mode IS NOT DISTINCT FROM v.mode
                 AND e.metres IS NOT DISTINCT FROM v.metres)""",(job,))).rowcount
            old_events = (await (await db.execute("SELECT events FROM web1.imports WHERE id=%s",(job,))).fetchone())[0]
            duplicates = total+old_events-points-events
            delta = (points+events)*256-size
            if delta>0 and not (await (await db.execute("SELECT web1.reserve(%s)",(delta,))).fetchone())[0]:
                raise HTTPException(413)
            await db.execute("UPDATE web1.imports SET total=%s,events=%s,duplicate_count=%s,phase=NULL,progress=1 WHERE id=%s",(points,events,duplicates,job))
            await db.execute("DELETE FROM web1.preview WHERE id=%s",(job,))
            await db.execute("DELETE FROM web1.preview_events WHERE id=%s",(job,))
            await db.execute("SELECT web1.settle_import(%s)",(job,))
        return {"track":job,"points":points,"events":events,"duplicates":duplicates}
    return router
