"""Terrain pilot: official 1 m DGM tiles (LGLN STAC) -> Terrarium WebP pyramid for MapLibre and Scene3D.

Every output tile is complete: where the DGM has no value, or within FEATHER_M of its edge, the global
Terrarium height is blended in, so the border has no step and NoData never becomes 0 m.
Downloads are cached and verified by SHA-256, so an interrupted run continues. Limits: MAX_SOURCES, MAX_TILES.
"""
import argparse
import hashlib
import io
import json
import math
import re
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import rasterio
from PIL import Image
from rasterio.merge import merge
from rasterio.transform import from_bounds
from rasterio.warp import Resampling, reproject, transform_bounds

STAC = "https://dgm.stac.lgln.niedersachsen.de/search"
GLOBAL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium"
WORLD = 20037508.342789244
MAX_SOURCES, MAX_TILES, FEATHER_M, STEP = 36, 220, 150, 0.125


def fetch(url, limit):
    with urllib.request.urlopen(url, timeout=60) as response:
        data = response.read(limit + 1)
    if len(data) > limit:
        raise ValueError("Source exceeds size limit: " + url)
    return data


def sources(bbox, year, cache):
    data = json.loads(fetch(f"{STAC}?bbox={','.join(map(str, bbox))}&limit=200", 8 * 1024**2))
    urls = sorted(f["assets"]["dgm1-tif"]["href"] for f in data["features"] if f["id"].endswith(f"_ni_{year}"))
    if not 0 < len(urls) <= MAX_SOURCES or not all(re.fullmatch(r"https://dgm1\.s3\.eu-de\.[\w./-]+\.tif", u) for u in urls):
        raise ValueError(f"Expected 1 to {MAX_SOURCES} known sources, got {len(urls)}")

    def one(url):
        path, mark = cache / url.rsplit("/", 1)[1], cache / (url.rsplit("/", 1)[1] + ".sha256")
        if not (path.exists() and mark.exists() and hashlib.sha256(path.read_bytes()).hexdigest() == mark.read_text()):
            data = fetch(url, 20 * 1024**2)
            path.write_bytes(data)
            mark.write_text(hashlib.sha256(data).hexdigest())
        return dict(file=path.name, sha256=mark.read_text(), path=path)

    with ThreadPoolExecutor(4) as pool:
        return list(pool.map(one, urls))


def encode(height):
    """Terrarium with heights rounded to STEP (finer than the source accuracy); keeps lossless files small."""
    value = np.rint(np.rint(height / STEP) * STEP * 256 + 32768 * 256).astype("uint32")
    return np.stack([value >> 16 & 255, value >> 8 & 255, value & 255], axis=-1).astype("uint8")


def decode(rgb):
    rgb = rgb.astype("float64")
    return rgb[..., 0] * 256 + rgb[..., 1] + rgb[..., 2] / 256 - 32768


def grid(z, x, y, pad=0):
    size = WORLD * 2 / (1 << z)
    left, top, px = x * size - WORLD, WORLD - y * size, size / 256
    return from_bounds(left - pad * px, top - size - pad * px, left + size + pad * px, top + pad * px, 256 + 2 * pad, 256 + 2 * pad)


def global_height(z, x, y, bank):
    """Bilinear global heights on the target grid; source tiles never finer than z14."""
    zoom = min(z, 14)
    f = 1 << (z - zoom)
    n = 1 << zoom
    out = np.empty((256, 256))
    px = (x + (np.arange(256) + .5) / 256) / f * 256 - .5
    py = (y + (np.arange(256) + .5) / 256) / f * 256 - .5

    def pick(ix, iy):
        res = np.empty((256, 256))
        for tx in np.unique(ix // 256):
            for ty in np.unique(iy // 256):
                key = (zoom, int(tx) % n, int(ty))
                if key not in bank:
                    raw = fetch(f"{GLOBAL}/{key[0]}/{key[1]}/{key[2]}.png", 1024**2)
                    bank[key] = decode(np.asarray(Image.open(io.BytesIO(raw)).convert("RGB")))
                cols, rows = np.where(ix // 256 == tx)[0], np.where(iy // 256 == ty)[0]
                res[np.ix_(rows, cols)] = bank[key][np.ix_(iy[rows] % 256, ix[cols] % 256)]
        return res

    ix, iy = np.floor(px).astype(int), np.floor(py).astype(int)
    u, v = (px - ix)[None, :], (py - iy)[:, None]
    out = pick(ix, iy)*(1-u)*(1-v) + pick(ix+1, iy)*u*(1-v) + pick(ix, iy+1)*(1-u)*v + pick(ix+1, iy+1)*u*v
    return out


def install(meta, out, dist):
    """Copy tiles into dist/ and write the tile index into region.js. Rows must be gap-free."""
    rows = {}
    for name in meta["tiles"]:
        z, x, y = map(int, name.split("-"))
        rows.setdefault(z, {}).setdefault(y, []).append(x)
    for z in rows:
        for y, xs in rows[z].items():
            if len(xs) != max(xs) - min(xs) + 1:
                raise ValueError("Gap in tile row")
            rows[z][y] = [min(xs), max(xs)]
    for old in dist.glob("dgm-*.webp"):
        old.unlink()
    for file in out.glob("dgm-*.webp"):
        (dist / file.name).write_bytes(file.read_bytes())
    entry = dict(id=meta["id"], year=int(meta["version"]), vertical=meta["vertical"], sourceRes=1,
                 maxzoom=meta["maxzoom"], bounds=meta["inner"], rows=rows)
    region = dist / "region.js"
    region.write_text(re.sub(r"/\*PILOT\*/.*?/\*END\*/", lambda _: "/*PILOT*/" + json.dumps(entry, separators=(",", ":")) + "/*END*/", region.read_text()))


def build(files, out, zooms, version):
    handles = [rasterio.open(f["path"]) for f in files]
    if {h.crs.to_epsg() for h in handles} - {25832} or any(h.nodata != -9999 for h in handles):
        raise ValueError("Expected EPSG:25832 with NoData -9999")
    mosaic, affine = merge(handles, nodata=-9999)
    mosaic = mosaic[0]
    valid = mosaic != -9999
    if not valid.any() or not (-60 < mosaic[valid].min() and mosaic[valid].max() < 1200):
        raise ValueError("Implausible heights")
    # Distance to the nearest missing pixel, capped at FEATHER_M (1 m pixels), by repeated erosion in 5 m cells.
    coarse = valid[: valid.shape[0] // 5 * 5, : valid.shape[1] // 5 * 5].reshape(valid.shape[0] // 5, 5, valid.shape[1] // 5, 5).all((1, 3))
    weight, core = np.zeros(coarse.shape, "float32"), coarse.copy()
    steps = FEATHER_M // 5
    for _ in range(steps):
        p = np.pad(core, 1)
        core = core & p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:]
        weight += core / steps
    crs = handles[0].crs
    bounds = rasterio.transform.array_bounds(*mosaic.shape, affine)
    west, south, east, north = transform_bounds(crs, "EPSG:3857", *bounds)
    names, bank, stats = [], {}, []
    for z in zooms:
        size = WORLD * 2 / (1 << z)
        xs = range(math.floor((west + WORLD) / size), math.ceil((east + WORLD) / size))
        ys = range(math.floor((WORLD - north) / size), math.ceil((WORLD - south) / size))
        if len(xs) * len(ys) > MAX_TILES:
            raise ValueError("Too many tiles")
        for x in xs:
            for y in ys:
                to = dict(dst_crs="EPSG:3857", dst_transform=grid(z, x, y))
                fine = np.full((256, 256), np.nan, "float32")
                # average: a coarse pixel is the mean of the 1 m cells below it, not one random cell
                reproject(mosaic, fine, src_transform=affine, src_crs=crs, src_nodata=-9999, dst_nodata=np.nan, resampling=Resampling.average, **to)
                w = np.zeros((256, 256), "float32")
                reproject(weight, w, src_transform=affine * affine.scale(5), src_crs=crs, resampling=Resampling.bilinear, **to)
                w[~np.isfinite(fine)] = 0
                if w.max() == 0:
                    continue
                base = global_height(z, x, y, bank)
                full = w > .999
                if full.any():
                    stats.append((fine - base)[full])
                height = np.where(w > 0, np.nan_to_num(fine) * w + base * (1 - w), base)
                name = f"dgm-{z}-{x}-{y}.webp"
                Image.fromarray(encode(height)).save(out / name, lossless=True, quality=100, method=6, exact=True)
                if not np.array_equal(np.asarray(Image.open(out / name).convert("RGB")), encode(height)):
                    raise ValueError("Lossy tile " + name)
                names.append(f"{z}-{x}-{y}")
    diff = np.concatenate(stats)
    lon0, lat0, lon1, lat1 = transform_bounds(crs, "EPSG:4326", *bounds)
    # Rectangle in which every point is pure DGM (outside the feather zone)
    r, c = np.where(weight >= .999)
    corners = rasterio.warp.transform(crs, "EPSG:4326", *zip(*[(affine * affine.scale(5)) * p for p in
                                      ((c.min(), r.min()), (c.max(), r.min()), (c.min(), r.max()), (c.max(), r.max()))]))
    inner = [sorted(corners[0])[1], sorted(corners[1])[1], sorted(corners[0])[2], sorted(corners[1])[2]]
    return dict(inner=[round(v, 5) for v in inner], id="ni-dgm1-harz", version=version, crs="EPSG:25832", vertical="DHHN2016", noData=-9999,
                sourceResolutionM=1, minzoom=min(zooms), maxzoom=max(zooms), stepM=STEP, featherM=FEATHER_M,
                bounds=[round(v, 5) for v in (lon0, lat0, lon1, lat1)], license="CC BY 4.0", provider="LGLN",
                globalMinusDgmM=dict(median=round(float(-np.median(diff)), 2), p95abs=round(float(np.percentile(abs(diff), 95)), 2)),
                sources=[{k: f[k] for k in ("file", "sha256")} for f in files], tiles=names)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("out", type=Path)
    parser.add_argument("--install", type=Path, help="dist directory to update")
    parser.add_argument("--cache", type=Path, required=True)
    parser.add_argument("--bbox", type=float, nargs=4, default=[10.5855, 51.735, 10.63, 51.758])
    parser.add_argument("--year", default="2018")
    parser.add_argument("--zooms", type=int, nargs="+", default=[14, 15, 16])
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    args.out.mkdir(parents=True, exist_ok=False)
    meta = build(sources(args.bbox, args.year, args.cache), args.out, args.zooms, args.year)
    (args.out / "dgm-pilot.json").write_text(json.dumps(meta, indent=1) + "\n")
    if args.install:
        install(meta, args.out, args.install)
    print(json.dumps({k: v for k, v in meta.items() if k not in ("sources", "tiles")}), len(meta["tiles"]), "tiles", len(meta["sources"]), "sources")
