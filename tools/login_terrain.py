#!/usr/bin/env python3
"""Baut dist/login-relief.json: Gelände und Passstraße der Anmeldeseite (Stilfser Joch mit Ortler).

Höhen: AWS Terrain Tiles (Terrarium, Zoom 13), Straße: Station „stelvio“ aus dist/demo-world.json (© OpenStreetMap, ODbL).
Einmalig vorberechnet, die Seite lädt keine fremden Kacheln. Braucht numpy und Pillow.
Aufruf: python3 tools/login_terrain.py
Format: h = Base64, je Rasterpunkt 1 Byte Abweichung vom Vorhersagewert (links + oben - links oben), Schritt `step` Meter.
"""
import base64
import io
import json
import math
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image

DIST = Path(__file__).resolve().parent.parent / "dist"
Z, N = 13, 321
LAT, LON, KM = 46.5325, 10.4985, 11.0  # Mitte und Kantenlänge des Ausschnitts
KX, KY = 111.320 * math.cos(math.radians(LAT)), 111.132  # km je Grad


def tile(x, y):
    url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png"
    with urllib.request.urlopen(url, timeout=30) as r:
        a = np.asarray(Image.open(io.BytesIO(r.read())).convert("RGB")).astype(np.float32)
    return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768


def main():
    n = 2 ** Z * 256
    axis = (np.arange(N) / (N - 1) - 0.5) * KM
    px = (LON + axis / KX + 180) / 360 * n
    lat = np.radians(LAT - axis / KY)  # Zeile 0 = Norden
    py = (1 - np.arcsinh(np.tan(lat)) / math.pi) / 2 * n
    x0, x1 = int(px[0] // 256), int(px[-1] // 256)
    y0, y1 = int(py[0] // 256), int(py[-1] // 256)
    big = np.vstack([np.hstack([tile(x, y) for x in range(x0, x1 + 1)]) for y in range(y0, y1 + 1)])
    # leicht glätten (3 × 3), dann bilinear auf das Raster
    p = np.pad(big, 1, mode="edge")
    big = sum(p[i:i + big.shape[0], j:j + big.shape[1]] for i in range(3) for j in range(3)) / 9
    gx, gy = np.meshgrid(px - x0 * 256 - 0.5, py - y0 * 256 - 0.5)
    ix, iy = gx.astype(int), gy.astype(int)
    fx, fy = gx - ix, gy - iy
    h = (big[iy, ix] * (1 - fx) + big[iy, ix + 1] * fx) * (1 - fy) + (big[iy + 1, ix] * (1 - fx) + big[iy + 1, ix + 1] * fx) * fy
    low, step = float(math.floor(h.min())), 2.5
    q = np.rint((h - low) / step).astype(int)
    up = np.pad(q, ((1, 0), (1, 0)))
    d = q - up[1:, :-1] - up[:-1, 1:] + up[:-1, :-1]
    assert abs(d[1:, 1:]).max() < 128, "Schritt zu fein"
    world = json.loads((DIST / "demo-world.json").read_text(encoding="utf-8"))
    road = next(s for s in world["stations"] if s["id"] == "stelvio")
    out = {
        "source": "Höhen: AWS Terrain Tiles (Mapzen) · Straße: © OpenStreetMap-Mitwirkende (ODbL)",
        "n": N, "km": KM, "low": low, "step": step, "first": int(q[0, 0]), "m": road["m"],
        "road": [[round((b - LON) * KX, 3), round((LAT - a) * KY, 3)] for a, b in road["pts"]],
        "h": base64.b64encode((d % 256).astype(np.uint8).tobytes()).decode(),
    }
    (DIST / "login-relief.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{h.min():.0f}–{h.max():.0f} m, {(DIST / 'login-relief.json').stat().st_size // 1024} kB")


if __name__ == "__main__":
    main()
