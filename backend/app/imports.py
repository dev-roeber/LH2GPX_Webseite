import base64
from uuid import UUID

from fastapi import APIRouter, HTTPException, Request, Response

from .dedup import lock_account

TUS = "1.0.0"

def upload_routes(connect, account, guard, saver):
    router = APIRouter(prefix="/api/v1")

    def check(req):
        guard(req)
        if req.headers.get("tus-resumable") != TUS:
            raise HTTPException(412, headers={"Tus-Version": TUS})

    async def lookup(db, job, lock=False):
        if lock:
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
            uid, _ = await account(request, db)
            await lock_account(db, uid)
            if (await lookup(db,job,True))[2]=="done":
                raise HTTPException(409)
            if (await (await db.execute("SELECT saving FROM web1.imports WHERE id=%s",(job,))).fetchone())[0]:
                raise HTTPException(409, detail="saving")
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

    async def save(job, request):
        guard(request)
        async with await connect() as db:
            uid, _ = await account(request, db)
            _, _, state, total = await lookup(db, job)
            if state == "done" and request.query_params.get("retry") == "1":
                events, duplicates = await (await db.execute(
                    "SELECT events,duplicate_count FROM web1.imports WHERE id=%s", (job,),
                )).fetchone()
                return {"track":job,"points":total,"events":events,"duplicates":duplicates,"replayed":True}
            if state != "preview":
                raise HTTPException(409)
        # Saving goes on when the client leaves. A repeated request joins the running one.
        return await saver.result(uid, job)
    return router
