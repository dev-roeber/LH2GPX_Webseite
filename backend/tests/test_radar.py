import importlib.util
import json
import math
import struct
import zlib
from pathlib import Path

import pytest

spec = importlib.util.spec_from_file_location("radar", Path(__file__).parents[1] / "ops/radar.py")
radar = importlib.util.module_from_spec(spec)
spec.loader.exec_module(radar)

REFERENCE = {(48.85, 2.35): (1389004.5, 2753918.2), (64.1, -21.9): (454458.7, 728180.2), (37, 22): (3025975.2, 4005565.8), (68, 28): (2697444.3, 553977.4)}
DRY, NONE = math.nan, -9999000.0


def tiff(paint):
    """Smallest file with the layout of the OPERA composite: two resolutions, value and quality, tiles of 512."""
    images, body, start = [], bytearray(b"II*\0\0\0\0\0"), 4
    for w, h in ((3800, 4400), (950, 1100)):
        metre, offsets, lengths, memo = 3800000 / w, [], [], {}
        for top in range(0, h, 512):
            for left in range(0, w, 512):
                values = paint(left, top, metre)
                if isinstance(values, float):
                    data = memo.setdefault(str(values), zlib.compress(struct.pack("<ff", values, 0) * 262144))
                else:
                    data = zlib.compress(b"".join(struct.pack("<ff", v, 1) for v in values))
                offsets.append(len(body)); lengths.append(len(data)); body += data
        images.append((w, h, offsets, lengths))
    for w, h, offsets, lengths in images:
        entries = [(256, 3, [w]), (257, 3, [h]), (258, 3, [32, 32]), (259, 3, [8]), (277, 3, [2]), (284, 3, [1]), (317, 3, [1]),
                   (322, 3, [512]), (323, 3, [512]), (324, 4, offsets), (325, 4, lengths), (339, 3, [3, 3])]
        extra, table = {}, b""
        for tag, kind, v in entries:
            raw = struct.pack(f"<{len(v)}{'H' if kind == 3 else 'I'}", *v)
            if len(raw) > 4:
                extra[tag] = len(body); body += raw
        struct.pack_into("<I", body, start, len(body))
        for tag, kind, v in entries:
            raw = struct.pack(f"<{len(v)}{'H' if kind == 3 else 'I'}", *v)
            table += struct.pack("<HHI", tag, kind, len(v)) + (struct.pack("<I", extra[tag]) if tag in extra else raw.ljust(4, b"\0"))
        body += struct.pack("<H", len(entries)) + table + b"\0" * 4
        start = len(body) - 4
    return bytes(body)


def gray(path, w):
    data = path.read_bytes()
    at = data.index(b"IDAT")
    size, = struct.unpack(">I", data[at-4:at])
    rows, line = zlib.decompress(data[at+4:at+4+size]), w // 2 + 1
    return [[p for b in rows[y*line+1:(y+1)*line] for p in (b >> 4, b & 15)] for y in range(len(rows) // line)]


def mercator(lat, lon):
    return math.radians(lon) * radar.A, math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) * radar.A


def test_levels_follow_the_scale_of_the_weather_service():
    half = lambda v: struct.unpack("<HH", struct.pack("<f", v))[1]
    assert radar.LEVEL[half(DRY)] == 0 and radar.LEVEL[half(NONE)] == 15 and radar.LEVEL[half(-20)] == 0
    dbz = lambda rate: 10 * math.log10(200 * rate ** 1.6)
    for i, rate in enumerate(radar.STEPS):
        assert radar.LEVEL[half(dbz(rate) + .2)] == i + 1
        assert radar.LEVEL[half(dbz(rate) - .2)] == i


def test_projection_matches_proj():
    # Reference: PROJ 9, +proj=laea +lat_0=55 +lon_0=10 +x_0=1950000 +y_0=-2100000 +ellps=WGS84
    for (lat, lon), (x, y) in REFERENCE.items():
        a, b = radar.place(*mercator(lat, lon))
        assert abs(a - x) < 1 and abs(b - y) < 1


def test_tiles_hold_the_rain_at_its_place(tmp_path):
    # A 40 km cell of 40 dBZ (about 11 mm/h, level 9) over Paris, no radar in the far west, dry elsewhere.
    cx, cy = radar.place(*mercator(48.85, 2.35))

    def paint(left, top, metre):
        size = 512 * metre
        if left * metre + size < 600000: return NONE
        if not (left * metre - 3e4 < cx < left * metre + size + 3e4 and top * metre - 3e4 < cy < top * metre + size + 3e4): return DRY
        return [40. if math.hypot((left + x + .5) * metre - cx, (top + y + .5) * metre - cy) < 20000 else DRY for y in range(512) for x in range(512)]

    radar.write(tiff(paint), tmp_path / "60")
    marks = (tmp_path / "60/map").read_text()
    assert len(marks) == radar.COLS * radar.ROWS and set(marks) == set("-01")
    mx, my = mercator(48.85, 2.35)
    x, y = (mx - radar.LEFT) / radar.PX, (radar.TOP - my) / radar.PX
    n = int(y // 160) * radar.COLS + int(x // 160)
    assert marks[n] == "1"
    tile = gray(tmp_path / f"60/{n}.png", 160)
    assert tile[int(y % 160)][int(x % 160)] == 9
    # Mercator stretches by 1/cos(lat): the edge of the cell lies 19 pixels from its centre.
    for d, want in ((17, 9), (21, 0)):
        assert tile[int(y % 160)][int(x % 160) + (d if x % 160 < 80 else -d)] == want
    wide = gray(tmp_path / "60/eu.png", radar.WCOLS)
    assert len(wide) == radar.WROWS and wide[int(y // 5)][int(x // 5)] == 9 and wide[5][5] == 15


def test_index_names_only_finished_times(tmp_path, monkeypatch):
    from urllib.error import HTTPError
    now = 29000003
    monkeypatch.setattr(radar.time, "time", lambda: now * 60)
    asked = []

    def fetch(url, limit):
        asked.append(url)
        if len(asked) == 1: raise HTTPError(url, 404, "", {}, None)
        return b"x"

    def write(data, folder):
        folder.mkdir(); (folder / "map").write_text("0")

    monkeypatch.setattr(radar, "fetch", fetch)
    monkeypatch.setattr(radar, "write", write)
    (tmp_path / str(now - 300)).mkdir()
    radar.main(tmp_path)
    times = json.loads((tmp_path / "index.json").read_text())["times"]
    assert times[-1] == 28999995 and times == sorted(times) and times[0] > now - radar.KEEP
    assert all(t % 10 == 0 or t > now - 25 for t in times)
    assert not (tmp_path / str(now - 300)).exists()
    before = len(asked)
    radar.main(tmp_path)
    assert len(asked) == before + 1


def test_other_formats_are_refused():
    with pytest.raises(ValueError):
        radar.Image(b"MM\0*" + b"\0" * 100, 3800)
