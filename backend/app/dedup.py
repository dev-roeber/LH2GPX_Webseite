"""Shared exact GPS identity and transaction lock for every account writer.

Do not round positions: two different measurements are not proof of a duplicate.
All callers hold the same transaction-scoped PostgreSQL advisory lock from before
the lookup through insert and quota accounting. The lock is also shared by track
deletion. Never use a process-local lock or a range scan of a whole time window.
"""
from datetime import datetime, timedelta, timezone

EARLIEST = datetime(1971, 1, 2, tzinfo=timezone.utc)


def plausible(when):
    """Receivers without a fix report 1970 or years like 0001. Nothing can be recorded in the future either."""
    return EARLIEST <= when <= datetime.now(timezone.utc)+timedelta(days=1)


async def lock_account(db, uid):
    await db.execute("SELECT pg_advisory_xact_lock(hashtext(%s))", (str(uid),))


def distinct_fixes(indexed):
    """Keep the first occurrence of an exact (timestamp, latitude, longitude)."""
    seen = set()
    result = []
    for index, fix in indexed:
        key = (fix.time, fix.lat, fix.lon)
        if key not in seen:
            seen.add(key)
            result.append((index, fix))
    return result


async def unseen_fixes(db, uid, indexed):
    """Find only submitted keys, not all stored points between two timestamps.
    Fixes with an impossible time are dropped, so that one of them never blocks a whole batch."""
    candidates = distinct_fixes((i, fix) for i, fix in indexed if plausible(fix.time))
    if not candidates:
        return []
    present = {n for (n,) in await (await db.execute("""
        SELECT q.n
        FROM unnest(%s::timestamptz[], %s::double precision[], %s::double precision[])
          WITH ORDINALITY AS q(stamp, lat, lon, n)
        WHERE EXISTS (
          SELECT FROM web1.points p
          WHERE p.user_id=%s AND p.recorded_at=q.stamp
            AND ST_Y(p.position)=q.lat AND ST_X(p.position)=q.lon
        )
        """, ([p.time for _, p in candidates],
              [p.lat for _, p in candidates], [p.lon for _, p in candidates], uid))).fetchall()}
    return [item for n, item in enumerate(candidates, 1) if n not in present]


async def insert_fixes(db, uid, track, indexed, heights):
    """One statement per batch so statement triggers receive one transition table."""
    rows = [(i, p.time, p.lon, p.lat, p.altitude, h, src, p.accuracy_m)
            for (i, p), (h, src) in zip(indexed, heights, strict=True)]
    if not rows:
        return 0
    columns = [list(values) for values in zip(*rows, strict=True)]
    cur = await db.execute("""INSERT INTO web1.points
        (user_id, track_id, segment_no, seq, recorded_at, position, altitude_m, estimate, dem_source, accuracy_m)
        SELECT %s,%s,0,n,stamp,ST_Point(lon,lat,4326),alt,h,src,accuracy FROM
        unnest(%s::integer[],%s::timestamptz[],%s::float8[],%s::float8[],
               %s::real[],%s::real[],%s::text[],%s::real[]) AS batch(n,stamp,lon,lat,alt,h,src,accuracy)
        ON CONFLICT DO NOTHING""", (uid, track, *columns))
    return cur.rowcount
