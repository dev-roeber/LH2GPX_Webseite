import logging
import os
import signal
import time
from pathlib import Path
from tempfile import TemporaryFile

import psycopg

from defusedxml import DefusedXmlException
from ijson import JSONError
from xml.etree.ElementTree import ParseError

from .parser import Extras, Rejected, parse
from .elevation import sample


def reason(error):
    """Stable, privacy-free reason code shown to the user."""
    if isinstance(error, Rejected):
        return error.code
    if isinstance(error, DefusedXmlException):
        return "format"
    if isinstance(error, (JSONError, ParseError, UnicodeDecodeError, EOFError)):
        return "corrupt"
    return "internal"


def process(db, side=None):
    with db.transaction():
        claim = db.execute("SELECT * FROM web1.claim()").fetchone()
    if not claim:
        return False
    uid, job, attempt = claim
    try:
        if attempt>3:
            raise Rejected("attempts")
        extras = Extras()
        with TemporaryFile() as tmp, db.transaction():
            db.execute("SELECT set_config('web1.user_id',%s,true)",(str(uid),))
            with db.cursor(name="download") as cur:
                cur.itersize = 1
                cur.execute("SELECT content FROM web1.chunks WHERE id=%s ORDER BY start_byte",(job,))
                for row in cur:
                    tmp.write(row[0])
            tmp.seek(0)
            db.execute("CREATE TEMP TABLE stage(seq int, stamp timestamptz, lon float8, lat float8,alt real,segment int,estimate real,source text) ON COMMIT DROP")
            with db.cursor().copy("COPY stage FROM STDIN") as cp:
                for seq, (stamp, lon, lat, alt, segment) in enumerate(parse(tmp,2**30,extras=extras)):
                    if seq>=4000000:
                        raise Rejected("too_many")
                    if side is not None and seq and seq%100000==0:
                        # Progress for the user, committed outside the long import transaction.
                        side.execute("SELECT set_config('web1.user_id',%s,false)",(str(uid),))
                        side.execute("UPDATE web1.imports SET total=%s,touched=now() WHERE id=%s AND state='running'",(seq,job))
                    cp.write_row((seq,stamp,lon,lat,alt,segment,*sample(lat,lon,alt)))
            result = db.execute("""INSERT INTO web1.preview
              SELECT %s,%s,seq,stamp,ST_Point(lon,lat,4326),segment,alt,estimate,source FROM stage ORDER BY seq
              ON CONFLICT DO NOTHING""",(uid,job))
            # COPY cannot target tables with row-level security: stage first.
            db.execute("""CREATE TEMP TABLE stage_events(seq int,kind text,started timestamptz,ended timestamptz,
                lat float8,lon float8,lat2 float8,lon2 float8,name text,mode text,metres real) ON COMMIT DROP""")
            with db.cursor().copy("COPY stage_events FROM STDIN") as cp:
                for seq, event in enumerate(extras.events):
                    cp.write_row((seq,*event))
            db.execute("""INSERT INTO web1.preview_events(user_id,id,seq,kind,started,ended,position,finish,name,mode,metres)
                SELECT %s,%s,seq,kind,started,ended,ST_Point(lon,lat,4326),
                CASE WHEN lat2 IS NOT NULL THEN ST_Point(lon2,lat2,4326) END,name,mode,metres FROM stage_events""",(uid,job))
            if not result.rowcount and not extras.events:
                raise Rejected("empty")
            source = "mixed" if len(extras.sources)>1 else next(iter(extras.sources), None)
            if not db.execute("""UPDATE web1.imports SET touched=now(),state='preview',total=%s,events=%s,
               skipped=%s,source=%s,error=NULL WHERE id=%s AND attempts=%s AND state='running'""",
               (result.rowcount,len(extras.events),extras.skipped,source,job,attempt)).rowcount:
                raise Rejected("internal")
            db.execute("DELETE FROM web1.chunks WHERE id=%s",(job,))
    except Exception as error:
        logging.getLogger("lh2gpx.import").warning("import failed: %s", type(error).__name__)
        with db.transaction():
            db.execute("SELECT set_config('web1.user_id',%s,true)",(str(uid),))
            db.execute("""UPDATE web1.imports SET state='failed',error=%s
                       WHERE id=%s AND attempts=%s AND state='running'""",(reason(error),job,attempt))
    return True


if __name__ == "__main__":
    with psycopg.connect(host=os.environ["WEB1_HOST"], dbname="web1",user="web1_api",
                         password=Path(os.environ["WEB1_PASSWORD"]).read_text().strip(),
                         autocommit=True) as db, psycopg.connect(host=os.environ["WEB1_HOST"], dbname="web1",
                         user="web1_api",password=Path(os.environ["WEB1_PASSWORD"]).read_text().strip(),
                         autocommit=True) as side:
        next_cleanup = 0
        while True:
            if time.monotonic() >= next_cleanup:
                db.execute("SELECT web1.expire_uploads()")
                next_cleanup = time.monotonic()+60
            signal.alarm(540)
            active = process(db, side)
            signal.alarm(0)
            if not active:
                time.sleep(3)
