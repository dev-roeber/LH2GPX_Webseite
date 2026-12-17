from PIL import Image,TiffImagePlugin
import pytest
from app.elevation import sample,batch


def test_surface(tmp_path,monkeypatch):
    monkeypatch.setenv("WEB1_DEM",str(tmp_path))
    img = Image.new("F",(2,2))
    img.putdata([-1,1,1,3])
    tags = TiffImagePlugin.ImageFileDirectory_v2()
    tags[33550] = (1/3600,1/3600,0.)
    tags[33922] = (0.,0.,0.,10.,53.,0.)
    img.save(tmp_path/"52_10.tif",tiffinfo=tags)
    assert sample(53,10)==(-1,"GLO-30")
    assert sample(53-1/7200,10+1/7200)==(1,"GLO-30")
    assert sample(53,10,0)==(None,None)
    assert sample(53,10,-10)==(None,None)
    assert batch([[1,2]])==[(None,None)]
    with pytest.raises(ValueError):
        batch([[0,0]]*2049)
