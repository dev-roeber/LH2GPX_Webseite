"""One disposable, offline parser process. Never emit raw input on failure."""
import io
import json
import resource
import sys

from .guests import LIMITS
from .parser import parse

if __name__ == "__main__":
    resource.setrlimit(resource.RLIMIT_AS, (256*1024**2,)*2)
    resource.setrlimit(resource.RLIMIT_CPU, (LIMITS["seconds"],)*2)
    data = sys.stdin.buffer.read(LIMITS["upload_bytes"]+1)
    if len(data)>LIMITS["upload_bytes"]:
        sys.exit(1)
    points = set()
    for i, p in enumerate(parse(io.BytesIO(data), LIMITS["expanded_bytes"])):
        if i>=LIMITS["points"]:
            sys.exit(1)
        points.add(p)
    if not points:
        sys.exit(1)
    print(json.dumps({"points":len(points)}))
