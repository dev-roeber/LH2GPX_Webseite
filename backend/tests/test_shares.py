from datetime import date
from app.shares import review, snapshot, trim, metres
from app.stats import summarize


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


def test_snapshot_names_the_local_day():
    # 23:30 UTC on 1 January is already 2 January in Berlin, where the owner picked the day.
    seg = line(40, start=1767310200000.0)
    assert snapshot([seg])["day"] == "2026-01-01"
    assert snapshot([seg], "Europe/Berlin")["day"] == "2026-01-02"


def test_snapshot_limits_points():
    data = snapshot([line(20000, step=0.00001)])
    assert sum(map(len, data["segments"])) <= 4001


def test_review_numbers_only():
    rows = [(date(2025, 12, 31), 5000, 600), (date(2026, 1, 1), 1000, 100),
            (date(2026, 1, 2), 3000, 300), (date(2026, 3, 5), 500, 50)]
    data = review(summarize(rows, 2026))
    assert data["active_days"] == 3 and data["metres"] == 4500 and data["streak"] == 2
    assert data["longest_day"] == {"day": "2026-01-02", "metres": 3000}
    assert data["months"][0] == 4000 and len(data["months"]) == 12
    assert "days" not in data and "weeks" not in data
    assert review(summarize(rows, 2024)) is None


def test_engine_local_days_weeks_streaks():
    rows = [(date(2026, 1, 1), 1000, 100, 10, 5, "gpx"), (date(2026, 1, 2), 2000, 200, 30, 5, "google"),
            (date(2026, 1, 2), 500, 50, 0, 2, "tracker"), (date(2025, 6, 1), 9000, 900, 0, 9, "gpx")]
    data = summarize(rows, 2026, [(date(2026, 1, 1), "visit", "visit", 0), (date(2026, 1, 2), "activity", "WALKING", 1200)],
                     today=date(2026, 1, 3))
    assert data["metres"] == 3500 and data["climb"] == 40 and data["delta_metres"] == -5500
    assert data["streak"] == 2 and data["current_streak"] == 2
    assert data["weeks"] == {"2026-W01": 3500} and data["weekdays"][3] == 1000
    assert data["sources"] == {"gpx": 1000, "google": 2000, "tracker": 500}
    assert data["modes"] == {"WALKING": 1200} and data["visits"] == 1
    assert data["steepest_day"] == {"day": "2026-01-02", "climb": 30} and data["best_month"] == 1
    assert summarize(rows, 2026, today=date(2026, 2, 1))["current_streak"] == 0


def test_guessed_modes():
    from datetime import date
    from app.stats import summarize
    rows = [(date(2026, 3, 1), 3000, 2400, 0, 10, "gpx", "a"),     # 4.5 km/h
            (date(2026, 3, 1), 20000, 3600, 0, 10, "tracker", "b"),  # 20 km/h
            (date(2026, 3, 2), 9000, 600, 0, 10, "google", "c")]     # Google has own activities
    assert summarize(rows, 2026)["modes"] == {"CYCLING": 20000, "WALKING": 3000}
