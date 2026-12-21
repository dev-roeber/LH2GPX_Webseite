from datetime import datetime, timedelta, timezone

from app.quality import Quality


def test_non_destructive_streaming_quality():
    q = Quality()
    t = datetime(2026, 1, 1, tzinfo=timezone.utc)
    q.add(t, 0, 0, None, 0)
    q.add(t, 0, 0, 3, 0)
    q.add(t + timedelta(seconds=1), 1, 0, 3, 0)
    q.add(t + timedelta(hours=1), 2, 0, 3, 0)
    q.add(t, 3, 0, 3, 1)
    assert q.counts == dict(version=1, points=5, missing_altitude=1, nonmonotonic=1,
                            gaps=1, high_speed=1, adjacent_duplicates=1)
