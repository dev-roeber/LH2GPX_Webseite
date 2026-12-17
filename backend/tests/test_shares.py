from datetime import date
from app.shares import review, snapshot, trim, metres


def line(n, step=0.001, start=0):
    return [[53.0+i*step, 8.0, start+i*60000.0, 10.0+i] for i in range(n)]


def test_trim_hides_start_and_end():
    seg = line(30)  # ~111 m per step, ~3.2 km
    out = trim([seg])
    assert out and metres(seg[0], out[0][0]) >= 300 and metres(seg[-1], out[-1][-1]) >= 300
    assert trim([line(5)]) == []


def test_snapshot_relative_time_and_rounding():
    data = snapshot([line(40, start=1767268800000.0)])
    first = data["segments"][0][0]
    assert first[2] == 0 and data["day"] == "2026-01-01"
    assert all(len(str(p[0]).split(".")[-1]) <= 5 for s in data["segments"] for p in s)
    assert data["metres"] > 3000 and data["climb"] > 20
    assert snapshot([[]]) is None


def test_snapshot_limits_points():
    data = snapshot([line(20000, step=0.00001)])
    assert sum(map(len, data["segments"])) <= 4001


def test_review_numbers_only():
    rows = [(date(2025, 12, 31), 5000, 600), (date(2026, 1, 1), 1000, 100),
            (date(2026, 1, 2), 3000, 300), (date(2026, 3, 5), 500, 50)]
    data = review(rows, 2026)
    assert data["active_days"] == 3 and data["metres"] == 4500 and data["streak"] == 2
    assert data["longest_day"] == {"day": "2026-01-02", "metres": 3000}
    assert data["months"][0] == 4000 and len(data["months"]) == 12
    assert review(rows, 2024) is None
