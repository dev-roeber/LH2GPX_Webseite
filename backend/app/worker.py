import logging
import os
import signal
import time
from pathlib import Path
from tempfile import TemporaryFile

import psycopg
from psycopg.types.json import Jsonb

from defusedxml import DefusedXmlException
from ijson import JSONError
from xml.etree.ElementTree import ParseError

from .parser import Extras, Rejected, parse
from .elevation import sample
from .quality import Quality


def reason(error):
    """Stable, privacy-free reason code shown to the user."""
    if isinstance(error, Rejected):
        return error.code
    if isinstance(error, DefusedXmlException):
        return "format"
    if isinstance(error, (JSONError, ParseError, UnicodeDecodeError, EOFError)):
        return "corrupt"
    return "internal"


class Stopped(Exception):
    """The service is shutting down. The next worker continues after the last stored batch."""


stopping = []
BATCH = 100000
LIMIT = 10000000


def process(db, side=None, beat=None):
    """Import one queued upload. Points are stored in batches of BATCH with a checkpoint, so a crash,
    a restart or the time limit resumes after the last stored batch instead of starting over."""
    with db.transaction():
        claim = db.execute("SELECT * FROM web1.claim()").fetchone()
    if not claim:
        return False
    run(db, side, *claim, beat=beat)
    return True


def run(db, side, uid, job, attempt, beat=None):
    try:
        if attempt>6:
            raise Rejected("attempts")
        extras = Extras()
        quality = Quality()
        last = [0.0]
        def note(phase, part, points=None, force=False):
            # Progress for the user, committed outside the import transactions, at most once a second.
            if side is None or (not force and time.monotonic()-last[0] < 1):
                return
            last[0] = time.monotonic()
            side.execute("SELECT set_config('web1.user_id',%s,false)",(str(uid),))
            side.execute("""UPDATE web1.imports SET phase=%s,progress=%s,total=coalesce(%s,total),touched=now(),lease=now()+interval '10 minutes'
                WHERE id=%s AND attempts=%s AND state='running'""",(phase,min(1,max(0,part)),points,job,attempt))
        def flush(rows, upto):
            # One transaction per batch: store points, move the checkpoint, extend the lease.
            with db.transaction():
                db.execute("SELECT set_config('web1.user_id',%s,true)",(str(uid),))
                if rows:
                    db.execute("CREATE TEMP TABLE stage(seq int, stamp timestamptz, lon float8, lat float8,alt real,segment int,estimate real,source text) ON COMMIT DROP")
                    with db.cursor().copy("COPY stage FROM STDIN") as cp:
                        for row in rows:
                            cp.write_row(row)
                    # COPY cannot target tables with row-level security: stage first.
                    db.execute("""INSERT INTO web1.preview
                      SELECT %s,%s,seq,stamp,ST_Point(lon,lat,4326),segment,alt,estimate,source FROM stage ORDER BY seq
                      ON CONFLICT DO NOTHING""",(uid,job))
                if not db.execute("""UPDATE web1.imports SET checkpoint=%s,lease=now()+interval '10 minutes'
                    WHERE id=%s AND attempts=%s AND state='running'""",(upto,job,attempt)).rowcount:
                    raise Rejected("internal")
            if beat:
                beat()
        with TemporaryFile() as tmp:
            with db.transaction():
                db.execute("SELECT set_config('web1.user_id',%s,true)",(str(uid),))
                total, done = db.execute("SELECT greatest(size,1),checkpoint FROM web1.imports WHERE id=%s",(job,)).fetchone()
                with db.cursor(name="download") as cur:
                    cur.itersize = 1
                    cur.execute("SELECT content FROM web1.chunks WHERE id=%s ORDER BY start_byte",(job,))
                    size = 0
                    for row in cur:
                        tmp.write(row[0])
                        size += len(row[0])
                        note("read", .1*size/total)
            tmp.seek(0)
            rows, seq = [], 0
            budget = BATCH
            for seq, (stamp, lon, lat, alt, segment) in enumerate(parse(tmp,2**30,extras=extras)):
                if seq>=LIMIT:
                    raise Rejected("too_many")
                if seq%2000==0:
                    if stopping:
                        raise Stopped
                    # Cooperate with interactive requests under host load; never skip points.
                    busy = os.getloadavg()[0] > max(1, os.cpu_count() or 1)
                    budget = BATCH//4 if busy else BATCH
                    if busy:
                        time.sleep(.025)
                    note("parse", .1+.8*tmp.tell()/total, seq)
                quality.add(stamp, lon, lat, alt, segment)
                if seq<done:
                    continue  # stored by an earlier attempt
                rows.append((seq,stamp,lon,lat,alt,segment,*sample(lat,lon,alt)))
                if len(rows)>=budget:
                    flush(rows, seq+1)
                    rows = []
            flush(rows, max(done, seq+1))
            note("store", .9, force=True)
            with db.transaction():
                db.execute("SELECT set_config('web1.user_id',%s,true)",(str(uid),))
                db.execute("DELETE FROM web1.preview_events WHERE id=%s",(job,))
                db.execute("""CREATE TEMP TABLE stage_events(seq int,kind text,started timestamptz,ended timestamptz,
                    lat float8,lon float8,lat2 float8,lon2 float8,name text,mode text,metres real) ON COMMIT DROP""")
                with db.cursor().copy("COPY stage_events FROM STDIN") as cp:
                    for number, event in enumerate(extras.events):
                        cp.write_row((number,*event))
                db.execute("""INSERT INTO web1.preview_events(user_id,id,seq,kind,started,ended,position,finish,name,mode,metres)
                    SELECT %s,%s,seq,kind,started,ended,ST_Point(lon,lat,4326),
                    CASE WHEN lat2 IS NOT NULL THEN ST_Point(lon2,lat2,4326) END,name,mode,metres FROM stage_events""",(uid,job))
                points = db.execute("SELECT count(*) FROM web1.preview WHERE id=%s",(job,)).fetchone()[0]
                if not points and not extras.events:
                    raise Rejected("empty")
                source = "mixed" if len(extras.sources)>1 else next(iter(extras.sources), None)
                if not db.execute("""UPDATE web1.imports SET touched=now(),state='preview',phase=NULL,progress=1,total=%s,events=%s,
                   skipped=%s,source=%s,quality=%s,error=NULL WHERE id=%s AND attempts=%s AND state='running'""",
                   (points,len(extras.events),extras.skipped,source,Jsonb(quality.counts),job,attempt)).rowcount:
                    raise Rejected("internal")
                db.execute("DELETE FROM web1.chunks WHERE id=%s",(job,))
    except Stopped:
        # Between transactions here. Without this the import would wait for the lease (10 minutes)
        # and a few releases in a row would use up its attempts.
        with db.transaction():
            db.execute("SELECT set_config('web1.user_id',%s,true)",(str(uid),))
            db.execute("""UPDATE web1.imports SET lease=now(),attempts=attempts-1
                       WHERE id=%s AND attempts=%s AND state='running'""",(job,attempt))
    except Exception as error:
        logging.getLogger("lh2gpx.import").warning("import failed: %s", type(error).__name__)
        with db.transaction():
            db.execute("SELECT set_config('web1.user_id',%s,true)",(str(uid),))
            db.execute("""UPDATE web1.imports SET state='failed',error=%s
                       WHERE id=%s AND attempts=%s AND state='running'""",(reason(error),job,attempt))


if __name__ == "__main__":
    # Python runs as PID 1, where an unhandled SIGTERM is ignored: every release waited 10 s for SIGKILL.
    signal.signal(signal.SIGTERM, lambda *_: stopping.append(True))
    with psycopg.connect(host=os.environ["WEB1_HOST"], dbname="web1",user="web1_api",
                         password=Path(os.environ["WEB1_PASSWORD"]).read_text().strip(),
                         autocommit=True) as db, psycopg.connect(host=os.environ["WEB1_HOST"], dbname="web1",
                         user="web1_api",password=Path(os.environ["WEB1_PASSWORD"]).read_text().strip(),
                         autocommit=True) as side:
        next_cleanup = 0
        while not stopping:
            if time.monotonic() >= next_cleanup:
                db.execute("SELECT web1.expire_uploads()")
                next_cleanup = time.monotonic()+60
            signal.alarm(540)
            active = process(db, side, beat=lambda: signal.alarm(540))
            signal.alarm(0)
            if not active:
                time.sleep(3)
