import os
import signal
import time
from pathlib import Path
from tempfile import TemporaryFile

import psycopg

from .parser import parse
from .elevation import sample


def process(db):
    with db.transaction():
        claim = db.execute("SELECT * FROM web1.claim()").fetchone()
    if not claim:
        return False
    uid, job, attempt = claim
    try:
        if attempt>3:
            raise ValueError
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
                for seq, (stamp, lon, lat, alt, segment) in enumerate(parse(tmp,2**30)):
                    if seq>=4000000:
                        raise ValueError
                    cp.write_row((seq,stamp,lon,lat,alt,segment,*sample(lat,lon,alt)))
            result = db.execute("""INSERT INTO web1.preview
              SELECT %s,%s,seq,stamp,ST_Point(lon,lat,4326),segment,alt,estimate,source FROM stage ORDER BY seq
              ON CONFLICT DO NOTHING""",(uid,job))
            if not result.rowcount:
                raise ValueError
            if not db.execute("""UPDATE web1.imports SET touched=now(),state='preview',total=%s
               WHERE id=%s AND attempts=%s AND state='running'""",(result.rowcount,job,attempt)).rowcount:
                raise ValueError
            db.execute("DELETE FROM web1.chunks WHERE id=%s",(job,))
    except Exception:
        with db.transaction():
            db.execute("SELECT set_config('web1.user_id',%s,true)",(str(uid),))
            db.execute("""UPDATE web1.imports SET state='failed'
                       WHERE id=%s AND attempts=%s AND state='running'""",(job,attempt))
    return True


if __name__ == "__main__":
    with psycopg.connect(host=os.environ["WEB1_HOST"], dbname="web1",user="web1_api",
                         password=Path(os.environ["WEB1_PASSWORD"]).read_text().strip(),
                         autocommit=True) as db:
        next_cleanup = 0
        while True:
            if time.monotonic() >= next_cleanup:
                db.execute("SELECT web1.expire_uploads()")
                next_cleanup = time.monotonic()+60
            signal.alarm(540)
            active = process(db)
            signal.alarm(0)
            if not active:
                time.sleep(3)
