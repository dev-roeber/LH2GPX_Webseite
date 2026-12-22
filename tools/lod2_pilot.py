"""Building pilot: official LoD2 CityGML (LGLN) -> dist/lod2-harz.json for lod2.js.

Only roof and wall polygons are used, exactly as delivered. Ground and closure surfaces are invisible and skipped.
Positions are Web Mercator (EPSG:3857) offsets to `origin` in centimetres, heights are centimetres above the
building's ground height, whose absolute value (DHHN2016, same datum as the DGM1 pilot) is stored per building.
Limits: MAX_BUILDINGS, MAX_TRIANGLES. A building with an unknown datum, a hole or a negative height stops the run.
"""
import argparse
import hashlib
import json
import math
import xml.etree.ElementTree as ET
from pathlib import Path

import mapbox_earcut as earcut
import numpy as np
from pyproj import Transformer

B, G, GEN = "{http://www.opengis.net/citygml/building/1.0}", "{http://www.opengis.net/gml}", "{http://www.opengis.net/citygml/generics/1.0}"
MAX_BUILDINGS, MAX_TRIANGLES = 3000, 120_000
SOURCE = "https://lod2.s3.eu-de.cloud-object-storage.appdomain.cloud/"
ROOFS = {"1000": "Flachdach", "2100": "Pultdach", "2200": "Versetztes Pultdach", "3100": "Satteldach", "3200": "Walmdach",
         "3300": "Krüppelwalmdach", "3400": "Mansardendach", "3500": "Zeltdach", "5000": "Mischform"}


def polygon(node):
    if node.find(f".//{G}interior") is not None:
        raise ValueError("Holes are not supported")
    p = np.array(node.find(f".//{G}posList").text.split(), "float64").reshape(-1, 3)
    return p[:-1] if np.allclose(p[0], p[-1]) else p


def triangles(p):
    """Triangulate in the plane of the polygon; winding follows the source, so normals point outwards."""
    q = np.roll(p, -1, 0)
    normal = np.array([((p[:, 1] - q[:, 1]) * (p[:, 2] + q[:, 2])).sum(), ((p[:, 2] - q[:, 2]) * (p[:, 0] + q[:, 0])).sum(),
                       ((p[:, 0] - q[:, 0]) * (p[:, 1] + q[:, 1])).sum()])
    if np.linalg.norm(normal) < 1e-3:
        return []
    axis = int(np.argmax(abs(normal)))
    flat = np.delete(p, axis, 1)
    index = earcut.triangulate_float64(flat, np.array([len(flat)], "uint32")).reshape(-1, 3)
    out = []
    for a, b, c in index:
        n = np.cross(p[b] - p[a], p[c] - p[a])
        if np.linalg.norm(n) > 1e-4:
            out.append((a, b, c) if n @ normal > 0 else (a, c, b))
    return out


def parse(path, strict=True):
    """Yields every building. With strict=False an unusable one is yielded as None instead of stopping the run."""
    root = ET.parse(path).getroot()
    if "ETRS89_UTM32*DE_DHHN2016_NH" not in root.find(f".//{G}Envelope").get("srsName"):
        raise ValueError("Unexpected reference system")
    for building in root.iter(f"{B}Building"):
        try:
            item = describe(building)
        except (ValueError, AttributeError):
            if strict:
                raise
            yield None
            continue
        if item:
            yield item


def describe(building):
    attrs = {a.get("name"): a.find(f"{GEN}value").text for a in building.iter() if a.get("name") and a.find(f"{GEN}value") is not None}
    if "CC-BY-4.0" not in attrs.get("Lizenz", ""):
        raise ValueError("Unexpected licence")
    kind = building.find(f".//{B}roofType")
    height = [float(h.text) for h in building.iter(f"{B}measuredHeight")]
    faces = {name: [polygon(p) for s in building.iter(f"{B}{name}Surface") for p in s.iter(f"{G}Polygon")] for name in ("Roof", "Wall", "Ground")}
    if not faces["Roof"] or not faces["Ground"]:
        return None
    kinds = {k.text for k in building.iter(f"{B}roofType")}
    cuts = [np.array(p.text.split(), "float64").reshape(-1, 3) for t in building.iter(f"{B}lod2TerrainIntersection") for p in t.iter(f"{G}posList")]
    return dict(cut=np.concatenate(cuts) if cuts else None, id=building.get(f"{G}id"), base=float(min(p[:, 2].min() for p in faces["Ground"])), height=max(height),
               roof=ROOFS.get(kind.text, "") if kind is not None and len(kinds) == 1 else "Mischform" if len(kinds) > 1 else "", faces=faces)


def plane(cut, base, origin, mercator):
    """Ground around the building as a plane (cm above base at origin of the building, slope per mille), for shadows."""
    if cut is None or len(cut) < 3:
        return [0, 0, 0]
    x, y = mercator.transform(cut[:, 0], cut[:, 1])
    a = np.stack([x - origin[0], y - origin[1], np.ones(len(x))], 1)
    middle = a[:, :2].mean(0)
    a[:, :2] -= middle
    gx, gy, level = np.linalg.lstsq(a, cut[:, 2] - base, rcond=1e-3)[0]
    steep = max(1, math.hypot(gx, gy) / .6)
    return [round(level * 100), round(gx / steep * 1000), round(gy / steep * 1000)]


def row(item, origin, mercator):
    """[id, ground height, height, roof name, points, roof triangles, wall triangles, ground plane] for lod2.js."""
    points, parts = {}, []
    for name in ("Roof", "Wall"):
        part = []
        for p in item["faces"][name]:
            x, y = mercator.transform(p[:, 0], p[:, 1])
            keys = [(round((a - origin[0]) * 100), round((b - origin[1]) * 100), round((c - item["base"]) * 100)) for a, b, c in zip(x, y, p[:, 2])]
            if min(k[2] for k in keys) < -1:
                raise ValueError("Negative height in " + item["id"])
            ids = [points.setdefault(k, len(points)) for k in keys]
            part += [ids[i] for t in triangles(p) for i in t]
        parts.append(part)
    flat, last = [], (0, 0, 0)
    for k in points:
        flat += [k[0] - last[0], k[1] - last[1], k[2] - last[2]]
        last = k
    return [item["id"], round(item["base"], 2), round(item["height"], 1), item["roof"], flat, *parts, plane(item["cut"], item["base"], origin, mercator)]


def build(files, inner):
    mercator, wgs = (Transformer.from_crs("EPSG:25832", t, always_xy=True) for t in ("EPSG:3857", "EPSG:4326"))
    back = Transformer.from_crs("EPSG:4326", "EPSG:3857", always_xy=True)
    origin = [round(v) for v in back.transform((inner[0] + inner[2]) / 2, (inner[1] + inner[3]) / 2)]
    kinds, rows, count, seen, skipped = [""], [], 0, set(), 0
    for path in files:
        for item in parse(path):
            ground = np.concatenate(item["faces"]["Ground"])
            lng, lat = wgs.transform(ground[:, 0].mean(), ground[:, 1].mean())
            if item["id"] in seen or not (inner[0] <= lng <= inner[2] and inner[1] <= lat <= inner[3]):
                skipped += 1
                continue
            seen.add(item["id"])
            entry = row(item, origin, mercator)
            count += (len(entry[5]) + len(entry[6])) // 3
            if item["roof"] not in kinds:
                kinds.append(item["roof"])
            entry[3] = kinds.index(entry[3])
            rows.append(entry)
    if not 0 < len(rows) <= MAX_BUILDINGS or count > MAX_TRIANGLES:
        raise ValueError(f"Unexpected size: {len(rows)} buildings, {count} triangles")
    rows.sort(key=lambda r: r[0])
    return dict(origin=origin, roofs=kinds, buildings=rows), count, skipped


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path, help="directory with LoD2_*.gml from " + SOURCE)
    parser.add_argument("--dgm", type=Path, default=Path("docs/dgm-pilot.json"))
    parser.add_argument("--dist", type=Path, default=Path("dist"))
    parser.add_argument("--meta", type=Path, default=Path("docs/lod2-pilot.json"))
    args = parser.parse_args()
    files = sorted(args.source.glob("LoD2_*.gml"))
    inner = json.loads(args.dgm.read_text())["inner"]
    data, count, skipped = build(files, inner)
    text = json.dumps(data, separators=(",", ":"), ensure_ascii=False)
    (args.dist / "lod2-harz.json").write_text(text)
    meta = dict(id="ni-lod2-harz", provider="LGLN", license="CC BY 4.0", crs="EPSG:25832", vertical="DHHN2016", bounds=inner, buildings=len(data["buildings"]),
                triangles=count, outsideArea=skipped, bytes=len(text.encode()),
                sources=[dict(url=SOURCE + f.name, sha256=hashlib.sha256(f.read_bytes()).hexdigest()) for f in files])
    args.meta.write_text(json.dumps(meta, indent=1) + "\n")
    print({k: v for k, v in meta.items() if k != "sources"})
