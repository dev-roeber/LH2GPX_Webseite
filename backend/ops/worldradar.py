#!/usr/bin/env python3
"""Regen weltweit für dist/radar.js: Satellit (NOAA), Radar in den USA (NOAA MRMS), Niederschlagsart (DWD, NOAA) und Vorhersage (NOAA GFS).

Aufruf: worldradar.py ZIEL [EUROPA]   (alle fünf Minuten durch lh2gpx-web1-worldradar.timer)
  ZIEL/index.json     {"times": [Minuten seit 1970], "de": [Minuten], "model": {"run": Minuten, "hours": [Minuten]}}, zuletzt geschrieben
  ZIEL/<Minuten>/map  zwei Zeilen, ein Zeichen je Kachel: "-" keine Messung, "d" trocken (Satellit), "D" trocken (Radar), "s"/"r" eigenes Bild
  ZIEL/<Minuten>/f<n>.png  Kachel n der Zoomstufe 7: 128 × 128 Pixel, mit Radar ("r") 192 × 192
  ZIEL/<Minuten>/m<n>.png  Kachel n der Zoomstufe 4: 256 × 256 Pixel;  w.png: ganze Welt, 1024 × 576
  ZIEL/de/<Minuten>.png    Niederschlagsart in Deutschland, Ausschnitt wie „de“ in radar.js, 0 unbekannt, sonst Art + 1
  ZIEL/m/<Lauf>/<Minuten>-<n>.png  Vorhersage, 45°-Kachel mit 181 × 181 Punkten: oben Stufe × 16, darunter die Art;  …-w.png: ganze Welt
Bildpunkte: Stufe des DWD in den unteren vier Bit (0 trocken, 15 keine Messung), Art in den nächsten drei, oberstes Bit: Satellit statt Radar.
Alle Quellen sind frei, auch für bezahlte Angebote: NOAA ohne Auflagen (Nennung erbeten), DWD CC BY 4.0.
Braucht numpy, h5py und eccodes aus einer eigenen Umgebung (deploy/enable-worldradar.sh)."""
import gzip
import io
import json
import math
import os
import re
import shutil
import struct
import sys
import time
import urllib.error
import urllib.request
import zlib
from pathlib import Path

import numpy as np

RAIN, MRMS, GFS = (f"https://{b}.s3.amazonaws.com/" for b in ("noaa-enterprise-rainrate-pds", "noaa-mrms-pds", "noaa-gfs-bdp-pds"))
HYMEC = "https://opendata.dwd.de/weather/radar/composite/hymecng/"
KEEP, FINE, DE_KEEP = 540, 185, 4900  # Minuten; bis FINE alle zehn Minuten, davor halbstündlich
AHEAD, BACK = 8, 4  # Stunden der Vorhersage
# Gleiche Zahlen in dist/radar.js (WORLD): Zoomstufe 7, Kachelzeilen 24 bis 95.
HALF = math.pi * 6378137
TILE, COLS, ROW0, ROWS, SIZE, SHARP = HALF / 64, 128, 24, 72, 128, 192
TOP = HALF - ROW0 * TILE
STEPS = np.array([.1, .2, .4, 1, 2, 3, 5, 7.5, 10, 15, 30, 45, 75, 100])  # mm/h
SAT, NONE = 0x80, 15
WET, ICE, SLEET, SNOW, PELLET, HAIL = 0, 1, 2, 3, 4, 5  # Regen, gefrierender Regen, Schneeregen, Schnee, Graupel, Hagel
REGIONS = ("CONUS", "ALASKA", "HAWAII", "CARIB", "GUAM")


def fetch(url, limit=30_000_000, span=None):
    headers = {"User-Agent": "radar-tiles/1", **({"Range": f"bytes={span[0]}-{span[1]}"} if span else {})}
    with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=30) as r:
        if span and r.status != 206: raise ValueError("kein Teilabruf")
        body = r.read(limit + 1)
    if len(body) > limit: raise ValueError("Antwort zu groß")
    return body


def listing(bucket, prefix, after=""):
    text = fetch(f"{bucket}?list-type=2&prefix={prefix}&max-keys=1000" + (f"&start-after={after}" if after else ""), 2_000_000).decode()
    return re.findall(r"<Key>([^<]+)</Key>", text)


def png(a):
    """Graustufen, 8 Bit. Nur Zahlen, keine Farbangabe, damit der Browser sie unverändert liefert."""
    h, w = a.shape
    raw = np.zeros((h, w + 1), np.uint8)
    raw[:, 1:] = a
    part = lambda kind, body: struct.pack(">I", len(body)) + kind + body + struct.pack(">I", zlib.crc32(kind + body))
    return (b"\x89PNG\r\n\x1a\n" + part(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 0, 0, 0, 0))
            + part(b"IDAT", zlib.compress(raw.tobytes(), 6)) + part(b"IEND", b""))


def levels(rate):
    return np.searchsorted(STEPS, rate, side="right").astype(np.uint8)


def lonlat(left, top, px, w, h):
    """Länge je Spalte und Breite je Zeile, Mitte der Bildpunkte."""
    x, y = left + (np.arange(w) + .5) * px, top - (np.arange(h) + .5) * px
    return np.degrees(x / 6378137), np.degrees(2 * np.arctan(np.exp(y / 6378137)) - math.pi / 2)


class Grid:
    """Feld auf einem Gitter aus Länge und Breite, Zeile 0 im Norden, Spalte 0 im Westen."""

    def __init__(self, values, north, west, step):
        self.v, self.north, self.west, self.step = values, north, west, step

    def at(self, lon, lat):
        h, w = self.v.shape
        i = np.rint((self.north - lat) / self.step).astype(int)
        j = np.rint(((lon - self.west + 180) % 360 - 180 if self.step * w < 359 else (lon - self.west) % 360) / self.step).astype(int)
        if self.step * w >= 359: j %= w
        return i, j, (i >= 0) & (i < h), (j >= 0) & (j < w)

    def cut(self, lon, lat, none):
        i, j, a, b = self.at(lon, lat)
        out = np.full((len(lat), len(lon)), none, self.v.dtype)
        if a.any() and b.any(): out[np.ix_(a, b)] = self.v[i[a]][:, j[b]]
        return out

    def meets(self, lon, lat):
        *_, a, b = self.at(lon, lat)
        return a.any() and b.any()


def kinds(rain, snow, pellets, freezing, celsius):
    """Art aus dem Wettermodell. Wo es selbst trocken rechnet, entscheidet die Temperatur."""
    out = np.where(celsius <= .3, SNOW, np.where(celsius < 1.8, SLEET, WET)).astype(np.uint8)
    out[rain > 0] = WET
    out[snow > 0] = SNOW
    out[((rain > 0) & (snow > 0)) | (pellets > 0)] = SLEET
    out[freezing > 0] = ICE
    return out


def smooth_kind(kind, lon, lat):
    """Art zwischen den groben Gitterpunkten: die mit dem größten Gewicht, damit die Grenzen nicht treppig werden."""
    x, y = ((lon + 180) % 360) * 4, np.clip((90 - lat) * 4, 0, 719.999)
    j, i = x.astype(int), y.astype(int)
    u, v = (x - j)[None, :], (y - i)[:, None]
    corner = [kind[i + a][:, (j + b) % 1440] for a in (0, 1) for b in (0, 1)]
    weight = [(1 - v) * (1 - u), (1 - v) * u, v * (1 - u), v * u]
    if all((c == corner[0]).all() for c in corner[1:]): return corner[0]
    best, most = corner[0].copy(), np.full(corner[0].shape, -1.)
    for k in range(4):
        total = sum(w * (c == k) for c, w in zip(corner, weight, strict=True))
        better = total > most
        best[better], most[better] = k, total[better]
    return best


def grib(data):
    import eccodes as ec
    h = ec.codes_new_from_message(data)
    try:
        g = lambda k: ec.codes_get(h, k)
        ni, nj = g("Ni"), g("Nj")
        values = ec.codes_get_values(h).reshape(nj, ni).astype(np.float32)
        north, south, west = g("latitudeOfFirstGridPointInDegrees"), g("latitudeOfLastGridPointInDegrees"), g("longitudeOfFirstGridPointInDegrees")
        if g("jScansPositively") or g("iScansNegatively") or north < south: raise ValueError("andere Reihenfolge")
        return Grid(values, north, west - 360 if west >= 180 else west, g("iDirectionIncrementInDegrees"))
    finally:
        ec.codes_release(h)


# ---------- Quellen ----------

def satellite(data):
    import h5py
    with h5py.File(io.BytesIO(data)) as f:
        d = f["RRQPE"]
        if d.shape != (6501, 18000) or abs(float(d.attrs["scale_factor"][0]) - .1) > 1e-6: raise ValueError("anderer Aufbau")
        raw = d[:]
        bad = (f["DQF"][:] & 1) > 0
    table = np.full(65536, NONE, np.uint8)
    table[:32768] = levels(np.arange(32768) / 10 + 1e-6)
    out = table[raw.view(np.uint16)]
    out[bad] = NONE
    return Grid(out, 70., -180., .02)


def pick(names, t, now):
    """Die NOAA legt erst Teilbilder ab. Die Zahl hinter „GLB-“ nennt die beteiligten Satelliten, fünf sind die ganze Erde.
    Fehlt länger einer, gilt nach 50 Minuten das vollständigste Bild."""
    stamp = time.strftime("_s%Y%m%d%H%M", time.gmtime(t * 60))
    found = [(int(m[1]), k) for k in names if stamp in k and (m := re.search(r"GLB-(\d)_", k))]
    best = max(found, default=None)
    return best[1] if best and (best[0] >= 5 or t < now - 50) else None


def american(t):
    """Radar der USA zur Minute t: je Gebiet Stufe und Art. Fehlt ein Gebiet, bleibt dort der Satellit."""
    out, stamp = [], time.strftime("%Y%m%d-%H%M", time.gmtime(t * 60))
    for region in REGIONS:
        try:
            got = []
            for name in ("PrecipRate", "PrecipFlag"):
                folder = f"{region}/{name}_00.00/{stamp[:8]}/MRMS_{name}_00.00_{stamp}"
                key = next(iter(listing(MRMS, folder)), None)
                if not key: raise ValueError("fehlt")
                got.append(grib(gzip.decompress(fetch(MRMS + key))))
            rate, flag = got
            value = levels(np.maximum(rate.v, 0) + 1e-6)
            value[rate.v < 0] = NONE
            kind = np.zeros_like(value)
            kind[flag.v == 3] = SNOW
            kind[flag.v == 7] = HAIL
            wet = (value > 0) & (value < NONE)
            out.append(Grid(np.where(wet, value | kind << 4, value).astype(np.uint8), rate.north, rate.west, rate.step))
        except (OSError, ValueError, EOFError) as e:
            print("Radar", region, stamp, type(e).__name__, e, file=sys.stderr)
    return out


def model_field(url, index, name, level, hour):
    lines = index.splitlines()
    for n, line in enumerate(lines):
        if f":{name}:{level}:{hour} hour fcst:" in line:
            start = int(line.split(":")[1])
            ends = [int(x.split(":")[1]) for x in lines[n + 1:n + 4]]
            end = next((e for e in ends if e > start), None)
            if end is None: raise ValueError("letztes Feld")
            return grib(fetch(url, span=(start, end - 1)))
    raise ValueError(f"{name} fehlt")


def forecast(target, now):
    """Vorhersage und Niederschlagsart je volle Stunde aus dem neuesten fertigen Lauf des GFS (alle sechs Stunden, 0,25°)."""
    hours = [h * 60 for h in range(now // 60 - BACK, now // 60 + AHEAD + 1)]
    base = target / "m"
    base.mkdir(exist_ok=True)
    first = now // 360 * 360
    for run in (first - 360 * k for k in range(4)):
        at = time.strftime("gfs.%Y%m%d/%H/atmos/gfs.t%Hz.pgrb2.0p25.f", time.gmtime(run * 60))
        try: fetch(f"{GFS}{at}{(hours[-1] - run) // 60:03d}.idx", 200_000)
        except urllib.error.HTTPError as e:
            if e.code in (403, 404): continue
            raise
        break
    else: raise ValueError("kein Modelllauf")
    folder = base / str(run)
    folder.mkdir(exist_ok=True)
    for minute in hours:
        n = (minute - run) // 60
        if n < 1 or (folder / f"{minute}-w.png").is_file(): continue
        url = f"{GFS}{at}{n:03d}"
        index = fetch(url + ".idx", 200_000).decode()
        get = lambda name, level="surface": model_field(url, index, name, level, n).v
        rate = get("PRATE") * 3600
        kind = kinds(get("CRAIN"), get("CSNOW"), get("CICEP"), get("CFRZR"), get("TMP", "2 m above ground") - 273.15)
        write_model(folder, minute, np.roll(rate, 720, 1), np.roll(kind, 720, 1))
    done = sorted(int(p.name[:-6]) for p in folder.glob("*-w.png"))
    for p in base.iterdir():
        # Ein Browser mit dem alten Verzeichnis braucht den alten Lauf noch eine Weile.
        if p != folder and p.name.isdigit() and p.stat().st_mtime < time.time() - 9 * 3600: shutil.rmtree(p)
    return {"run": run, "hours": [h for h in done if h >= hours[0]]}


def write_model(folder, minute, rate, kind):
    """rate und kind beginnen bei 180° West."""
    if rate.shape != (721, 1440): raise ValueError("anderes Gitter")
    # Zwischen zwei Stufen linear, auf Viertelstufen gerundet: glatte Ränder bei kleinen Dateien.
    fine = np.interp(rate, np.concatenate(([0], STEPS)), np.arange(15)) * 16
    fine = (np.rint(fine / 4) * 4).astype(np.uint8)
    fine[rate < .05] = 0
    for n in range(32):
        r, c = n // 8 * 180, n % 8 * 180
        s = np.ix_(np.arange(r, r + 181), np.arange(c, c + 181) % 1440)
        (folder / f"{minute}-{n}.png").write_bytes(png(np.vstack((fine[s], kind[s]))))
    lon, lat = lonlat(-HALF, TOP, TILE / 8, 1024, 576)
    level = Grid(levels(rate + 1e-6), 90., -180., .25).cut(lon, lat, NONE)
    (folder / f"{minute}-w.png").write_bytes(png(np.where(level > 0, level | smooth_kind(kind, lon, lat) << 4, 0)))


def polar(lon, lat):
    """Projektion des DWD-Komposits: polarstereografisch, WGS84, wahre Länge bei 60° N, Mittelmeridian 10° O."""
    e = math.sqrt(1 - (6356752.3142451802 / 6378137) ** 2)
    t = lambda p: np.tan(math.pi / 4 - p / 2) / ((1 - e * np.sin(p)) / (1 + e * np.sin(p))) ** (e / 2)
    c = math.radians(60)
    m = math.cos(c) / math.sqrt(1 - e * e * math.sin(c) ** 2)
    r = 6378137 * m * t(np.radians(lat)) / t(np.float64(c))
    a = np.radians(lon - 10)
    return 543196.83521776402 + 500 + r * np.sin(a), 3622588.8619310022 - 500 - r * np.cos(a)


def german(target, now):
    """Niederschlagsart, die der DWD aus dem Radar bestimmt (HymecNG)."""
    base = target / "de"
    base.mkdir(exist_ok=True)
    have = {int(p.stem) for p in base.glob("[0-9]*.png")}
    names = set(re.findall(r'href="composite_HymecNG_(\d{8}_\d{4})_000-hd5"', fetch(HYMEC, 5_000_000).decode()))
    where, todo = None, 40
    table = np.zeros(256, np.uint8)
    for code, kind in {2: WET, 3: WET, 4: ICE, 5: ICE, 6: SLEET, 7: SNOW, 8: PELLET, 9: HAIL, 10: HAIL}.items(): table[code] = kind + 1
    for t in range(now // 10 * 10, now - DE_KEEP, -10):
        name = time.strftime("%Y%m%d_%H%M", time.gmtime(t * 60))
        if t in have or name not in names: continue
        if not todo: break
        todo -= 1
        import h5py
        with h5py.File(io.BytesIO(fetch(f"{HYMEC}composite_HymecNG_{name}_000-hd5", 5_000_000))) as f:
            a, w = f["dataset1/data1/data"][:], f["where"].attrs
            if a.shape != (1200, 1100) or b"+lat_ts=60 +lat_0=90 +lon_0=10 +x_0=543196.835" not in bytes(w["projdef"]): raise ValueError("anderer Aufbau")
        if where is None:
            lon, lat = lonlat(45e4, 75e5, 2000, 700, 825)
            x, y = polar(lon[None, :], lat[:, None])
            j, i = np.floor(x / 1000).astype(int), np.floor(-y / 1000).astype(int)  # polar() zählt ab der linken oberen Ecke
            inside = (i >= 0) & (i < 1200) & (j >= 0) & (j < 1100)
            where = np.where(inside, i, 0), np.where(inside, j, 0), inside
        out = table[a[where[0], where[1]]]
        out[~where[2]] = 0
        save(base / f"{t}.png", png(out))
        have.add(t)
    for t in [t for t in have if t < now - DE_KEEP]:
        (base / f"{t}.png").unlink()
        have.discard(t)
    return sorted(have)


# ---------- Ein Zeitpunkt ----------

def coarser(a, k):
    """Verkleinert um den Faktor k: nass, wenn ein Viertel der Fläche nass ist, dann die mittlere Stufe und die höchste Art darin."""
    h, w = a.shape
    b = a.reshape(h // k, k, w // k, k)
    low = b & 15
    wet = (low > 0) & (low < NONE)
    n = wet.sum((1, 3), dtype=np.uint16)
    value = np.where(wet, low, 0).sum((1, 3), dtype=np.uint16)
    out = np.where(n >= max(1, k * k // 4), np.rint(value / np.maximum(n, 1)), 0).astype(np.uint8)
    top = np.where(wet, b >> 4 & 7, 0).max((1, 3)).astype(np.uint8)
    sat = np.where(wet, b & SAT, 0).max((1, 3)).astype(np.uint8)
    out[out > 0] |= (top << 4 | sat)[out > 0]
    out[(low == NONE).sum((1, 3), dtype=np.uint16) > k * k // 2] = NONE
    return out


def overlay(base, grid, lon, lat):
    """Radar über Satellit: Wo das Radar misst, gilt es, auch wenn es trocken ist."""
    over = grid.cut(lon, lat, NONE)
    base[over != NONE] = over[over != NONE]
    return over != NONE


def with_kind(a, kind, lon, lat):
    """Trägt die Art des Modells ein, wo der Satellit Regen sieht oder das Radar gefrierenden Regen nicht kennt."""
    low = a & 15
    wet = (low > 0) & (low < NONE)
    if kind is None or not wet.any(): return a
    k = smooth_kind(kind, lon, lat)
    put = wet & (((a & SAT) > 0) | (((a >> 4 & 7) == WET) & (k == ICE)))
    a[put] = a[put] & (SAT | 15) | k[put] << 4
    return a


def model_kind(target, model, t):
    """Art der nächsten vollen Stunde als ganzes Gitter."""
    hour = min(model["hours"], key=lambda h: abs(h - t), default=None) if model else None
    if hour is None or abs(hour - t) > 90: return None
    out = np.zeros((721, 1440), np.uint8)
    for n in range(32):
        r, c = n // 8 * 180, n % 8 * 180
        out[r:r + 181, c:c + 180] = gray(target / "m" / str(model["run"]) / f"{hour}-{n}.png")[181:, :180]
    return out


def gray(path):
    """Liest die eigenen Bilder zurück: 8 oder 4 Bit Grau ohne Filter."""
    data = path.read_bytes()
    w, h, depth = struct.unpack(">IIB", data[16:25])
    at = data.index(b"IDAT")
    size, = struct.unpack(">I", data[at - 4:at])
    rows = np.frombuffer(zlib.decompress(data[at + 4:at + 4 + size]), np.uint8).reshape(h, -1)[:, 1:]
    return rows if depth == 8 else np.stack((rows >> 4, rows & 15), 2).reshape(h, w)


def save(path, data):
    part = path.with_name("." + path.name)
    part.write_bytes(data)
    part.replace(path)


def write(folder, sky, radar, kind, europe):
    """Schreibt einen Zeitpunkt. Der Ordner erscheint erst, wenn er vollständig ist."""
    part = folder.with_name("." + folder.name)
    shutil.rmtree(part, ignore_errors=True)
    part.mkdir(parents=True)
    px, w, h = TILE / SIZE, COLS * SIZE, ROWS * SIZE
    lon, lat = lonlat(-HALF, TOP, px, w, h)
    world = sky.cut(lon, lat, NONE)
    world[(world > 0) & (world < NONE)] |= SAT
    lines = [], []
    for n in range(COLS * ROWS):
        r, c = divmod(n, COLS)
        s = np.s_[r * SIZE:(r + 1) * SIZE, c * SIZE:(c + 1) * SIZE]
        x, y, tile = lon[s[1]], lat[s[0]], world[s]
        near = [g for g in radar if g.meets(x, y)]
        measured = 0
        for g in near: measured += overlay(tile, g, x, y).sum()  # tile ist ein Ausschnitt von world, das grobe Bild sieht es also auch
        with_kind(tile, kind, x, y)
        if measured:
            x, y = lonlat(c * TILE - HALF, TOP - r * TILE, TILE / SHARP, SHARP, SHARP)
            tile = sky.cut(x, y, NONE)
            tile[(tile > 0) & (tile < NONE)] |= SAT
            for g in near: overlay(tile, g, x, y)
            with_kind(tile, kind, x, y)
        first = tile[0, 0]
        if first in (0, NONE) and (tile == first).all(): lines[0].append("-" if first else "D" if measured > SIZE * SIZE / 2 else "d")
        else:
            lines[0].append("r" if measured else "s")
            (part / f"f{n}.png").write_bytes(png(tile))
    mid = coarser(world, 4)
    if europe is not None: european(mid, europe, kind)
    for n in range(16 * 9):
        r, c = divmod(n, 16)
        tile = mid[r * 256:(r + 1) * 256, c * 256:(c + 1) * 256]
        first = tile[0, 0]
        if first in (0, NONE) and (tile == first).all(): lines[1].append("-" if first else "d")
        else:
            lines[1].append("s")
            (part / f"m{n}.png").write_bytes(png(tile))
    (part / "w.png").write_bytes(png(coarser(mid, 4)))
    (part / "map").write_text("\n".join("".join(x) for x in lines))
    shutil.rmtree(folder, ignore_errors=True)
    part.rename(folder)


def european(mid, image, kind):
    """Weit herausgezoomt gehört das europäische Radar mit ins Weltbild (Bild eu.png aus radar.py, 8000 m je Punkt)."""
    px = TILE / SIZE * 4
    x, y = -HALF + (np.arange(mid.shape[1]) + .5) * px, TOP - (np.arange(mid.shape[0]) + .5) * px
    j, i = np.floor((x + 4096000) / 8000).astype(int), np.floor((11264000 - y) / 8000).astype(int)
    a, b = (i >= 0) & (i < image.shape[0]), (j >= 0) & (j < image.shape[1])
    over = image[i[a]][:, j[b]].copy()
    lon, lat = lonlat(-HALF, TOP, px, mid.shape[1], mid.shape[0])
    if kind is not None:
        wet = (over > 0) & (over < NONE)
        over[wet] |= (smooth_kind(kind, lon[b], lat[a]) << 4)[wet]
    s = np.ix_(a, b)
    mid[s] = np.where(over == NONE, mid[s], over)


def main(target, europe=None):
    target.mkdir(parents=True, exist_ok=True)
    now, end = int(time.time() // 60), time.monotonic() + 240
    index = target / "index.json"
    try: old = json.loads(index.read_text())
    except (OSError, ValueError): old = {}
    state = {"times": [], "de": old.get("de", []), "model": old.get("model")}
    have = lambda: sorted(int(p.name) for p in target.iterdir() if p.name.isdigit() and (p / "map").is_file() and int(p.name) > now - KEEP)

    def publish():
        state["times"] = have()
        save(index, json.dumps(state, separators=(",", ":")).encode())

    # Jede Quelle für sich: Fällt eine aus, laufen die anderen weiter. Der Dienst meldet den Fehler am Ende trotzdem.
    failed = 0

    def attempt(work, *args):
        nonlocal failed
        try: return work(*args)
        except (OSError, ValueError, KeyError, EOFError, RuntimeError, zlib.error) as e:
            failed += 1
            print(work.__name__, type(e).__name__, e, file=sys.stderr)

    state["model"] = attempt(forecast, target, now) or state["model"]
    state["de"] = attempt(german, target, now) or state["de"]
    publish()

    def moment(t, key):
        kind = model_kind(target, state["model"], t)
        near = europe and europe / str(t) / "eu.png"
        write(target / str(t), satellite(fetch(RAIN + key)), american(t), kind, gray(near) if near and near.is_file() else None)

    def pictures():
        known, names = set(have()), {}
        for t in range(now // 10 * 10, now - KEEP, -10):
            if t in known or t % 30 and t < now - FINE: continue
            if time.monotonic() > end: break
            hour = time.strftime("BLEND/RainRate-Blend-INST/%Y/%m/%d/%H/", time.gmtime(t * 60))
            if hour not in names: names[hour] = listing(RAIN, hour)
            key = pick(names[hour], t, now)
            if key and attempt(lambda: moment(t, key) or True): publish()

    attempt(pictures)
    # Erst löschen, wenn das Verzeichnis die alten Zeiten schon länger nicht mehr nennt.
    for p in target.iterdir():
        if not re.fullmatch(r"\.?\d+", p.name): continue
        t = int(p.name.strip("."))
        if t < now - KEEP - 15 or t % 30 and t < now - FINE - 15: shutil.rmtree(p)
    publish()
    return failed


if __name__ == "__main__":
    os.umask(0o022)
    sys.exit(1 if main(Path(sys.argv[1]), Path(sys.argv[2]) if len(sys.argv) > 2 else None) else 0)
