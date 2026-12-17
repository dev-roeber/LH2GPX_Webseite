"""Small bounded synthetic readiness probe for localhost only."""
import concurrent.futures
import statistics
import time
import urllib.request


def probe(_):
    start = time.monotonic()
    with urllib.request.urlopen("http://127.0.0.1:18761/api/v1/ready",timeout=5) as r:
        assert r.status==200
        r.read()
    return (time.monotonic()-start)*1000


with concurrent.futures.ThreadPoolExecutor(4) as pool:
    times = sorted(pool.map(probe,range(100)))
print("count=100 concurrency=4 median_ms=%.2f p95_ms=%.2f max_ms=%.2f" %
      (statistics.median(times),times[94],max(times)))
