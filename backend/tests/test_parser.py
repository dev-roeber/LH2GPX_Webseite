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
    assert list(parse(s,1000))[0][1:] == (2,1)
    s.seek(0)
    with pytest.raises(ValueError):
        list(parse(s,1))
    with pytest.raises(DTDForbidden):
        list(parse(BytesIO(b'<!DOCTYPE gpx><gpx/>'),1000))
