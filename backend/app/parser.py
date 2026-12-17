from datetime import datetime, timedelta, timezone
from zipfile import BadZipFile, ZipFile

import ijson
from defusedxml.ElementTree import iterparse


class Rejected(ValueError):
    """Import failure with a stable reason code for the user interface."""

    def __init__(self, code):
        super().__init__(code)
        self.code = code


class Extras:
    """Collects stays, activities and the detected source next to the points."""

    def __init__(self, limit=500000):
        self.events, self.sources, self.skipped, self.limit = [], set(), 0, limit

    def add(self, *event):
        if len(self.events) >= self.limit:
            raise Rejected("too_many")
        self.events.append(event)


def stamp(when):
    if when is None or when == "":
        return None
    if str(when).isdigit():
        when = datetime.fromtimestamp(int(when)/1000, timezone.utc)
    else:
        when = datetime.fromisoformat(str(when))
    if not when.tzinfo:
        raise ValueError
    return when


def point(lat, lon, when, altitude=None, segment=0):
    lat, lon = float(lat), float(lon)
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        raise ValueError
    when = stamp(when)
    if when is None:
        raise ValueError
    altitude = None if altitude is None else float(altitude)
    if altitude is not None and not -12000 <= altitude <= 100000:
        raise ValueError
    return when, lon, lat, altitude, segment


def place(v):
    """Coordinates of a Google location object or "geo:"/"lat°, lon°" string."""
    if isinstance(v, dict):
        if "latitudeE7" in v or "latE7" in v:
            lat, lon = v.get("latitudeE7", v.get("latE7")), v.get("longitudeE7", v.get("lngE7"))
            lat, lon = (None, None) if lat is None or lon is None else (float(lat)/1e7, float(lon)/1e7)
        elif any(k in v for k in ("latLng", "LatLng", "point")):
            return place(v.get("latLng", v.get("LatLng", v.get("point"))))
        else:
            lat, lon = v.get("latitude", v.get("lat")), v.get("longitude", v.get("lng", v.get("lon")))
    elif isinstance(v, str):
        try:
            lat, lon = v.removeprefix("geo:").replace("°", "").split(",")[:2]
        except ValueError:
            return None
    else:
        return None
    try:
        lat, lon = float(lat), float(lon)
    except (TypeError, ValueError):
        return None
    return (lat, lon) if -90 <= lat <= 90 and -180 <= lon <= 180 else None


SCALARS = {"timestamp","timestampMs","time","lat","latitude","latitudeE7","latE7","lngE7",
           "longitudeE7","longitude","lng","lon","point","altitude","LatLng","latLng","startTime",
           "endTime","durationMinutesOffsetFromStartTime","startTimestamp","endTimestamp",
           "startTimestampMs","endTimestampMs","name","address","semanticType","type","activityType",
           "distanceMeters","distance","distanceInMeters","start","end","placeLocation","location"}
CHILDREN = {"location","placeLocation","topCandidate","visit","activity","placeVisit","activitySegment",
            "duration","startLocation","endLocation","start","end"}


def text(v, size):
    return str(v)[:size] if isinstance(v, (str, int, float)) and str(v).strip() else None


def semantic(item, extras):
    """Turn a Google stay or activity (old Takeout, phone or iOS export) into an event."""
    for kind, names in (("visit", ("placeVisit", "visit")), ("activity", ("activitySegment", "activity"))):
        body = next((item[n] for n in names if isinstance(item.get(n), dict)), None)
        if body is None:
            continue
        span = body.get("duration") if isinstance(body.get("duration"), dict) else {}
        try:
            first = stamp(item.get("startTime") or body.get("startTime") or span.get("startTimestamp") or span.get("startTimestampMs"))
            last = stamp(item.get("endTime") or body.get("endTime") or span.get("endTimestamp") or span.get("endTimestampMs"))
        except (TypeError, ValueError, OverflowError):
            extras.skipped += 1
            return
        top = body.get("topCandidate") if isinstance(body.get("topCandidate"), dict) else {}
        if kind == "visit":
            loc = top.get("placeLocation") or body.get("location") or body.get("placeLocation") or top.get("location")
            where = place(loc)
            if not where:
                extras.skipped += 1
                return
            info = loc if isinstance(loc, dict) else {}
            name = info.get("name") or top.get("semanticType") or info.get("semanticType") or info.get("address")
            extras.add("visit", first, last, *where, None, None, text(name, 240), None, None)
        else:
            start = place(body.get("start") or body.get("startLocation"))
            end = place(body.get("end") or body.get("endLocation"))
            if not start and not end:
                extras.skipped += 1
                return
            start = start or end
            mode = top.get("type") or body.get("activityType")
            metres = body.get("distanceMeters", body.get("distance", body.get("distanceInMeters")))
            try:
                metres = float(metres) if metres is not None and 0 <= float(metres) < 1e8 else None
            except (TypeError, ValueError):
                metres = None
            extras.add("activity", first, last, *start, *(end or (None, None)), None, text(mode, 80), metres)
        extras.sources.add("google")
        return


def parse(stream, limit, nested=False, extras=None):
    extras = extras if extras is not None else Extras()
    first = stream.read(1024).lstrip()[:2]
    stream.seek(0)
    if first == b"PK":
        if nested:
            raise Rejected("zip")
        try:
            archive = ZipFile(stream)
        except BadZipFile:
            raise Rejected("zip") from None
        with archive:
            files = archive.infolist()
            if len(files)>128 or sum(f.file_size for f in files)>limit:
                raise Rejected("zip")
            for index, f in enumerate(files):
                if f.flag_bits & 1 or f.file_size > 200 * max(1, f.compress_size):
                    raise Rejected("zip")
                if f.filename.lower().endswith((".json", ".gpx")):
                    with archive.open(f) as entry:
                        for stamp_, x, y, z, segment in parse(entry, limit, True, extras):
                            yield stamp_, x, y, z, index*10000000 + segment
    elif first.startswith(b"<"):
        extras.sources.add("gpx")
        segment = 0
        for _, el in iterparse(stream, forbid_dtd=True):
            tag = el.tag.split("}")[-1]
            if tag in ("trkseg","rte"):
                segment += 1
                el.clear()
            if tag in ("trkpt","rtept"):
                try:
                    yield point(el.get("lat"), el.get("lon"), el.findtext("{*}time"), el.findtext("{*}ele"), segment)
                except (TypeError, ValueError, OverflowError):
                    extras.skipped += 1
                el.clear()
            elif tag == "wpt":
                where = place({"lat": el.get("lat"), "lon": el.get("lon")})
                try:
                    when = stamp(el.findtext("{*}time"))
                except (TypeError, ValueError, OverflowError):
                    when = None
                if where:
                    extras.add("visit", when, when, *where, None, None, text(el.findtext("{*}name"), 240), None, None)
                else:
                    extras.skipped += 1
                el.clear()
    elif first[:1] in (b"{", b"["):
        stack, key = [], None
        for prefix, event, value in ijson.parse(stream):
            if event == "start_map":
                if len(stack) >= 64:
                    raise Rejected("format")
                stack.append({"": prefix.rsplit(".", 1)[-1]})
            elif event == "map_key":
                key = value
            elif event in ("number","string") and stack:
                if key in SCALARS:
                    stack[-1][key] = value if event == "number" or len(value) < 512 else value[:512]
            elif event == "end_map":
                item = stack.pop()
                own = item.pop("")
                if stack and own in CHILDREN:
                    stack[-1][own] = item
                semantic(item, extras)
                when = item.get("timestamp", item.get("timestampMs",item.get("time")))
                if not when and "durationMinutesOffsetFromStartTime" in item and stack and "startTime" in stack[-1]:
                    try:
                        start = datetime.fromisoformat(stack[-1]["startTime"])
                        when = (start+timedelta(minutes=float(item["durationMinutesOffsetFromStartTime"]))).isoformat()
                    except (TypeError, ValueError, OverflowError):
                        extras.skipped += 1
                        continue
                if not when or isinstance(when, dict):
                    continue
                try:
                    if "latitudeE7" in item or "latE7" in item:
                        where = place(item)
                        if not where:
                            raise ValueError
                        yield point(*where, when, item.get("altitude"))
                    elif "lat" in item or "latitude" in item:
                        yield point(item.get("lat",item.get("latitude")),
                                    item.get("lon",item.get("lng",item.get("longitude"))), when, item.get("altitude"))
                    elif any(isinstance(item.get(k), str) for k in ("point","LatLng","latLng")):
                        where = place(item)
                        if not where:
                            raise ValueError
                        yield point(*where, when)
                    else:
                        continue
                    extras.sources.add("google")
                except (TypeError, ValueError, OverflowError):
                    extras.skipped += 1
    elif not nested:
        raise Rejected("format")
