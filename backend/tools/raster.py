"""Install European tiles on the Storage Box, never derive requests from GPS."""
import concurrent.futures
import hashlib
import json
import os
from pathlib import Path
import shutil
import threading
import time
import urllib.request

from inventory import europe

mount = Path("/mnt/storagebox")
root = mount/"LH2GPX-Web"/"elevation-v1"
lock = threading.Lock()


def check():
    if not any(" /mnt/storagebox " in line and " - cifs " in line for line in Path("/proc/self/mountinfo").read_text().splitlines()):
        raise RuntimeError("Storage Box not mounted")
    if shutil.disk_usage(mount).free<100*2**30:
        raise RuntimeError("Storage reserve")


def fetch(row):
    y,x,size,md5,key,res = row
    check()
    dest = root/f"{y}_{x}.tif"
    if dest.exists():
        if dest.stat().st_size!=size:
            raise RuntimeError("Existing tile conflict")
        return
    url = f"https://copernicus-dem-{res}m.s3.amazonaws.com/{key}"
    part = dest.with_suffix(".part")
    for attempt in range(5):
        try:
            digest = hashlib.md5(usedforsecurity=False)
            sha = hashlib.sha256()
            with urllib.request.urlopen(url,timeout=60) as response, part.open("wb") as target:
                if int(response.headers["Content-Length"])!=size:
                    raise IOError("Length mismatch")
                while data:=response.read(1024**2):
                    digest.update(data)
                    sha.update(data)
                    target.write(data)
            if part.stat().st_size!=size or digest.hexdigest()!=md5:
                raise IOError("Checksum mismatch")
            os.replace(part,dest)
            with lock, open("installed.jsonl","a") as out:
                print(json.dumps([dest.name,res,size,sha.hexdigest()]),file=out)
            return
        except OSError:
            if attempt==4:
                raise
            time.sleep(2**attempt)


if __name__=="__main__":
    check()
    root.mkdir(exist_ok=True,parents=True)
    tiles = {}
    for res in (30,90):
        for row in json.load(open(f"glo{res}.json")):
            if europe(*row[:2]):
                tiles.setdefault(tuple(row[:2]),row+[res])
    assert len(tiles)==2300 and sum(row[2] for row in tiles.values())==58079238149
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        for index,_ in enumerate(pool.map(fetch,sorted(tiles.values(),key=lambda r:abs(r[0]-52)+abs(r[1]-10))),1):
            if index%50==0:
                print(index,flush=True)
    print("Complete",flush=True)
