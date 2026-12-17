"""List only the primary public DEM rasters. Never send GPS data."""
import concurrent.futures
import json
import re
import sys
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET


def europe(y, x):
    return ((34 <= y < 72 and -11 <= x < 60)
            or (62 <= y < 68 and -25 <= x < -11)
            or (70 <= y < 82 and -10 <= x < 37)
            or (36 <= y < 41 and -32 <= x < -24)
            or (32 <= y < 34 and -18 <= x < -16))


def scan(spec):
    resolution, hemi, digit = spec
    spacing = {30:10,90:30}[resolution]
    bucket = f"https://copernicus-dem-{resolution}m.s3.amazonaws.com/"
    args = {"list-type":"2","prefix":f"Copernicus_DSM_COG_{spacing}_{hemi}{digit}"}
    result = []
    while True:
        for attempt in range(5):
            try:
                with urllib.request.urlopen(bucket+"?"+urllib.parse.urlencode(args),timeout=30) as resp:
                    root = ET.parse(resp)
                break
            except OSError:
                if attempt==4:
                    raise
                time.sleep(2**attempt)
        for obj in root.findall("{*}Contents"):
            key = obj.findtext("{*}Key")
            m = re.fullmatch(r"Copernicus_DSM_COG_\d+_([NS])(\d+)_00_([EW])(\d+)_00_DEM/[^/]+_DEM.tif",key)
            if not m:
                continue
            y = int(m[2]) * (-1 if m[1]=="S" else 1)
            x = int(m[4]) * (-1 if m[3]=="W" else 1)
            result.append([y,x,int(obj.findtext("{*}Size")),obj.findtext("{*}ETag").strip('"'),key])
        token = root.findtext("{*}NextContinuationToken")
        if not token:
            return result
        args["continuation-token"] = token


if __name__=="__main__":
    with concurrent.futures.ThreadPoolExecutor(5) as pool:
        for res in (30,90):
            data = [item for chunk in pool.map(scan,[(res,h,i) for h in "NS" for i in range(10)]) for item in chunk]
            with open(f"glo{res}.json","w") as out:
                json.dump(data,out)
            for label, rows in [("world",data),("Europe",[r for r in data if europe(*r[:2])])]:
                print(res,label,len(rows),sum(r[2] for r in rows),flush=True)
