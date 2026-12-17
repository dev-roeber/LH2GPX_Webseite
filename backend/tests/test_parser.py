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
