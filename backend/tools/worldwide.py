"""Resume a fixed global Copernicus inventory on the Storage Box."""
import concurrent.futures
import fcntl
import json
import time

from raster import check, fetch, root


def inventory():
    tiles = {}
    for resolution in (30, 90):
        with open(f"glo{resolution}.json") as source:
            for row in json.load(source):
                tiles.setdefault(tuple(row[:2]), row+[resolution])
    if len(tiles) != 26475 or sum(row[2] for row in tiles.values()) != 589253929212:
        raise RuntimeError("Inventory changed, verify size and coverage")
    return tiles


def verify(tiles):
    check()
    with open("installed.jsonl") as log:
        recorded = {name:(res,size) for name,res,size,sha in map(json.loads,log) if len(sha)==64}
    actual = {file.name:file.stat().st_size for file in root.glob("*.tif")}
    pending = []
    for row in tiles.values():
        y,x,size,_,_,res = row
        name = f"{y}_{x}.tif"
        if name not in actual:
            pending.append(row)
        elif actual[name]!=size or recorded.get(name)!=(res,size):
            raise RuntimeError(f"Existing file needs verification: {name}")
    print("verified",len(tiles)-len(pending),"pending",len(pending),
          "remaining_bytes",sum(r[2] for r in pending),flush=True)
    return pending


def main():
    with open("global.lock","a") as mutex:
        fcntl.flock(mutex,fcntl.LOCK_EX|fcntl.LOCK_NB)
        tiles = inventory()
        priorities = {(40,-74),(-34,151),(-34,18),(35,139),(-23,-44),(-79,166),(27,86)}
        for attempt in range(4):
            todo = verify(tiles)
            if not todo:
                print("Complete",flush=True)
                return
            if attempt==3:
                raise RuntimeError("Incomplete, see download log")
            if attempt:
                time.sleep(60)
            todo.sort(key=lambda r: tuple(r[:2]) not in priorities)
            with concurrent.futures.ThreadPoolExecutor(8) as pool:
                tasks = [pool.submit(fetch,row) for row in todo]
                for i,job in enumerate(concurrent.futures.as_completed(tasks),1):
                    try:
                        job.result()
                    except RuntimeError:
                        for task in tasks:
                            task.cancel()
                        raise
                    except Exception as exc:
                        print("Retry needed",type(exc).__name__,flush=True)
                    if i%500==0:
                        print(time.strftime("%FT%T"),i,len(todo),flush=True)


if __name__=="__main__":
    main()
