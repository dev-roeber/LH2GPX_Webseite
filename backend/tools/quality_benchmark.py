"""Synthetic streaming diagnostics benchmark (no database or personal data)."""
import argparse
import resource
import time
from datetime import datetime, timedelta, timezone
from app.quality import Quality

parser = argparse.ArgumentParser()
parser.add_argument("sizes", nargs="+", type=int)
args = parser.parse_args()
for n in args.sizes:
    q = Quality()
    start = datetime(2026,1,1,tzinfo=timezone.utc)
    clock = time.perf_counter()
    for i in range(n):
        q.add(start+timedelta(seconds=i), 8+(i%1000)*.00001, 53, 12, i//1000, 5)
    elapsed = time.perf_counter()-clock
    assert q.counts["points"] == n
    print(f"{n}: {elapsed:.2f}s, {n/elapsed:.0f} points/s, max RSS {resource.getrusage(resource.RUSAGE_SELF).ru_maxrss} KiB",flush=True)
