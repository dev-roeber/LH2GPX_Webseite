import importlib.util
import json
import math
from pathlib import Path

import pytest

np = pytest.importorskip("numpy")
spec = importlib.util.spec_from_file_location("worldradar", Path(__file__).parents[1] / "ops/worldradar.py")
world = importlib.util.module_from_spec(spec)
spec.loader.exec_module(world)

LAT = np.arange(6501) * -.02 + 70


def place(lat, lon, size):
    x = (math.radians(lon) * 6378137 + world.HALF) / world.TILE
    y = (world.TOP - math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) * 6378137) / world.TILE
    return int(y) * world.COLS + int(x), int(y % 1 * size), int(x % 1 * size)


def test_steps_are_those_of_the_weather_service():
    assert list(world.levels(np.array([0, .09, .1, 1, 7.6, 200]))) == [0, 0, 1, 4, 8, 14]


def test_only_the_complete_picture_counts_until_it_is_late():
    names = [f"x/RRQPE-INST-GLB-{n}_v1r1_blend_s202612301730000_e1_c{n}.nc" for n in (1, 3)]
    t = 29977530
    assert world.pick(names, t, t + 20) is None and "GLB-3" in world.pick(names, t, t + 60)
    assert "GLB-5" in world.pick([names[1].replace("GLB-3", "GLB-5"), *names], t, t + 20) and world.pick(names, t + 10, t + 90) is None


def test_kind_follows_model_then_temperature():
    a = lambda *v: np.array([v], float)
    out = world.kinds(a(1, 0, 1, 0, 0, 0), a(0, 1, 1, 0, 0, 0), a(0, 0, 0, 0, 0, 0), a(0, 0, 0, 1, 0, 0), a(-3, 5, 1, -2, -4, 9))
    assert out.tolist() == [[world.WET, world.SNOW, world.SLEET, world.ICE, world.SNOW, world.WET]]


def test_german_projection_matches_the_corners_of_the_composite():
    # Corner coordinates as written in the DWD file (outer edges, x 0 to 1100 km, y 0 to -1200 km)
    for (lat, lon), (x, y) in {(55.862087108249824, 1.463301510256666): (0, 0), (45.68460578137082, 16.580869348598274): (1.1e6, -1.2e6)}.items():
        a, b = world.polar(np.float64(lon), np.float64(lat))
        assert abs(a - x) < 5 and abs(b - y) < 5


def test_radar_wins_over_satellite_and_every_picture_shows_the_place(tmp_path):
    sky = np.zeros((6501, 18000), np.uint8)
    lon = np.arange(18000) * .02 - 180
    near = lambda lat0, lon0: np.ix_(abs(LAT - lat0) < .6, abs(lon - lon0) < .6)
    for at in ((48.85, 2.35), (40., -100.), (-33., 151.)): sky[near(*at)] = 6
    sky[:, (lon > 60) & (lon < 70)] = world.NONE
    # The radar sees nothing at 40° N 100° W and snow further south.
    us = np.zeros((1000, 2000), np.uint8)
    us[abs(np.arange(1000) * -.02 + 50 - 35) < .5] = 4 | world.SNOW << 4
    kind = np.full((721, 1440), world.WET, np.uint8)
    kind[:200, 720:] = world.SNOW
    world.write(tmp_path / "60", world.Grid(sky, 70., -180., .02), [world.Grid(us, 50., -120., .02)], kind, None)
    marks, coarse = (tmp_path / "60/map").read_text().split("\n")
    assert len(marks) == world.COLS * world.ROWS and len(coarse) == 144

    def at(lat, lon):
        n, y, x = place(lat, lon, 192)
        m = marks[n]
        if m in "sr":
            a = world.gray(tmp_path / f"60/f{n}.png")
            return m, int(a[y * a.shape[0] // 192, x * a.shape[0] // 192])
        return m, None
    assert at(48.85, 2.35) == ("s", 6 | world.SAT | world.SNOW << 4)
    assert at(-33, 151) == ("s", 6 | world.SAT)
    assert at(40, -100)[0] == "D" and at(35, -100) == ("r", 4 | world.SNOW << 4)
    assert at(0, 65)[0] == "-" and at(0, 0)[0] == "d"
    wide = world.gray(tmp_path / "60/w.png")
    assert wide.shape == (576, 1024)
    n, y, x = place(-33, 151, 8)
    assert wide[n // 128 * 8 + y, n % 128 * 8 + x] == 6 | world.SAT


def test_model_tiles_overlap_and_come_back_whole(tmp_path):
    rate, kind = np.zeros((721, 1440)), np.zeros((721, 1440), np.uint8)
    rate[180, 0], rate[200, 300] = 1., .3
    kind[:180] = world.SNOW
    folder = tmp_path / "m/0"
    folder.mkdir(parents=True)
    world.write_model(folder, 60, rate, kind)
    a, b, c = (world.gray(folder / f"60-{n}.png") for n in (0, 8, 7))
    assert a.shape == (362, 181) and a[180, 0] == b[0, 0] == c[180, 180] == 64  # 1 mm/h is level 4
    assert (world.model_kind(tmp_path, {"run": 0, "hours": [60]}, 70) == kind).all()
    assert world.model_kind(tmp_path, {"run": 0, "hours": [60]}, 200) is None


def test_one_source_down_does_not_stop_the_others(tmp_path, monkeypatch):
    now = 29000003
    monkeypatch.setattr(world.time, "time", lambda: now * 60)

    def down(*_): raise OSError("aus")
    for name in ("forecast", "german"): monkeypatch.setattr(world, name, down)
    monkeypatch.setattr(world, "listing", lambda bucket, prefix: [prefix + world.time.strftime(f"RRQPE-INST-GLB-5_x_s%Y%m%d%H{m}0", world.time.gmtime(now * 60)) for m in range(6)])
    monkeypatch.setattr(world, "satellite", lambda data: data)
    monkeypatch.setattr(world, "american", lambda t: [])
    monkeypatch.setattr(world, "fetch", lambda url: url)
    monkeypatch.setattr(world, "write", lambda folder, *_: (folder.mkdir(), (folder / "map").write_text("d")))
    (tmp_path / str(now - 600)).mkdir()
    assert world.main(tmp_path) == 2
    index = json.loads((tmp_path / "index.json").read_text())
    assert index["times"] and all(t % 10 == 0 for t in index["times"]) and index["model"] is None
    assert not (tmp_path / str(now - 600)).exists()
