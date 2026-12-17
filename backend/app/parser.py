from datetime import datetime, timezone
from zipfile import ZipFile

import ijson
from defusedxml.ElementTree import iterparse


def point(lat, lon, when, altitude=None, segment=0):
    lat, lon = float(lat), float(lon)
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        raise ValueError
    if str(when).isdigit():
        when = datetime.fromtimestamp(int(when)/1000, timezone.utc)
    else:
        when = datetime.fromisoformat(str(when))
    if not when.tzinfo:
        raise ValueError
    altitude = None if altitude is None else float(altitude)
    if altitude is not None and not -12000 <= altitude <= 100000:
        raise ValueError
    return when, lon, lat, altitude, segment


def parse(stream, limit, nested=False):
    first = stream.read(1024).lstrip()[:2]
    stream.seek(0)
    if first == b"PK":
        if nested:
            raise ValueError
        with ZipFile(stream) as archive:
            files = archive.infolist()
            if len(files)>128 or sum(f.file_size for f in files)>limit:
                raise ValueError
            for index, f in enumerate(files):
                if f.flag_bits & 1 or f.file_size > 200 * max(1, f.compress_size):
                    raise ValueError
                if f.filename.lower().endswith((".json", ".gpx")):
                    with archive.open(f) as entry:
                        for stamp, x, y, z, segment in parse(entry, limit, True):
                            yield stamp, x, y, z, index*10000000 + segment
    elif first.startswith(b"<"):
        segment = 0
        for _, el in iterparse(stream, forbid_dtd=True):
            tag = el.tag.split("}")[-1]
            if tag in ("trkseg","rte"):
                segment += 1
                el.clear()
            if tag in ("trkpt","rtept","wpt"):
                yield point(el.get("lat"), el.get("lon"), el.findtext("{*}time"), el.findtext("{*}ele"), segment)
                el.clear()
    else:
        stack = []
        for _, event, value in ijson.parse(stream):
            if event == "start_map":
                if len(stack) >= 64:
                    raise ValueError
                stack.append({})
            elif event == "map_key":
                key = value
            elif event in ("number","string") and stack:
                if key in ("timestamp","timestampMs","time","lat","latitude","latitudeE7",
                           "longitudeE7","longitude","lng","lon","point","altitude","LatLng","latLng","startTime","durationMinutesOffsetFromStartTime"):
                    stack[-1][key] = value
            elif event == "end_map":
                item = stack.pop()
                when = item.get("timestamp", item.get("timestampMs",item.get("time")))
                if not when and "durationMinutesOffsetFromStartTime" in item and stack and "startTime" in stack[-1]:
                    from datetime import timedelta
                    start = datetime.fromisoformat(stack[-1]["startTime"])
                    when = (start+timedelta(minutes=float(item["durationMinutesOffsetFromStartTime"]))).isoformat()
                if not when:
                    continue
                if "latitudeE7" in item:
                    yield point(item["latitudeE7"]/1e7, item["longitudeE7"]/1e7, when, item.get("altitude"))
                elif "lat" in item or "latitude" in item:
                    yield point(item.get("lat",item.get("latitude")),
                                item.get("lon",item.get("lng",item.get("longitude"))), when, item.get("altitude"))
                elif any(k in item for k in ("point","LatLng","latLng")):
                    lat, lon = item.get("point",item.get("LatLng",item.get("latLng"))).removeprefix("geo:").replace("°","").split(",")
                    yield point(lat, lon, when)
