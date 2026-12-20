"""Build small, flat static 3D packs from a DGM GeoTIFF and CityGML 2.0."""
import argparse
import html
import json
import math
from pathlib import Path

import numpy as np
from defusedxml.ElementTree import iterparse
from PIL import Image
from pyproj import Transformer
import rasterio
from rasterio.warp import reproject, Resampling, transform_bounds
from rasterio.transform import from_bounds
from shapely.geometry import Polygon, mapping

WORLD = 20037508.342789244


def terrain(path, output):
    names = []
    with rasterio.open(path) as src:
        west, south, east, north = transform_bounds(src.crs, "EPSG:3857", *src.bounds)
        for z in range(14, 18):
            size = WORLD * 2 / (1 << z)
            xs = range(math.floor((west + WORLD) / size), math.ceil((east + WORLD) / size))
            ys = range(math.floor((WORLD - north) / size), math.ceil((WORLD - south) / size))
            if len(xs) * len(ys) > 1024:
                raise ValueError("Crop the raster to a regional pack first")
            for x in xs:
                for y in ys:
                    left, top = x * size - WORLD, WORLD - y * size
                    dest = np.empty((256, 256), dtype="float32")
                    reproject(rasterio.band(src, 1), dest, dst_crs="EPSG:3857",
                              dst_transform=from_bounds(left, top-size, left+size, top, 256, 256),
                              dst_nodata=np.nan, resampling=Resampling.bilinear)
                    # A partly covered tile must use the global fallback, never a zero-height cliff.
                    if not np.isfinite(dest).all():
                        continue
                    rgb = np.clip(np.rint((dest+32768)*256), 0, 16777215).astype("uint32")
                    name = f"{z}-{x}-{y}"
                    Image.fromarray(np.stack([rgb >> 16, rgb >> 8, rgb], axis=-1).astype("uint8")).save(
                        output / f"dgm-{name}.png")
                    names.append(name)
    if not names:
        raise ValueError("No complete terrain tiles")
    return names


def rings(surface):
    for polygon in surface.findall(".//{*}Polygon"):
        # Skip unsupported inner rings rather than filling courtyards.
        if polygon.find(".//{*}interior") is not None:
            continue
        coords = polygon.find(".//{*}exterior//{*}posList")
        if coords is None or coords.get("srsDimension", "3") != "3":
            continue
        values = list(map(float, coords.text.split()))
        if len(values) >= 12 and len(values) % 3 == 0 and all(map(math.isfinite, values)):
            yield list(zip(*[iter(values)] * 3))


def above(ring, height):
    """Clip a planar roof face at a horizontal contour."""
    result = []
    for a, b in zip(ring, ring[1:]+ring[:1]):
        if (a[2] >= height) != (b[2] >= height):
            f = (height-a[2]) / (b[2]-a[2])
            result.append(tuple(a[j]+f*(b[j]-a[j]) for j in (0, 1)))
        if b[2] >= height:
            result.append(b[:2])
    return result


def roofs(path, crs):
    transform = Transformer.from_crs(crs, "EPSG:4326", always_xy=True)
    for _, building in iterparse(path, events=("end",)):
        if not building.tag.endswith("}Building"):
            continue
        ground = [p[2] for face in building.findall(".//{*}GroundSurface") for ring in rings(face) for p in ring]
        if ground:
            base = min(ground)
            for face in building.findall(".//{*}RoofSurface"):
                for ring in rings(face):
                    low = min(p[2] for p in ring)
                    high = max(p[2] for p in ring)
                    if low <= base or high-base > 1000:
                        continue
                    # Up to 16 stacked footprints approximate sloped roofs in MapLibre.
                    steps = max(1, min(16, math.ceil((high-low)/0.5)))
                    height = 0
                    for i in range(steps):
                        edge = low+(high-low)*i/steps
                        xy = above(ring, edge)
                        if len(xy) < 3:
                            break
                        poly = Polygon([transform.transform(x, y, errcheck=True) for x, y in xy])
                        if not poly.is_valid or poly.is_empty:
                            break
                        top = round(low-base+(high-low)*(i+1)/steps, 2)
                        yield {"type": "Feature", "properties": {"base": height, "render_height": top},
                               "geometry": mapping(poly)}
                        height = top
        building.clear()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("--dem", type=Path)
    parser.add_argument("--city", type=Path)
    parser.add_argument("--crs", help="Projected x,y CRS of CityGML coordinates")
    parser.add_argument("--credit", required=True)
    args = parser.parse_args()
    if not (args.dem or args.city) or (args.city and not args.crs) or not args.credit.strip():
        parser.error("Provide --dem and/or --city with --crs, plus attribution")
    args.output.mkdir(parents=True, exist_ok=False)
    tiles = terrain(args.dem, args.output) if args.dem else []
    if args.city:
        data = {"type": "FeatureCollection", "features": list(roofs(args.city, args.crs))}
        if not data["features"] or len(data["features"]) > 50000:
            raise ValueError("Expected 1 to 50000 roof sections per pack")
        (args.output/"region-roofs.json").write_text(json.dumps(data, allow_nan=False))
    config = {"tiles": tiles, "roofs": bool(args.city), "credit": html.escape(args.credit)}
    (args.output/"region.js").write_text("const Region3D="+json.dumps(config)+"\n")


if __name__ == "__main__":
    main()
