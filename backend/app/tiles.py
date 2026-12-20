from collections import OrderedDict
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import AwareDatetime, BaseModel


class Interval(BaseModel):
    start: AwareDatetime = datetime(1,1,1,tzinfo=timezone.utc)
    end: AwareDatetime = datetime(9999,12,31,tzinfo=timezone.utc)


def tile_routes(connect, account):
    router = APIRouter(prefix="/api/v1/map")
    cache = OrderedDict()

    @router.get("/tiles/{z}/{x}/{y}")
    async def tile(z:int,x:int,y:int,request:Request,start:AwareDatetime|None=None,end:AwareDatetime|None=None):
        period = Interval(**{k:v for k,v in dict(start=start,end=end).items() if v})
        if not (0<=z<=22 and 0<=x<2**z and 0<=y<2**z and period.start<period.end):
            raise HTTPException(422)
        async with await connect() as db:
            await db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
            uid, _ = await account(request,db)
            await db.execute("SET LOCAL statement_timeout='15s'")
            version = await (await db.execute("SELECT version FROM web1.map_version")).fetchone()
            params = (z,x,y,period.start,period.end)
            key = (uid,version,params)
            if key not in cache:
                payload = (await (await db.execute("SELECT web1.tile(%s,%s,%s,%s,%s)",params)).fetchone())[0]
                if len(payload)>512*1024:
                    raise HTTPException(413)
                cache[key] = payload
                if len(cache)>64:
                    cache.popitem(last=False)
            cache.move_to_end(key)
            return Response(cache[key],media_type="application/vnd.mapbox-vector-tile")

    return router
