from uuid import UUID

from fastapi import APIRouter,HTTPException,Request


def routes(connect,account):
    router = APIRouter(prefix="/api/v1")

    @router.get("/tracks")
    async def library(request:Request):
        async with await connect() as db:
            await account(request,db)
            return await (await db.execute("""SELECT track_id,min(recorded_at),count(*)
                FROM web1.visible GROUP BY track_id ORDER BY min(recorded_at) DESC LIMIT 100""")).fetchall()

    @router.get("/tracks/{track}")
    async def geometry(request:Request,track:UUID):
        async with await connect() as db:
            await account(request,db)
            rows = await (await db.execute("""SELECT reason,ST_Y(geom),ST_X(geom),
               extract(epoch FROM stamp)*1000,height,dem_source FROM web1.legs(%s) l
               JOIN web1.points p ON p.track_id=%s AND p.segment_no=l.n AND p.seq=l.seqno
               ORDER BY n,seqno LIMIT 50001""",(track,track))).fetchall()
        if len(rows)>50000:
            raise HTTPException(413)
        groups = []
        for reason,y,x,t,h,source in rows:
            if reason or not groups:
                groups.append([])
            groups[-1].append([y,x,int(t),h,source])
        return groups

    return router
