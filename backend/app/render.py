import asyncio
import csv
import io
import json
import subprocess
from tempfile import TemporaryDirectory
from weakref import WeakKeyDictionary

from PIL import Image,ImageDraw,ImageOps

FORMATS = {"gpx","csv","geojson","kml","pdf","png","mp4"}
MAX_JPEG_PIXELS = 50_000_000
MAX_PNG_PIXELS = 16_000_000
_PHOTO_SEMS: WeakKeyDictionary = WeakKeyDictionary()


def photo_semaphore():
    """Shared per-loop semaphore across web & sync photo uploads to keep peak RAM inside 512 MiB."""
    loop = asyncio.get_running_loop()
    sem = _PHOTO_SEMS.get(loop)
    if sem is None:
        sem = asyncio.Semaphore(1)
        _PHOTO_SEMS[loop] = sem
    return sem


def photo(data):
    with Image.open(io.BytesIO(data),formats=["JPEG","PNG"]) as img:
        limit = MAX_JPEG_PIXELS if img.format == "JPEG" else MAX_PNG_PIXELS
        if img.width*img.height > limit:
            raise ValueError
        if img.format == "JPEG":
            img.draft("RGB", (3200, 3200))
        img.thumbnail((1600,1600))
        pixels = ImageOps.exif_transpose(img).convert("RGB")
        out = io.BytesIO()
        pixels.save(out,format="JPEG",quality=88)
        return out.getvalue()


def render(rows,fmt):
    if not rows or len(rows)>50000:
        raise ValueError
    groups = []
    for x,y,t,h,reason,src in rows:
        if not groups or reason:
            groups.append([])
        groups[-1].append((x,y,t.isoformat(),h,src))
    if fmt=="csv":
        out = io.StringIO()
        writer = csv.writer(out)
        writer.writerow(["segment","longitude","latitude","time","height_m","model"])
        for i,group in enumerate(groups):
            writer.writerows((i,*p) for p in group)
        return out.getvalue().encode()
    if fmt=="geojson":
        return json.dumps(dict(type="FeatureCollection",features=[
            dict(type="Feature",properties=dict(segment=i,time=t,height=h,model=src),
                 geometry=dict(type="Point",coordinates=[x,y]))
            for i,g in enumerate(groups) for x,y,t,h,src in g])).encode()
    if fmt=="gpx":
        text = '<gpx version="1.1" creator="LH2GPX" xmlns="http://www.topografix.com/GPX/1/1"><trk>'
        for group in groups:
            text += "<trkseg>"
            for x,y,t,h,src in group:
                ele = f"<ele>{h}</ele>" if h is not None else ""
                note = f"<desc>Copernicus DEM {src}</desc>" if src else ""
                text += f'<trkpt lat="{y}" lon="{x}">{ele}<time>{t}</time>{note}</trkpt>'
            text += "</trkseg>"
        return (text+"</trk></gpx>").encode()
    if fmt=="kml":
        text = '<kml xmlns="http://www.opengis.net/kml/2.2"><Document>'
        for g in groups:
            tag = "Point" if len(g)==1 else "LineString"
            coords = " ".join(f"{x},{y}" + (f",{h}" if h is not None else "") for x,y,_,h,_ in g)
            text += f"<Placemark><{tag}><coordinates>{coords}</coordinates></{tag}></Placemark>"
        return (text+"</Document></kml>").encode()
    xs,ys = [p[0] for p in rows],[p[1] for p in rows]
    left,top = min(xs),max(ys)
    scale = min(880/max(max(xs)-left,1e-8),440/max(top-min(ys),1e-8))
    def frame(progress):
        img = Image.new("RGB",(960,540),"#13241c")
        draw = ImageDraw.Draw(img)
        draw.text((40,16),"LH2GPX",fill="#80ecb3")
        remaining = progress
        for g in groups:
            pts = [(40+(x-left)*scale,60+(top-y)*scale) for x,y,*_ in g[:remaining]]
            if len(pts)>1:
                draw.line(pts,fill="#80ecb3",width=4)
            if pts:
                draw.circle(pts[-1],5,fill="white")
            remaining -= len(pts)
            if remaining<=0:
                break
        return img
    if fmt=="mp4":
        from imageio_ffmpeg import get_ffmpeg_exe
        with TemporaryDirectory() as d:
            filename = d+"/track.mp4"
            subprocess.run([get_ffmpeg_exe(),"-loglevel","error","-f","rawvideo","-pix_fmt","rgb24",
                           "-s","960x540","-r","12","-i","-","-threads","1","-c:v","libx264",
                           "-pix_fmt","yuv420p",filename],
                           input=b"".join(frame(max(1,len(rows)*i//48)).tobytes() for i in range(1,49)),
                           timeout=90,check=True,stderr=subprocess.DEVNULL)
            with open(filename,"rb") as f:
                return f.read()
    out = io.BytesIO()
    frame(len(rows)).save(out,format=fmt.upper())
    return out.getvalue()
