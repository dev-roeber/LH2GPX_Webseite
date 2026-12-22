"""Official terrain (DGM1) and buildings (LoD2) for the districts in geo_region.geojson as small static files for the web map.

    ni_geo.py OUT --work DIR plan            list the sources (LGLN STAC), one work block per z12 tile
    ni_geo.py OUT --work DIR terrain         t/{z}/{x}/{y}.webp, Terrarium, z14-16
    ni_geo.py OUT --work DIR roofs           r/{x}/{y}.gz (z15), gzipped JSON in the format of lod2.js
    ni_geo.py OUT --work DIR index           index.json, written last: the map uses nothing before it exists

Every step can be stopped and started again, finished blocks are skipped. Raw files are deleted once no later block
needs them, so the work directory stays small. Encoding and geometry rules are the ones of the two pilots.
"""
import argparse
import gzip
import json
import math
import os
import re
import threading
import time
import urllib.error
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor, as_completed
from pathlib import Path

import numpy as np
import rasterio
import rasterio.features
from PIL import Image
from pyproj import Transformer
from rasterio.transform import from_origin
from rasterio.warp import Resampling, reproject, transform_bounds, transform_geom

import dgm_pilot as dgm
import lod2_pilot as lod2

BLOCK, ZOOMS, ROOF_ZOOM, MARGIN = 12, (14, 15, 16), 15, 200
REGION = Path(__file__).with_name("geo_region.geojson")
UTM, MERC = "EPSG:25832", "EPSG:3857"
TIF = re.compile(r"https://dgm1\.s3\.eu-de\.[\w./-]+\.tif")


def fetch(url, limit, tries=5):
    for n in range(tries):
        try:
            return dgm.fetch(url, limit)
        except urllib.error.HTTPError as e:
            if e.code in (403, 404) or n == tries - 1:
                raise
        except OSError:
            if n == tries - 1:
                raise
        time.sleep(2 ** n)


def write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f"{path.name}.{os.getpid()}.{threading.get_ident()}.tmp")
    tmp.write_bytes(data)
    tmp.replace(path)


def dump(value):
    return json.dumps(value, separators=(",", ":"), ensure_ascii=False).encode()


def tile_bounds(z, x, y):
    size = dgm.WORLD * 2 / (1 << z)
    return x * size - dgm.WORLD, dgm.WORLD - (y + 1) * size, (x + 1) * size - dgm.WORLD, dgm.WORLD - y * size


def tile_at(z, lng, lat):
    n = 1 << z
    return int((lng + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)


def cells(x, y):
    """Kilometre squares (UTM) touched by a block including its margin."""
    w, s, e, n = transform_bounds(MERC, UTM, *tile_bounds(BLOCK, x, y), densify_pts=21)
    return [(i, j) for i in range(int((w - MARGIN) // 1000), int((e + MARGIN) // 1000) + 1)
            for j in range(int((s - MARGIN) // 1000), int((n + MARGIN) // 1000) + 1)]


def squares(region):
    """Kilometre squares (UTM) touched by the districts."""
    shapes = [transform_geom("EPSG:4326", UTM, f["geometry"]) for f in json.loads(region.read_text())["features"]]
    box = [rasterio.features.bounds(s) for s in shapes]
    x0, y1 = min(b[0] for b in box) // 1000 - 1, max(b[3] for b in box) // 1000 + 2
    shape = int(y1 - min(b[1] for b in box) // 1000 + 1), int(max(b[2] for b in box) // 1000 - x0 + 2)
    mask = rasterio.features.geometry_mask(shapes, shape, from_origin(x0 * 1000, y1 * 1000, 1000, 1000), all_touched=True, invert=True)
    return {(int(x0 + c), int(y1 - 1 - r)) for r, c in zip(*np.nonzero(mask))}


def plan(work, region):
    newest, step, wanted = {}, .1, squares(region)
    edge = [v for i, j in ((min(k[0] for k in wanted), min(k[1] for k in wanted)), (max(k[0] for k in wanted) + 1, max(k[1] for k in wanted) + 1)) for v in (i * 1000, j * 1000)]
    area = transform_bounds(UTM, "EPSG:4326", *edge, densify_pts=21)

    def page(box):
        features = json.loads(fetch(f"{dgm.STAC}?bbox={','.join(f'{v:.5f}' for v in box)}&limit=1000", 64 * 1024**2))["features"]
        if len(features) >= 1000:
            raise ValueError("STAC page full, use smaller boxes")
        return features

    nx, ny = math.ceil((area[2] - area[0]) / step - 1e-9), math.ceil((area[3] - area[1]) / step - 1e-9)
    boxes = [(area[0] + i * step, area[1] + j * step, min(area[2], area[0] + (i + 1) * step), min(area[3], area[1] + (j + 1) * step))
             for i in range(nx) for j in range(ny)]
    with ThreadPoolExecutor(8) as pool:
        for features in pool.map(page, boxes):
            for f in features:
                m = re.fullmatch(r"dgm1_32_(\d{3})_(\d{4})_1_ni_(\d{4})", f["id"])
                url = f["assets"].get("dgm1-tif", {}).get("href", "")
                if m and (int(m[1]), int(m[2])) in wanted and TIF.fullmatch(url) and m[3] > newest.get(f"{m[1]}_{m[2]}", ("",))[0]:
                    newest[f"{m[1]}_{m[2]}"] = (m[3], url)
    (x0, y0), (x1, y1), blocks = tile_at(BLOCK, area[0], area[3]), tile_at(BLOCK, area[2], area[1]), {}
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            keys = [k for k in (f"{i}_{j}" for i, j in cells(x, y)) if k in newest]
            if keys:
                blocks[f"{x}-{y}"] = keys
    write(work / "plan.json", dump(dict(sources=newest, blocks=blocks)))
    print(len(wanted), "squares,", len(newest), "sources,", len(blocks), "blocks")


def terrain_block(name, files, out):
    """One z12 block: 1 m mosaic in memory, then all its tiles from the mean of the cells below each pixel."""
    bx, by = map(int, name.split("-"))
    # Extent of the whole block, also where the state ends: a missing square is NoData and gets the soft edge.
    around = cells(bx, by)
    x0, x1 = min(k[0] for k in around), max(k[0] for k in around) + 1
    y0, y1 = min(k[1] for k in around), max(k[1] for k in around) + 1
    mosaic = np.full(((y1 - y0) * 1000, (x1 - x0) * 1000), -9999, "float32")
    for file in files:
        i, j = map(int, Path(file).stem.split("_"))
        with rasterio.open(file) as d:
            if d.crs.to_epsg() != 25832 or d.nodata != -9999 or d.shape != (1000, 1000) or (d.transform.c, d.transform.f) != (i * 1000, (j + 1) * 1000):
                raise ValueError(f"Unexpected raster {file} {d.shape} {d.transform}")
            r, c = (y1 - 1 - j) * 1000, (i - x0) * 1000
            mosaic[r:r + 1000, c:c + 1000] = d.read(1)
    valid = mosaic != -9999
    if not valid.any():
        return []
    if not (-200 < mosaic[valid].min() and mosaic[valid].max() < 1200):
        raise ValueError("Implausible heights in " + name)
    core = valid.reshape(valid.shape[0] // 5, 5, valid.shape[1] // 5, 5).all((1, 3))
    weight, steps = np.ones(core.shape, "float32"), dgm.FEATHER_M // 5
    if not core.all():
        # Distance to the nearest missing cell. The rim of the mosaic is no edge, neighbouring blocks continue there.
        weight[:] = 0
        for _ in range(steps):
            p = np.pad(core, 1, mode="edge")
            core = core & p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:]
            weight += core / steps
    fine_src = dict(src_transform=from_origin(x0 * 1000, y1 * 1000, 1, 1), src_crs=UTM, src_nodata=-9999, dst_nodata=np.nan, resampling=Resampling.average)
    soft_src = dict(src_transform=from_origin(x0 * 1000, y1 * 1000, 5, 5), src_crs=UTM, resampling=Resampling.bilinear)
    names, bank, keep = [], {}, set()
    for z in ZOOMS:
        f, size = 1 << (z - BLOCK), dgm.WORLD * 2 / (1 << z)
        to = dict(dst_crs=MERC, dst_transform=from_origin(bx * f * size - dgm.WORLD, dgm.WORLD - by * f * size, size / 256, size / 256))
        fine, w = np.full((256 * f, 256 * f), np.nan, "float32"), np.zeros((256 * f, 256 * f), "float32")
        reproject(mosaic, fine, **fine_src, **to)
        reproject(weight, w, **soft_src, **to)
        w[~np.isfinite(fine)] = 0
        for j in range(f):
            for i in range(f):
                part = np.s_[j * 256:(j + 1) * 256, i * 256:(i + 1) * 256]
                x, y, pw, height = bx * f + i, by * f + j, w[part], fine[part].astype("float64")
                # A z14 tile is written with all its children or not at all, so the map never jumps between two models.
                if z == ZOOMS[0] and pw.max() > 0:
                    keep.add((x, y))
                if (x >> z - ZOOMS[0], y >> z - ZOOMS[0]) not in keep:
                    continue
                if pw.min() < .999:
                    height = np.nan_to_num(height) * pw + dgm.global_height(z, x, y, bank) * (1 - pw)
                path = out / "t" / str(z) / str(x) / f"{y}.webp"
                path.parent.mkdir(parents=True, exist_ok=True)
                tmp, rgb = path.with_suffix(".tmp"), dgm.encode(height)
                Image.fromarray(rgb).save(tmp, "webp", lossless=True, quality=80, method=4, exact=True)
                if not np.array_equal(np.asarray(Image.open(tmp).convert("RGB")), rgb):
                    raise ValueError("Lossy tile " + str(path))
                tmp.replace(path)
                names.append(f"{z}-{x}-{y}")
    return names


def finish(running, title):
    """Report progress. A failed block is named and fails the step at the end, the others still finish."""
    bad, start = 0, time.time()
    for n, job in enumerate(as_completed(running), 1):
        if job.exception():
            bad += 1
            print("FAILED", running[job], repr(job.exception())[:300], flush=True)
        if n % 50 == 0 or n == len(running):
            print(f"{title} {n}/{len(running)}, about {(time.time() - start) / n * (len(running) - n) / 60:.0f} min left", flush=True)
    if bad:
        raise SystemExit(f"{bad} failed, start again to retry")


def terrain(out, work, jobs):
    data = json.loads((work / "plan.json").read_text())
    raw, done = work / "raw", work / "terrain"
    raw.mkdir(exist_ok=True)
    done.mkdir(exist_ok=True)
    todo = [b for b in data["blocks"] if not (done / f"{b}.json").exists()]
    left, lock = {}, threading.Lock()
    for b in todo:
        for k in data["blocks"][b]:
            left[k] = left.get(k, 0) + 1

    def load(key):
        path = raw / f"{key}.tif"
        if not path.exists():
            write(path, fetch(data["sources"][key][1], 20 * 1024**2))
        return str(path)

    with ThreadPoolExecutor(16) as net, ProcessPoolExecutor(jobs) as cpu, ThreadPoolExecutor(jobs + 1) as lanes:
        def run(block):
            keys = data["blocks"][block]
            names = cpu.submit(terrain_block, block, list(net.map(load, keys)), out).result()
            write(done / f"{block}.json", dump(names))
            with lock:
                for k in keys:
                    left[k] -= 1
                    if not left[k]:
                        (raw / f"{k}.tif").unlink(missing_ok=True)

        finish({lanes.submit(run, b): b for b in todo}, "terrain")


def roof_origin(x, y):
    b = tile_bounds(ROOF_ZOOM, x, y)
    return [round((b[0] + b[2]) / 2), round((b[1] + b[3]) / 2)]


def roof_square(key, work):
    """One LoD2 square -> rows per z15 tile. A building belongs to the tile of its middle, points are relative to the tile."""
    path, tiles, skipped = work / "gml" / f"{key}.gml", {}, 0
    mercator, wgs = (Transformer.from_crs(UTM, t, always_xy=True) for t in (MERC, "EPSG:4326"))
    for item in lod2.parse(path, strict=False):
        try:
            ground = np.concatenate(item["faces"]["Ground"])
            x, y = tile_at(ROOF_ZOOM, *wgs.transform(ground[:, 0].mean(), ground[:, 1].mean()))
            row = lod2.row(item, roof_origin(x, y), mercator)
        except (TypeError, ValueError):
            skipped += 1
            continue
        tiles.setdefault(f"{x}-{y}", []).append(row)
    for tile, rows in tiles.items():
        write(work / "parts" / tile / f"{key}.json", dump(rows))
    write(work / "roofs" / f"{key}.json", dump(dict(tiles=list(tiles), buildings=sum(map(len, tiles.values())), skipped=skipped)))
    path.unlink()


def merge_roofs(tile, out, work):
    x, y = map(int, tile.split("-"))
    rows = {}
    for part in sorted((work / "parts" / tile).glob("*.json")):
        for r in json.loads(part.read_text()):
            rows.setdefault(r[0], r)
    kinds = sorted({r[3] for r in rows.values()} | {""})
    data = dict(origin=roof_origin(x, y), roofs=kinds, buildings=[[*r[:3], kinds.index(r[3]), *r[4:]] for _, r in sorted(rows.items())])
    write(out / "r" / str(x) / f"{y}.gz", gzip.compress(dump(data), 7, mtime=0))


def roofs(out, work, jobs):
    data = json.loads((work / "plan.json").read_text())
    todo = [k for k in data["sources"] if not (work / "roofs" / f"{k}.json").exists()]
    with ProcessPoolExecutor(jobs) as cpu, ThreadPoolExecutor(jobs + 6) as lanes:
        def run(key):
            try:
                write(work / "gml" / f"{key}.gml", fetch(f"{lod2.SOURCE}LoD2_32_{key}_1_ni.gml", 400 * 1024**2))
            except urllib.error.HTTPError as e:
                if e.code != 404:
                    raise
                return write(work / "roofs" / f"{key}.json", dump(dict(tiles=[], buildings=0, skipped=0)))
            cpu.submit(roof_square, key, work).result()

        finish({lanes.submit(run, k): k for k in todo}, "roofs")
        tiles = [p.name for p in (work / "parts").iterdir()] if (work / "parts").exists() else []
        finish({cpu.submit(merge_roofs, t, out, work): t for t in tiles}, "roof tiles")


def runs(pairs):
    """{y: [from, to, from, to, ...]} for a set of (x, y)."""
    rows = {}
    for x, y in sorted(pairs, key=lambda p: (p[1], p[0])):
        r = rows.setdefault(y, [])
        if r and r[-1] == x - 1:
            r[-1] = x
        else:
            r += [x, x]
    return rows


def index(out, work):
    data = json.loads((work / "plan.json").read_text())
    have = {tuple(map(int, n.split("-"))) for b in data["blocks"] for n in json.loads((work / "terrain" / f"{b}.json").read_text())}
    info = [json.loads((work / "roofs" / f"{k}.json").read_text()) for k in data["sources"]]
    roof = {tuple(map(int, t.split("-"))) for i in info for t in i["tiles"]}
    years = sorted(int(v[0]) for v in data["sources"].values())
    # The map only needs the z14 list: a tile counts if all its children exist, so a listed tile never misses a finer one.
    base = {(x, y) for z, x, y in have if z == 14}
    full = {(x, y) for x, y in base if all((14 + k, (x << k) + i, (y << k) + j) in have for k in (1, 2) for i in range(1 << k) for j in range(1 << k))}
    write(out / "index.json", dump(dict(id="ni", version=1, provider="LGLN", license="CC BY 4.0", vertical="DHHN2016", years=[years[0], years[-1]],
                                        maxzoom=max(ZOOMS), sourceRes=1, terrain=runs(full), roofZoom=ROOF_ZOOM, roofs=runs(roof))))
    print(json.dumps(dict(sources=len(data["sources"]), tiles=len(have), z14=len(base), complete=len(full), roofTiles=len(roof),
                          buildings=sum(i["buildings"] for i in info), skipped=sum(i["skipped"] for i in info))))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("out", type=Path)
    parser.add_argument("step", choices=["plan", "terrain", "roofs", "index"])
    parser.add_argument("--work", type=Path, required=True)
    parser.add_argument("--jobs", type=int, default=max(1, (os.cpu_count() or 2) - 2))
    parser.add_argument("--region", type=Path, default=REGION, help="GeoJSON with the districts")
    a = parser.parse_args()
    a.work.mkdir(parents=True, exist_ok=True)
    a.out.mkdir(parents=True, exist_ok=True)
    if a.step == "plan":
        plan(a.work, a.region)
    elif a.step == "index":
        index(a.out, a.work)
    else:
        (terrain if a.step == "terrain" else roofs)(a.out, a.work, a.jobs)
