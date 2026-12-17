from io import BytesIO
from zipfile import ZipFile

import pytest
from defusedxml.common import DTDForbidden

from app.parser import parse


def test_zip_gpx():
    s = BytesIO()
    with ZipFile(s, "w") as archive:
        archive.writestr("a.gpx", '<gpx><trkpt lat="1" lon="2"><time>2020-01-01T00:00:00Z</time></trkpt></gpx>')
    s.seek(0)
    assert list(parse(s,1000))[0][1:3] == (2,1)
    s.seek(0)
    with pytest.raises(ValueError):
        list(parse(s,1))
    with pytest.raises(DTDForbidden):
        list(parse(BytesIO(b'<!DOCTYPE gpx><gpx/>'),1000))


def test_segments_and_offsets():
    item = '<trkseg><trkpt lat="1" lon="2"><time>2020-01-01T00:00:00Z</time><ele>23</ele></trkpt></trkseg>'
    rows = list(parse(BytesIO(("<gpx>"+item*2+"</gpx>").encode()),1000))
    assert [r[3:] for r in rows] == [(23,0),(23,1)]
    data = b'[{"startTime":"2020-01-01T00:00:00Z","timelinePath":[{"point":"geo:1,2","durationMinutesOffsetFromStartTime":5}]}]'
    assert list(parse(BytesIO(data),1000))[0][0].minute == 5


def run(data):
    from app.parser import Extras
    extras = Extras()
    return list(parse(BytesIO(data), 10**6, extras=extras)), extras


def test_google_stays_and_activities():
    old = b'''{"timelineObjects":[
      {"placeVisit":{"location":{"latitudeE7":531000000,"longitudeE7":82000000,"name":"Cafe"},
        "duration":{"startTimestamp":"2020-01-01T08:00:00Z","endTimestamp":"2020-01-01T09:00:00Z"}}},
      {"activitySegment":{"startLocation":{"latitudeE7":531000000,"longitudeE7":82000000},
        "endLocation":{"latitudeE7":532000000,"longitudeE7":83000000},"distance":1500,"activityType":"WALKING",
        "duration":{"startTimestampMs":"1577869200000","endTimestampMs":"1577870100000"},
        "simplifiedRawPath":{"points":[{"latE7":531000000,"lngE7":82000000,"timestamp":"2020-01-01T09:00:00Z"}]}}}]}'''
    points, extras = run(old)
    assert len(points) == 1 and points[0][1:3] == (8.2, 53.1)
    visit, activity = extras.events
    assert visit[:1] == ("visit",) and visit[3:5] == (53.1, 8.2) and visit[7] == "Cafe"
    assert activity[0] == "activity" and activity[5:7] == (53.2, 8.3) and activity[8:] == ("WALKING", 1500.0)
    phone = '''{"semanticSegments":[{"startTime":"2020-01-01T08:00:00+01:00","endTime":"2020-01-01T09:00:00+01:00",
      "visit":{"topCandidate":{"semanticType":"HOME","placeLocation":{"latLng":"53.1°, 8.2°"}}}},
      {"startTime":"2020-01-01T09:00:00+01:00","endTime":"2020-01-01T09:30:00+01:00",
      "activity":{"start":{"latLng":"53.1°, 8.2°"},"end":{"latLng":"53.2°, 8.3°"},"distanceMeters":900,
      "topCandidate":{"type":"CYCLING"}}}]}'''.encode()
    _, extras = run(phone)
    assert [e[0] for e in extras.events] == ["visit", "activity"] and extras.events[0][7] == "HOME"
    ios = b'[{"startTime":"2020-01-01T08:00:00Z","endTime":"2020-01-01T09:00:00Z","visit":{"topCandidate":{"placeLocation":"geo:53.1,8.2","semanticType":"Work"}}},{"startTime":"2020-01-01T09:00:00Z","endTime":"2020-01-01T09:10:00Z","activity":{"start":"geo:53.1,8.2","end":"geo:53.2,8.3","distanceMeters":"700","topCandidate":{"type":"walking"}}}]'
    _, extras = run(ios)
    assert extras.events[1][3:7] == (53.1, 8.2, 53.2, 8.3) and extras.events[1][9] == 700.0


def test_invalid_points_are_skipped_and_reasons():
    from app.parser import Rejected
    points, extras = run(b'<gpx><trkpt lat="91" lon="2"><time>2020-01-01T00:00:00Z</time></trkpt><wpt lat="1" lon="2"><name>A</name></wpt></gpx>')
    assert points == [] and extras.skipped == 1 and extras.events[0][7] == "A"
    with pytest.raises(Rejected) as e:
        run(b"hello")
    assert e.value.code == "format"
    with pytest.raises(Rejected) as e:
        run(b"PK broken")
    assert e.value.code == "zip"
