from fastapi import APIRouter, HTTPException, Request


def summarize(rows,year):
    days,months,years = {},{},{}
    for day,m,s in rows:
        key = day.isoformat()
        for table,label in ((days,key),(months,key[:7]),(years,key[:4])):
            item = table.setdefault(label,dict(metres=0,seconds=0))
            item["metres"] += m
            item["seconds"] += s
    selected = [k for k in days if k.startswith(str(year)+"-")]
    totals = [years.get(str(y),{}).get("metres",0) for y in (year,year-1)]
    return dict(days=days,months=months,years=years,delta_metres=totals[0]-totals[1],
                wrapped=dict(active_days=len(selected),longest_day=max(selected,
                key=lambda k:days[k]["metres"],default=None)),zone="UTC")


def stats_routes(connect,account):
    router = APIRouter(prefix="/api/v1")

    @router.get("/stats/{year}")
    async def stats(request: Request,year:int):
        if not 1001<=year<=9998:
            raise HTTPException(422)
        async with await connect() as db:
            await account(request,db)
            await db.execute("SET LOCAL statement_timeout='15s'")
            await db.execute("SELECT web1.refresh_daily()")
            rows = await (await db.execute("""SELECT day,metres,seconds FROM web1.daily
               WHERE day>=make_date(%s,1,1) AND day<make_date(%s,1,1)
               ORDER BY day""",(year-1,year+1))).fetchall()
            result = summarize(rows,year)
            result["regions"] = await (await db.execute("""SELECT floor(ST_X(position)),floor(ST_Y(position)),count(*)
               FROM web1.visible WHERE recorded_at>=make_timestamptz(%s,1,1,0,0,0,'UTC')
               AND recorded_at<make_timestamptz(%s,1,1,0,0,0,'UTC')
               GROUP BY 1,2 ORDER BY 3 DESC LIMIT 10""",(year,year+1))).fetchall()
        return result

    return router
