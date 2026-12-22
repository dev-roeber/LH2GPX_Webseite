"""Save imports in the background, in short transactions.

One long transaction used to hold the account lock for the whole import, so live points of the
same account had to wait. Each step below takes the lock, moves one batch and stores the position
in the same transaction. A step can be repeated by any process: it always starts at the stored
position, so a crash or restart neither loses nor doubles a point."""
import asyncio
import logging

import psycopg
from fastapi import HTTPException

from .dedup import lock_account

log = logging.getLogger("lh2gpx.import")
BATCH = 50000
# Bound duplicate-source metadata separately from the unique GPS point quota.
# 1 GiB / 256 bytes (the current free account's logical point capacity).
MAX_POINT_REFERENCES = 2**30 // 256
WAIT = 280  # seconds a request waits for the result; saving continues without it
TRIES = 5

SAME = """p.user_id=v.user_id AND p.recorded_at=v.recorded_at
 AND ST_X(p.position)=ST_X(v.position) AND ST_Y(p.position)=ST_Y(v.position)"""


async def _row(cursor):
    return await cursor.fetchone()


class Saver:
    def __init__(self, connect):
        self.connect = connect
        self.tasks = {}
        self.failures = {}
        self.slots = None
        self.sweeper = None

    async def start(self):
        self.sweeper = asyncio.create_task(self._sweep())

    async def stop(self):
        tasks = [t for t in (self.sweeper, *self.tasks.values()) if t]
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)

    async def _sweep(self):
        """Continue what a restart or a database error interrupted."""
        while True:
            try:
                async with await self.connect() as db:
                    jobs = await (await db.execute("SELECT * FROM web1.saving_imports()")).fetchall()
                for uid, job in jobs:
                    self.launch(uid, job)
            except (psycopg.Error, HTTPException):
                pass
            await asyncio.sleep(60)

    def launch(self, uid, job):
        task = self.tasks.get(job)
        if task is None:
            task = self.tasks[job] = asyncio.create_task(self._guarded(uid, job))
            task.add_done_callback(lambda done: (self.tasks.pop(job, None), done.cancelled() or done.exception()))
        return task

    async def result(self, uid, job):
        try:
            return await asyncio.wait_for(asyncio.shield(self.launch(uid, job)), WAIT)
        except TimeoutError:
            raise HTTPException(503, headers={"Retry-After": "5"}) from None

    async def _guarded(self, uid, job):
        self.slots = self.slots or asyncio.Semaphore(2)
        async with self.slots:
            try:
                result = await self._save(uid, job)
            except HTTPException:
                await self._release(uid, job)
                raise
            except Exception as error:
                log.warning("import save failed: %s", type(error).__name__)
                self.failures[job] = self.failures.get(job, 0)+1
                if self.failures[job] >= TRIES:
                    self.failures.pop(job)
                    await self._release(uid, job)
                raise
            self.failures.pop(job, None)
            return result

    async def _release(self, uid, job):
        """Stop trying. What is stored stays; the next save request continues there."""
        async with await self.connect() as db:
            await db.execute("SELECT set_config('web1.user_id',%s,true)", (str(uid),))
            await db.execute("UPDATE web1.imports SET saving=false,phase=NULL WHERE id=%s AND state='preview'", (job,))

    async def _begin(self, db, uid, job):
        await db.execute("SELECT set_config('web1.user_id',%s,true)", (str(uid),))
        await db.execute("SET LOCAL statement_timeout='300s'")
        await lock_account(db, uid)
        row = await _row(await db.execute("""SELECT state,save_next,save_points,save_reserved,size,total,events,duplicate_count
            FROM web1.imports WHERE id=%s""", (job,)))
        if not row:
            raise HTTPException(404)
        if row[0] not in ("preview", "done"):
            raise HTTPException(409)
        return row

    async def _save(self, uid, job):
        last, need = await self._measure(uid, job)
        async with await self.connect() as db:
            state, position, _, _, size, total, events, duplicates = await self._begin(db, uid, job)
            if state == "done":
                return {"track": job, "points": total, "events": events, "duplicates": duplicates}
            if position is None:
                position, extra = 0, max(0, need*256-size)
                if extra and not (await _row(await db.execute("SELECT web1.reserve(%s)", (extra,))))[0]:
                    raise HTTPException(413)
                await db.execute("INSERT INTO web1.tracks(user_id,track_id) VALUES(%s,%s)", (uid, job))
                await db.execute("INSERT INTO web1.segments SELECT DISTINCT user_id,id,segment FROM web1.preview WHERE id=%s", (job,))
                await db.execute("UPDATE web1.imports SET save_next=0,save_points=0,save_reserved=%s WHERE id=%s", (extra, job))
            await db.execute("UPDATE web1.imports SET saving=true,phase='save',progress=%s,touched=now() WHERE id=%s",
                             (.95*min(1, position/max(1, last+1)), job))
        while position <= last:
            async with await self.connect() as db:
                state, position, *_ = await self._begin(db, uid, job)
                if state == "done" or position is None or position > last:
                    break
                await self._batch(db, uid, job, position)
                position += BATCH
                await db.execute("UPDATE web1.imports SET save_next=%s,progress=%s,touched=now() WHERE id=%s",
                                 (position, .95*min(1, position/max(1, last+1)), job))
        async with await self.connect() as db:
            return await self._finish(db, uid, job)

    async def _measure(self, uid, job):
        """Check quota and limits before anything is stored. Reads only, without the account lock."""
        async with await self.connect() as db:
            await db.execute("SELECT set_config('web1.user_id',%s,true)", (str(uid),))
            await db.execute("SET LOCAL statement_timeout='300s'")
            row = await _row(await db.execute("SELECT state,save_next,events FROM web1.imports WHERE id=%s", (job,)))
            if not row:
                raise HTTPException(404)
            last = (await _row(await db.execute("SELECT coalesce(max(seq),-1) FROM web1.preview WHERE id=%s", (job,))))[0]
            if row[0] != "preview" or row[1] is not None:
                return last, 0
            total, new = await _row(await db.execute(f"""SELECT count(*),count(*) FILTER (WHERE NOT EXISTS(
                SELECT FROM web1.points p WHERE {SAME})) FROM web1.preview v WHERE v.id=%s""", (job,)))
            refs = (await _row(await db.execute("SELECT count(*) FROM web1.point_refs WHERE user_id=%s", (uid,))))[0]
            if refs+total-new > MAX_POINT_REFERENCES:
                raise HTTPException(413, detail="point_reference_limit")
            fresh = (await _row(await db.execute(f"SELECT count(*) FROM ({EVENTS_NEW}) e", (job,))))[0]
        return last, new+fresh

    async def _batch(self, db, uid, job, start):
        # Account-wide deduplication: skip points that are already stored.
        stored = (await db.execute(f"""INSERT INTO web1.points (user_id,track_id,segment_no,seq,recorded_at,position,altitude_m,estimate,dem_source)
            SELECT v.user_id,v.id,v.segment,v.seq,v.recorded_at,v.position,v.altitude,v.estimate,v.dem_source
            FROM web1.preview v WHERE v.id=%s AND v.seq>=%s AND v.seq<%s
            AND NOT EXISTS(SELECT FROM web1.points p WHERE {SAME})""", (job, start, start+BATCH))).rowcount
        # Link duplicate positions to their actual stored owner; do not double-charge. If the owner
        # is later deleted, another import holding this reference can receive the point.
        await db.execute(f"""INSERT INTO web1.point_refs
            (user_id,import_id,source_segment,source_seq,point_track,point_segment,point_seq)
            SELECT v.user_id,v.id,v.segment,v.seq,p.track_id,p.segment_no,p.seq
            FROM web1.preview v CROSS JOIN LATERAL (
                SELECT track_id,segment_no,seq FROM web1.points p WHERE {SAME}
                ORDER BY (p.track_id=v.id) DESC,p.track_id,p.segment_no,p.seq LIMIT 1) p
            WHERE v.id=%s AND v.seq>=%s AND v.seq<%s AND p.track_id<>v.id
            ON CONFLICT DO NOTHING""", (job, start, start+BATCH))
        await db.execute("UPDATE web1.imports SET save_points=save_points+%s WHERE id=%s", (stored, job))

    async def _finish(self, db, uid, job):
        state, _, points, reserved, size, total, old_events, duplicates = await self._begin(db, uid, job)
        if state == "done":
            return {"track": job, "points": total, "events": old_events, "duplicates": duplicates}
        events = (await db.execute(f"""INSERT INTO web1.events(user_id,track_id,seq,kind,started,ended,position,finish,name,mode,metres)
            {EVENTS_NEW}""", (job,))).rowcount
        duplicates = total+old_events-points-events
        delta = (points+events)*256-size-reserved
        if delta > 0 and not (await _row(await db.execute("SELECT web1.reserve(%s)", (delta,))))[0]:
            raise HTTPException(413)
        await db.execute("UPDATE web1.imports SET total=%s,events=%s,duplicate_count=%s,phase=NULL,progress=1 WHERE id=%s",
                         (points, events, duplicates, job))
        await db.execute("DELETE FROM web1.preview WHERE id=%s", (job,))
        await db.execute("DELETE FROM web1.preview_events WHERE id=%s", (job,))
        await db.execute("SELECT web1.settle_import(%s)", (job,))
        return {"track": job, "points": points, "events": events, "duplicates": duplicates}


# Keep genuinely different events: a common start alone does not identify a journey.
# DISTINCT ON also removes duplicates within this import.
EVENTS_NEW = """SELECT v.user_id,v.id,v.seq,v.kind,v.started,v.ended,v.position,v.finish,v.name,v.mode,v.metres
 FROM (SELECT DISTINCT ON (kind,started,ended,ST_X(position),ST_Y(position),
   ST_X(finish),ST_Y(finish),name,mode,metres) * FROM web1.preview_events WHERE id=%s
   ORDER BY kind,started,ended,ST_X(position),ST_Y(position),ST_X(finish),ST_Y(finish),name,mode,metres,seq) v
 WHERE NOT EXISTS(SELECT FROM web1.events e
  WHERE e.user_id=v.user_id AND e.kind=v.kind AND e.started IS NOT DISTINCT FROM v.started
  AND e.ended IS NOT DISTINCT FROM v.ended
  AND ST_X(e.position)=ST_X(v.position) AND ST_Y(e.position)=ST_Y(v.position)
  AND ST_X(e.finish) IS NOT DISTINCT FROM ST_X(v.finish)
  AND ST_Y(e.finish) IS NOT DISTINCT FROM ST_Y(v.finish)
  AND e.name IS NOT DISTINCT FROM v.name AND e.mode IS NOT DISTINCT FROM v.mode
  AND e.metres IS NOT DISTINCT FROM v.metres)"""
