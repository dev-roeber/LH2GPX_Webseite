"""Offline sampling of Copernicus GLO-30 PixelIsPoint tiles."""
from array import array
from functools import lru_cache
from math import floor, isfinite
from os import getenv
from pathlib import Path
from threading import Lock

from PIL import Image

_cache_lock = Lock()


@lru_cache(maxsize=2)
def _load_raster(path):
    with Image.open(path,formats=["TIFF"]) as img:
        if img.mode!="F" or max(img.size)>3600:
            raise ValueError("Invalid raster")
        dx,dy,_ = img.tag_v2[33550]
        _,_,_,west,north,_ = img.tag_v2[33922]
        if not (dx>0 and dy>0):
            raise ValueError("Grid")
        width,height = img.size
        pixels = array("f")
        pixels.frombytes(img.tobytes())
        return pixels,width,height,west,north,dx,dy


def raster(path):
    with _cache_lock:
        return _load_raster(path)


def sample(lat,lon,original=None):
    if original is not None:
        return None,None
    root = getenv("WEB1_DEM")
    if not root or not (-90<lat<=90 and -180<=lon<180):
        return None,None
    south = floor(lat) if lat!=floor(lat) else int(lat)-1
    path = Path(root)/f"{south}_{floor(lon)}.tif"
    if not path.is_file():
        return None,None
    pixels,width,height,west,north,dx,dy = raster(path)
    x,y = (lon-west)/dx,(north-lat)/dy
    i,j = floor(x),floor(y)
    if i<0 or j<0 or x>width-1 or y>height-1:
        return None,None
    u,v = x-i,y-j
    result = 0
    for a,b,w in [(0,0,(1-u)*(1-v)),(1,0,u*(1-v)),(0,1,(1-u)*v),(1,1,u*v)]:
        if not w:
            continue
        value = pixels[(j+b)*width+(i+a)]
        if not isfinite(value) or not -500<=value<=9000:
            return None,None
        result += value*w
    return round(result,1),("GLO-30" if dy<0.0005 else "GLO-90")


def batch(points):
    if not isinstance(points,list) or not 1<=len(points)<=2048:
        raise ValueError
    tiles = set()
    for p in points:
        if not isinstance(p,list) or len(p)!=2 or not all(type(x) in (float,int) for x in p):
            raise ValueError
        lat,lon = p
        if not (-90<=lat<=90 and -180<=lon<=180):
            raise ValueError
        tiles.add((floor(lat),floor(lon)))
    if len(tiles)>2:
        raise ValueError
    return [sample(*p) for p in points]
