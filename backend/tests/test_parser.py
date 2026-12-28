from io import BytesIO
from zipfile import ZipFile

import pytest
from defusedxml.common import DTDForbidden

from app.parser import Extras, parse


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


def test_tcx_kml_geojson_fit_gzip():
    import gzip
    from pathlib import Path
    tcx = (b'<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"><Activities><Activity><Lap><Track>'
           b'<Trackpoint><Time>2021-05-01T09:00:00Z</Time><Position><LatitudeDegrees>53.1</LatitudeDegrees><LongitudeDegrees>8.2</LongitudeDegrees></Position><AltitudeMeters>5</AltitudeMeters></Trackpoint>'
           b'<Trackpoint><Time>2021-05-01T09:00:05Z</Time></Trackpoint></Track></Lap></Activity></Activities></TrainingCenterDatabase>')
    rows = list(parse(BytesIO(tcx), 10**6))
    assert [(r[1], r[2], r[3]) for r in rows] == [(8.2, 53.1, 5.0)]
    kml = (b'<kml xmlns="http://www.opengis.net/kml/2.2" xmlns:gx="http://www.google.com/kml/ext/2.2"><Document>'
           b'<Placemark><name>Cafe</name><TimeStamp><when>2021-05-01T08:00:00Z</when></TimeStamp><Point><coordinates>8.2,53.1,0</coordinates></Point></Placemark>'
           b'<Placemark><gx:Track><when>2021-05-01T09:00:00Z</when><when>2021-05-01T09:01:00Z</when>'
           b'<gx:coord>8.2 53.1 4</gx:coord><gx:coord>8.21 53.11 5</gx:coord></gx:Track></Placemark></Document></kml>')
    extras = Extras()
    rows = list(parse(BytesIO(kml), 10**6, extras=extras))
    assert [(r[1], r[2]) for r in rows] == [(8.2, 53.1), (8.21, 53.11)]
    assert extras.events[0][0] == "visit" and extras.events[0][-3] == "Cafe"
    geo = (b'{"type":"FeatureCollection","features":[{"type":"Feature","properties":{"coordTimes":'
           b'["2021-05-01T09:00:00Z","2021-05-01T09:01:00Z"]},"geometry":{"type":"LineString","coordinates":[[8.2,53.1],[8.21,53.11,7]]}}]}')
    rows = list(parse(BytesIO(geo), 10**6))
    assert [(r[1], r[2], r[3]) for r in rows] == [(8.2, 53.1, None), (8.21, 53.11, 7.0)]
    fit = (Path(__file__).parent / "fixtures" / "ride.fit").read_bytes()
    rows = list(parse(BytesIO(fit), 10**6))
    assert len(rows) == 2 and round(rows[0][2], 3) == 53.1 and round(rows[0][3]) == 12
    assert rows[0][0].isoformat() == "2021-12-31T00:00:00+00:00"
    rows = list(parse(BytesIO(gzip.compress(tcx)), 10**6))
    assert len(rows) == 1
    s = BytesIO()
    with ZipFile(s, "w") as archive:
        archive.writestr("activities/1.tcx.gz", gzip.compress(tcx))
        archive.writestr("doc.kml", kml)
    s.seek(0)
    assert len(list(parse(s, 10**6))) == 3


FIX = __import__("pathlib").Path(__file__).parent / "fixtures"


def utc(when):
    from datetime import timezone
    return when.astimezone(timezone.utc).replace(tzinfo=None).isoformat()


def test_android_timeline_export():
    points, extras = run((FIX / "timeline-android.json").read_bytes())
    # timelinePath (3) + rawSignals position (1); memories, wifi scans and profile are ignored
    assert len(points) == 4
    assert {utc(p[0]) for p in points} >= {"2024-05-01T06:12:00", "2024-05-01T05:31:00"}
    kinds = [e[0] for e in extras.events]
    assert kinds.count("visit") == 2 and kinds.count("activity") == 1
    south = [e for e in extras.events if e[0] == "visit" and e[3] < 0][0]
    assert south[3:5] == (-22.9068, -43.1729)


def test_ios_timeline_export():
    points, extras = run((FIX / "location-history-ios.json").read_bytes())
    assert [utc(p[0]) for p in points] == ["2024-05-01T06:12:00", "2024-05-01T06:24:00", "2024-05-01T06:38:00"]
    assert [e[0] for e in extras.events] == ["visit", "activity"]
    assert extras.events[1][8:] == ("cycling", 3412.7)


def test_takeout_records():
    points, _ = run((FIX / "records.json").read_bytes())
    lats = sorted(round(p[2], 4) for p in points)
    assert lats == [-22.9068, 53.143, 53.153, 53.161]  # overflowed E7 value is skipped, not misplaced


def test_place_names_from_photon_cache():
    import asyncio
    from app.stats import name_places

    class Db:
        async def execute(self, sql, args):
            self.args = args
            return self

        async def fetchall(self):
            return [(1, "Lappan, Oldenburg"), (2, "Schlossplatz, Oldenburg")]
    places = [{"name": "HOME", "lat": 53.143, "lon": 8.214}, {"name": None, "lat": 53.139, "lon": 8.214},
              {"name": "Café Extrablatt", "lat": 53.14, "lon": 8.21}]
    db = Db()
    asyncio.run(name_places(db, places))
    assert [p["name"] for p in places] == ["Zuhause · Lappan, Oldenburg", "Schlossplatz, Oldenburg", "Café Extrablatt"]
    assert db.args == ([53.143, 53.139], [8.214, 8.214])


GPX = ('<?xml version="1.0" encoding="UTF-8"?><gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>'
       '<trkpt lat="53.1" lon="8.2"><ele>5</ele><time>2024-05-01T10:00:00Z</time></trkpt></trkseg></trk></gpx>')


@pytest.mark.parametrize("data", [
    b"\xef\xbb\xbf" + GPX.encode(),
    GPX.replace("UTF-8", "UTF-16").encode("utf-16"),
    GPX.replace("00Z", "00").encode(),
    GPX.replace("2024-05-01T10:00:00Z", " 2024-05-01T10:00:00Z\n").encode(),
], ids=["bom", "utf16", "no zone", "spaces"])
def test_gpx_variants_of_other_programs(data):
    points, extras = run(data)
    assert [utc(p[0]) for p in points] == ["2024-05-01T10:00:00"] and extras.skipped == 0


@pytest.mark.parametrize("ele", ["", "NaN", "-32768", "unbekannt"])
def test_bad_altitude_keeps_the_position(ele):
    points, extras = run(GPX.replace("<ele>5<", f"<ele>{ele}<").encode())
    assert points[0][1:4] == (8.2, 53.1, None) and extras.skipped == 0


def test_geojson_variants():
    import json
    line = {"type": "Feature", "geometry": {"type": "LineString", "coordinates": [[8.2, 53.1]]},
            "properties": {"coordinateProperties": {"times": ["2024-05-01T10:00:00Z"]}}}
    fix = {"type": "Feature", "geometry": {"type": "Point", "coordinates": ["8.2", "53.1"]},
           "properties": {"timestamp": 1714557600, "altitude": 5}}
    for data in ({"type": "FeatureCollection", "features": [line]}, line,
                 {"type": "FeatureCollection", "metadata": "x"*2000, "features": [line]},
                 {"type": "FeatureCollection", "features": [fix]}, {"locations": [fix]},
                 [{"_type": "location", "lat": 53.1, "lon": 8.2, "tst": 1714557600}]):
        for mark in (b"", b"\xef\xbb\xbf"):
            points, extras = run(mark + json.dumps(data).encode())
            assert [(utc(p[0]), *p[1:3]) for p in points] == [("2024-05-01T10:00:00", 8.2, 53.1)], data
            assert not extras.events and not extras.skipped
    fix["properties"]["name"] = "Cafe"
    points, extras = run(json.dumps({"type": "FeatureCollection", "features": [fix]}).encode())
    assert not points and extras.events[0][7] == "Cafe"


def test_damaged_files():
    import gzip
    from app.worker import reason
    packed = gzip.compress(GPX.encode())
    for data in (GPX[:-40].encode(), packed[:-20], packed[:-8] + b"abcdefgh"):
        with pytest.raises(Exception) as e:
            run(data)
        assert reason(e.value) == "corrupt"
    s = BytesIO()
    with ZipFile(s, "w") as archive:
        archive.writestr("a.gpx", GPX[:-40])
        archive.writestr("b.gpx", GPX)
    points, extras = run(s.getvalue())
    assert len(points) == 1 and extras.skipped == 1


@pytest.mark.parametrize("when", ["0001-01-01T10:00:00Z", "1970-01-01T00:00:05Z", "2999-01-01T00:00:00Z"])
def test_impossible_times_are_skipped(when):
    data = GPX.replace("</trkseg>", f'<trkpt lat="53.2" lon="8.2"><time>{when}</time></trkpt></trkseg>')
    points, extras = run(data.encode())
    assert len(points) == 1 and extras.skipped == 1
