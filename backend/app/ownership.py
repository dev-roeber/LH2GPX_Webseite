"""Authenticated account data controls. No IDs, files or GPS data in logs."""
import time
from uuid import UUID

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import StreamingResponse

from .accounts import SESSION, cookie, digest
from .dedup import lock_account


class AccountLimits:
    """One bounded table per API process, shared by all sessions of a user."""
    def __init__(self):
        self.windows = {}

    def take(self, uid, group, limit):
        now = time.monotonic()
        key = (uid, group)
        if len(self.windows) >= 8192:
            self.windows = {k:v for k,v in self.windows.items() if v[1] > now}
            if key not in self.windows and len(self.windows) >= 8192:
                raise HTTPException(429, headers={"Retry-After":"60"})
        count, end = self.windows.get(key, (0, now+60))
        if now >= end:
            count, end = 0, now+60
        if count >= limit:
            raise HTTPException(429, headers={"Retry-After":str(1+int(end-now))})
        self.windows[key] = count+1, end


def routes(connect, account, guard):
    router = APIRouter(prefix="/api/v1")

    @router.get("/imports")
    async def imports(request: Request, after: UUID | None = None):
        async with await connect() as db:
            await account(request, db)
            return await (await db.execute("""SELECT id,created,state,total,size,events,error,name FROM web1.imports
                WHERE id > %s ORDER BY id LIMIT 100""", (after or UUID(int=0),))).fetchall()

    @router.delete("/imports/{job}", status_code=204)
    async def remove(job: UUID, request: Request):
        guard(request)
        if request.headers.get("x-confirm-delete") != str(job):
            raise HTTPException(403)
        async with await connect() as db:
            uid, _ = await account(request, db)
            # Rehoming overlapping imports can take longer than the ordinary 3s query budget.
            await db.execute("SET LOCAL statement_timeout='300s'")
            await lock_account(db, uid)
            if not (await (await db.execute("SELECT web1.remove_import(%s)",(job,))).fetchone())[0]:
                raise HTTPException(404)
        return Response(status_code=204)

    @router.delete("/account", status_code=204)
    async def erase(request: Request):
        guard(request)
        if request.headers.get("x-confirm-delete") != "account":
            raise HTTPException(403)
        async with await connect() as db:
            uid, _ = await account(request, db)
            await db.execute("SET LOCAL statement_timeout='300s'")
            await lock_account(db, uid)
            key = digest(request.cookies[SESSION])
            if not (await (await db.execute("SELECT web1.remove_account(%s)",(key,))).fetchone())[0]:
                raise HTTPException(401)
        response = Response(status_code=204)
        cookie(response, SESSION, "", 0)
        return response

    @router.get("/account/export")
    async def export(request: Request):
        if request.headers.get("sec-fetch-site") not in (None, "same-origin"):
            raise HTTPException(403)
        async with await connect() as db:
            uid, _ = await account(request, db)

        async def rows():
            async with await connect() as db:
                await db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
                if (await account(request, db))[0] != uid:
                    return
                yield '{"version":1'
                # Explicit allowlist. No credentials, device keys or session proofs.
                for name, query in (
                    ("account","SELECT user_id,created_at FROM web1.users"),
                    ("imports","SELECT id,created,state,total,size,events,skipped,error,source,name FROM web1.imports"),
                    ("tracks","SELECT track_id FROM web1.tracks"),
                    ("points","""SELECT track_id,segment_no,seq,recorded_at,ST_Y(position) AS lat,
                        ST_X(position) AS lon,altitude_m,estimate,dem_source FROM web1.points
                        ORDER BY track_id,segment_no,seq"""),
                    ("point_references","""SELECT import_id,source_segment,source_seq,point_track,point_segment,point_seq
                        FROM web1.point_refs ORDER BY import_id,source_segment,source_seq"""),
                    ("events","""SELECT track_id,seq,kind,started,ended,ST_Y(position) AS lat,ST_X(position) AS lon,
                        ST_Y(finish) AS end_lat,ST_X(finish) AS end_lon,name,mode,metres FROM web1.events
                        ORDER BY track_id,seq"""),
                    ("zones","SELECT id,ST_Y(center::geometry) AS lat,ST_X(center::geometry) AS lon,radius FROM web1.zones"),
                    ("devices","SELECT slot,label,enabled FROM web1.devices"),
                    ("photos","SELECT id,created,day,name,taken,track,dist,encode(content,'base64') AS content_base64 FROM web1.photos"),
                ):
                    yield ',"'+name+'":['
                    first = True
                    async with db.cursor(name="download") as cur:
                        cur.itersize = 1 if name=="photos" else 512
                        await cur.execute("SELECT row_to_json(item)::text FROM ("+query+") item")
                        async for row in cur:
                            yield ("" if first else ",")+row[0]
                            first = False
                    yield "]"
                yield "}"
        return StreamingResponse(rows(),media_type="application/json", headers={
            "Content-Disposition":'attachment; filename="LH2GPX-Konto.json"',
            "X-Content-Type-Options":"nosniff"})
    return router
