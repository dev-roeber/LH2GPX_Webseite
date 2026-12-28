import gzip
import re
import shutil
import zlib
from datetime import datetime, timedelta, timezone
from tempfile import TemporaryFile
from xml.etree.ElementTree import ParseError
from zipfile import BadZipFile, ZipFile

import fitdecode
import ijson
from defusedxml import DefusedXmlException
from defusedxml.ElementTree import iterparse

from .dedup import plausible


class Rejected(ValueError):
    """Import failure with a stable reason code for the user interface."""

    def __init__(self, code):
        super().__init__(code)
        self.code = code


# What a damaged or truncated file raises while it is read.
BROKEN = (DefusedXmlException, ParseError, ijson.JSONError, UnicodeDecodeError, EOFError, BadZipFile,
          gzip.BadGzipFile, zlib.error)


class Extras:
    """Collects stays, activities and the detected source next to the points."""

    def __init__(self, limit=500000):
        self.events, self.sources, self.skipped, self.limit = [], set(), 0, limit

    def add(self, *event):
        if len(self.events) >= self.limit:
            raise Rejected("too_many")
        self.events.append(event)


def stamp(when, utc=False):
    """Time from ISO text, epoch milliseconds or epoch seconds. `utc`: a missing zone means UTC, as GPX defines."""
    when = "" if when is None else str(when).strip()
    if not when:
        return None
    if re.fullmatch(r"[0-9]+([.][0-9]+)?", when):
        # Below 1e11 (March 1973 in milliseconds) the number can only be seconds.
        value = float(when)
        when = datetime.fromtimestamp(value if value < 1e11 else value/1000, timezone.utc)
    else:
        when = datetime.fromisoformat(when)
    if not when.tzinfo:
        if not utc:
            raise ValueError
        when = when.replace(tzinfo=timezone.utc)
    if not plausible(when):
        raise ValueError
    return when


def height(value):
    """A missing or impossible altitude never costs the position."""
    try:
        value = float(value)
    except (TypeError, ValueError):
        return None
    return value if -12000 <= value <= 100000 else None


def point(lat, lon, when, altitude=None, segment=0, utc=False):
    lat, lon = float(lat), float(lon)
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        raise ValueError
    when = stamp(when, utc)
    if when is None:
        raise ValueError
    return when, lon, lat, height(altitude), segment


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


SCALARS = {"timestamp","timestampMs","time","tst","alt","lat","latitude","latitudeE7","latE7","lngE7",
           "longitudeE7","longitude","lng","lon","point","altitude","LatLng","latLng","startTime",
           "endTime","durationMinutesOffsetFromStartTime","startTimestamp","endTimestamp",
           "startTimestampMs","endTimestampMs","name","address","semanticType","type","activityType",
           "distanceMeters","distance","distanceInMeters","start","end","placeLocation","location"}
CHILDREN = {"location","placeLocation","topCandidate","visit","activity","placeVisit","activitySegment",
            "duration","startLocation","endLocation","start","end"}


FILES = (".json", ".gpx", ".kml", ".tcx", ".fit", ".geojson", ".gz")
SEMI = 180 / 2**31


def fit(stream, extras):
    """Garmin/Wahoo/Coros FIT activity: record messages with position in semicircles."""
    extras.sources.add("gpx")
    segment = 0
    try:
        with fitdecode.FitReader(stream, check_crc=fitdecode.CrcCheck.DISABLED,
                                 error_handling=fitdecode.ErrorHandling.IGNORE) as reader:
            for frame in reader:
                if frame.frame_type != fitdecode.FIT_FRAME_DATA:
                    continue
                if frame.name == "lap":
                    segment += 1
                elif frame.name == "record":
                    lat = frame.get_value("position_lat", fallback=None)
                    lon = frame.get_value("position_long", fallback=None)
                    when = frame.get_value("timestamp", fallback=None)
                    if lat is None or lon is None or not isinstance(when, datetime):
                        continue
                    when = when if when.tzinfo else when.replace(tzinfo=timezone.utc)
                    alt = frame.get_value("enhanced_altitude", fallback=None)
                    alt = frame.get_value("altitude", fallback=None) if alt is None else alt
                    try:
                        yield point(lat*SEMI, lon*SEMI, when.isoformat(), alt, segment)
                    except (TypeError, ValueError, OverflowError):
                        extras.skipped += 1
    except fitdecode.FitError:
        raise Rejected("corrupt") from None


def geojson(stream, limit, extras, items):
    """GeoJSON features. Lines need times: properties.coordTimes / times / coordinateProperties.times
    (one per point, as written by togeojson and many apps) or a 4th coordinate as epoch seconds.
    A nameless point with `timestamp` is a measurement (Dawarich, Overland), any other point a stay."""
    extras.sources.add("gpx")
    segment = 0
    with TemporaryFile() as copy:
        shutil.copyfileobj(stream, copy)
        if copy.tell() > limit:
            raise Rejected("zip")
        copy.seek(0)
        for feature in ijson.items(copy, items, use_float=True):
            if not isinstance(feature, dict):
                extras.skipped += 1
                continue
            geometry, props = feature.get("geometry") or {}, feature.get("properties") or {}
            kind, coords = geometry.get("type"), geometry.get("coordinates") or []
            nested = props.get("coordinateProperties")
            times = props.get("coordTimes", props.get("times", nested.get("times") if isinstance(nested, dict) else None))
            when = props.get("time", props.get("timestamp", props.get("date")))
            if kind == "Point" and props.get("timestamp") and not props.get("name"):
                try:
                    yield point(coords[1], coords[0], when, coords[2] if len(coords) > 2 else props.get("altitude"), utc=True)
                except (TypeError, ValueError, OverflowError, IndexError):
                    extras.skipped += 1
                continue
            if kind == "Point":
                try:
                    where = place({"lat": coords[1], "lon": coords[0]})
                    first_ = stamp(when, True)
                except (TypeError, ValueError, OverflowError, IndexError):
                    where = None
                if where:
                    extras.add("visit", first_, first_, *where, None, None, text(props.get("name"), 240), None, None)
                else:
                    extras.skipped += 1
                continue
            lines = [coords] if kind == "LineString" else coords if kind == "MultiLineString" else []
            times = [times] if times and kind == "LineString" else times or []
            for n, line in enumerate(lines):
                segment += 1
                stamps = times[n] if n < len(times) and isinstance(times[n], list) else []
                for i, c in enumerate(line):
                    try:
                        t = stamps[i] if i < len(stamps) else datetime.fromtimestamp(float(c[3]), timezone.utc).isoformat()
                        yield point(c[1], c[0], t, c[2] if len(c) > 2 else None, segment, True)
                    except (TypeError, ValueError, OverflowError, IndexError):
                        extras.skipped += 1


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


def features(head):
    """Where a GeoJSON file keeps its features (ijson prefix), None for other JSON."""
    if b'"FeatureCollection"' in head:
        return "features.item"
    if re.match(rb'[^{]*{\s*"type"\s*:\s*"Feature"', head):
        return ""
    if re.match(rb'[^{]*{\s*"locations"\s*:\s*\[\s*{', head) and b'"Feature"' in head:
        return "locations.item"  # Overland
    return None


def parse(stream, limit, nested=False, extras=None):
    extras = extras if extras is not None else Extras()
    head = stream.read(1024)
    # Windows programs often write a byte order mark. The XML reader knows it, the JSON reader does not.
    bom = 3 if head.startswith(b"\xef\xbb\xbf") else 0
    first = head[bom:].lstrip()[:2]
    if head[:2] in (b"\xff\xfe", b"\xfe\xff") and b"<" in head[2:4]:
        first = b"<"
    stream.seek(0)
    if first == b"PK":
        if nested:
            raise Rejected("zip")
        try:
            archive = ZipFile(stream)
        except BadZipFile:
            raise Rejected("zip") from None
        with archive:
            # Only files we read count: Apple Health's huge export.xml is skipped, not rejected.
            files = [f for f in archive.infolist() if f.filename.lower().endswith(FILES)]
            # Strava and Apple Health exports hold thousands of small files.
            if len(files)>20000 or sum(f.file_size for f in files)>limit:
                raise Rejected("zip")
            for index, f in enumerate(files):
                if f.flag_bits & 1 or f.file_size > 200 * max(1, f.compress_size):
                    raise Rejected("zip")
                try:
                    with archive.open(f) as entry:
                        for stamp_, x, y, z, segment in parse(entry, limit, True, extras):
                            # 20000 files x 100000 segments stays below the int4 limit of segment_no.
                            yield stamp_, x, y, z, index*100000 + min(segment, 99999)
                except (*BROKEN, Rejected) as error:
                    # One damaged file must not cost the thousands around it.
                    if len(files) == 1 or isinstance(error, Rejected) and error.code != "corrupt":
                        raise
                    extras.skipped += 1
    elif head[:2] == b"\x1f\x8b":
        # Single gzip member (Strava: *.gpx.gz, *.tcx.gz, *.fit.gz). Size-capped against bombs.
        with TemporaryFile() as plain:
            with gzip.GzipFile(fileobj=stream) as packed:
                copied = 0
                while chunk := packed.read(1 << 20):
                    copied += len(chunk)
                    if copied > limit:
                        raise Rejected("zip")
                    plain.write(chunk)
            plain.seek(0)
            yield from parse(plain, limit, nested, extras)
    elif head[8:12] == b".FIT":
        yield from fit(stream, extras)
    elif first.startswith(b"<"):
        extras.sources.add("gpx")
        segment = 0
        for _, el in iterparse(stream, forbid_dtd=True):
            space, _, tag = el.tag.rpartition("}")
            if tag in ("trkseg","rte") or (tag == "Track" and "garmin" in space):
                segment += 1
                el.clear()
            if tag == "Trackpoint":
                # TCX (Garmin, Strava, Polar): Time, Position/LatitudeDegrees, AltitudeMeters
                lat, lon = el.findtext("{*}Position/{*}LatitudeDegrees"), el.findtext("{*}Position/{*}LongitudeDegrees")
                if lat is not None and lon is not None:
                    try:
                        yield point(lat, lon, el.findtext("{*}Time"), el.findtext("{*}AltitudeMeters"), segment, True)
                    except (TypeError, ValueError, OverflowError):
                        extras.skipped += 1
                el.clear()
            elif tag == "Track" and "kml/ext" in space:
                # KML gx:Track (old Google "Location History.kml", many trackers): when + gx:coord "lon lat alt"
                segment += 1
                kml_when = [w.text for w in el.findall("{*}when")]
                kml_coords = [c.text for c in el.findall("{http://www.google.com/kml/ext/2.2}coord")]
                for when, coord in zip(kml_when, kml_coords, strict=False):
                    try:
                        lon, lat, *alt = (coord or "").split()
                        yield point(lat, lon, when, alt[0] if alt else None, segment, True)
                    except (TypeError, ValueError, OverflowError):
                        extras.skipped += 1
                extras.skipped += abs(len(kml_when)-len(kml_coords))
                el.clear()
            elif tag == "Placemark" and "kml" in space.lower():
                # KML point with time = stay (Google My Maps, Komoot, Apple-Exporte)
                coords = el.findtext("{*}Point/{*}coordinates")
                when = el.findtext("{*}TimeStamp/{*}when") or el.findtext("{*}TimeSpan/{*}begin")
                end = el.findtext("{*}TimeSpan/{*}end") or when
                if coords:
                    try:
                        lon, lat, *_ = coords.strip().split(",")
                        where = place({"lat": lat, "lon": lon})
                        first_, last_ = stamp(when, True), stamp(end, True)
                    except (TypeError, ValueError, OverflowError):
                        where = None
                    if where:
                        extras.add("visit", first_, last_, *where, None, None, text(el.findtext("{*}name"), 240), None, None)
                    else:
                        extras.skipped += 1
                el.clear()
            if tag in ("trkpt","rtept"):
                try:
                    yield point(el.get("lat"), el.get("lon"), el.findtext("{*}time"), el.findtext("{*}ele"), segment, True)
                except (TypeError, ValueError, OverflowError):
                    extras.skipped += 1
                el.clear()
            elif tag == "wpt":
                where = place({"lat": el.get("lat"), "lon": el.get("lon")})
                try:
                    when = stamp(el.findtext("{*}time"), True)
                except (TypeError, ValueError, OverflowError):
                    when = None
                if where:
                    extras.add("visit", when, when, *where, None, None, text(el.findtext("{*}name"), 240), None, None)
                else:
                    extras.skipped += 1
                el.clear()
    elif first[:1] == b"{" and (items := features(head)) is not None:
        stream.seek(bom)
        yield from geojson(stream, limit, extras, items)
    elif first[:1] in (b"{", b"["):
        stream.seek(bom)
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
                when = item.get("timestamp", item.get("timestampMs", item.get("time", item.get("tst"))))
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
                                    item.get("lon",item.get("lng",item.get("longitude"))), when, item.get("altitude", item.get("alt")))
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
