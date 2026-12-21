from datetime import datetime, timedelta, timezone

from app.quality import Quality, track_quality


def test_non_destructive_streaming_quality():
    q = Quality()
    t = datetime(2026, 1, 1, tzinfo=timezone.utc)
    q.add(t, 0, 0, None, 0)
    q.add(t, 0, 0, 3, 0)
    q.add(t + timedelta(seconds=1), 1, 0, 3, 0)
    q.add(t + timedelta(hours=1), 2, 0, 3, 0)
    q.add(t, 3, 0, 3, 1)
    assert {k:q.counts[k] for k in ("points","missing_altitude","nonmonotonic","gaps","high_speed","adjacent_duplicates")} == dict(points=5, missing_altitude=1, nonmonotonic=1,
                            gaps=1, high_speed=1, adjacent_duplicates=1)


def test_track_quality_keeps_original_and_splits_private():
    t = datetime(2026,1,1,tzinfo=timezone.utc)
    rows = [("start",0,0,t,10,None,None,4),
            (None,.00002,.00003,t+timedelta(seconds=30),11,None,None,5),
            (None,.00004,0,t+timedelta(seconds=60),12,None,None,3),
            ("private",1,1,t+timedelta(seconds=90),None,25,"DEM",75)]
    report = track_quality(rows,True)
    assert len(report["groups"]) == 2
    assert report["groups"][0][1]["original"][1] == .00003
    assert report["groups"][0][1]["derived"][1] == .000015
    assert report["groups"][1][0]["derived"][3] == 25
    assert "low_accuracy" in report["groups"][1][0]["flags"]
    protected = track_quality(rows,False)
    assert protected["groups"][0][1]["original"] == protected["groups"][0][1]["derived"]


def test_acceleration_and_stationary_detection():
    t = datetime(2026,1,1,tzinfo=timezone.utc)
    q = Quality()
    for i in range(7):
        q.add(t+timedelta(seconds=i*60),0,0,4,0,5)
    assert q.counts["visits"] == 1
    assert q.counts["stationary_seconds"] == 360
    assert "high_acceleration" in q.add(t+timedelta(seconds=361),.0001,0,4,0,5)
