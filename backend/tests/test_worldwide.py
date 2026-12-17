import json
from pathlib import Path

import pytest


@pytest.fixture
def runner(tmp_path,monkeypatch):
    monkeypatch.syspath_prepend(str(Path(__file__).resolve().parents[1]/"tools"))
    import worldwide
    monkeypatch.chdir(tmp_path)
    monkeypatch.setattr(worldwide,"root",tmp_path)
    monkeypatch.setattr(worldwide,"check",lambda:None)
    return worldwide


def test_resume_preserves_verified_tiles(runner):
    first = [52,10,3,"md5","key",30]
    second = [-34,151,1,"md5","key",90]
    tiles = {(52,10):first,(-34,151):second}
    Path("installed.jsonl").write_text(json.dumps(["52_10.tif",30,3,"a"*64]))
    Path("52_10.tif").write_bytes(b"abc")
    assert runner.verify(tiles)==[second]
    Path("-34_151.tif").write_bytes(b"x")
    with pytest.raises(RuntimeError,match="verification"):
        runner.verify(tiles)
    with open("installed.jsonl","a") as out:
        print("\n"+json.dumps(["-34_151.tif",90,1,"b"*64]),file=out)
    assert runner.verify(tiles)==[]
    Path("52_10.tif").write_bytes(b"ab")
    with pytest.raises(RuntimeError,match="verification"):
        runner.verify(tiles)


def test_refuse_changed_catalogue(runner):
    for res in (30,90):
        Path(f"glo{res}.json").write_text("[]")
    with pytest.raises(RuntimeError,match="Inventory changed"):
        runner.inventory()
