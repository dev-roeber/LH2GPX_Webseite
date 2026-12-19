from datetime import datetime,timezone
from io import BytesIO

from PIL import Image

from app.render import render,photo


def test_output():
    rows = [(1.,2.,datetime.now(timezone.utc),0.,"start","GLO-30")]
    for fmt,signature in {"gpx":b"<gpx","kml":b"<kml","png":b"\x89PNG","pdf":b"%PDF","csv":b"segment","geojson":b"{","mp4":b"ftyp"}.items():
        assert signature in render(rows,fmt)[:24]
    data = BytesIO()
    exif = Image.Exif()
    exif[270]="PRIVATE"
    Image.new("RGB",(4,3)).save(data,format="JPEG",exif=exif)
    assert b"PRIVATE" not in photo(data.getvalue())
    # Standard 12 MP iPhone photo (4032x3024 = 12,192,768 px) must be accepted and resized to <=1600px.
    big = BytesIO()
    Image.new("RGB",(4032,3024)).save(big,format="JPEG")
    resized = Image.open(BytesIO(photo(big.getvalue())))
    assert max(resized.size) == 1600
