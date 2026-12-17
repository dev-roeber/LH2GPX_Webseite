from io import BytesIO
from PIL import Image
from app.terrain import terrain, Tile


def test_dem():
    img = Image.new("RGB",(256,256),(128,50,0))
    img.paste((128,150,0),(128,0,256,256))
    data = BytesIO()
    img.save(data,format="PNG")
    out = terrain(data.getvalue(),Tile(x=0,y=0,z=0,consent=True))
    assert out["metres"][0][0]==50
    assert len(out["contours"])==31
    assert out["contours"][0][0]==100
    assert out["corners"][0][0]<0<out["corners"][1][0]
