from datetime import datetime
from zoneinfo import ZoneInfo
from app.geo import analyse


def test_day_and_stay():
    stamp = datetime.fromisoformat("2026-03-28T23:01:00Z")
    rows = [(stamp,0,0,"start"), (stamp,60,300,None),(stamp,0,0,"gap"),(stamp,0,0,"jump")]
    report = analyse(rows,ZoneInfo("Europe/Berlin"))
    assert report["days"]["2026-03-28"]["metres"]==48
    assert report["days"]["2026-03-29"]["metres"]==12
    assert report["visits"]==report["jumps"]==report["gaps"]==1
