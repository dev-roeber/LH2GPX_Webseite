"""Lays recorded ways onto the roads of OpenStreetMap. Runs inside the Valhalla image without any network and answers
on a Unix socket that the API mounts read-only (app/roads.py). Only the standard library and Valhalla's own bindings.

GET /       -> {"net": id of the road network}
POST /match {"mode": walk|bike|car, "points": [[lat, lon, ms], ...]}
            -> {"legs": [[ok, [[lat, lon, ms], ...]], ...]}, one per pair of neighbouring points

A leg is only laid onto the road if that is believable: both ends close to it, no big detour, no impossible speed.
All others stay straight. Sparse recordings leave minutes between two points; the road in between is then the most
likely one, not a measured one."""
import json
import os
import signal
import socketserver
import sys
from http.server import BaseHTTPRequestHandler
from math import cos, hypot, radians

COSTING = {"walk": "pedestrian", "bike": "bicycle", "car": "auto"}
WORKERS = 3
# farthest from the road in m, detour (factor and extra m), km/h
LIMITS = {"walk": (30, 1.5, 60, 15), "bike": (40, 1.6, 100, 60), "car": (60, 1.7, 200, 210)}
WANTED = ["shape", "edge.begin_shape_index", "edge.end_shape_index", "matched.point", "matched.type", "matched.edge_index",
          "matched.distance_from_trace_point", "matched.begin_route_discontinuity", "matched.end_route_discontinuity"]


def decode(text):
    """Valhalla's polyline with six decimals."""
    out, value, i = [], [0, 0], 0
    while i < len(text):
        for k in (0, 1):
            bits = shift = 0
            while True:
                x = ord(text[i])-63
                i += 1
                bits |= (x & 31) << shift
                shift += 5
                if x < 32:
                    break
            value[k] += ~(bits >> 1) if bits & 1 else bits >> 1
        out.append((value[0]/1e6, value[1]/1e6))
    return out


def plane(lat):
    """Metres around a latitude; exact enough within one leg."""
    fx = 111320*cos(radians(lat))
    return lambda a, b: ((b[1]-a[1])*fx, (b[0]-a[0])*110574)


def metres(a, b):
    return hypot(*plane((a[0]+b[0])/2)(a, b))


def locate(shape, low, high, p):
    """Position of p on the line between two of its vertices, as vertex number plus fraction."""
    offset, best, where = plane(p[0]), None, float(low)
    for i in range(low, high):
        x, y = offset(shape[i], p)
        dx, dy = offset(shape[i], shape[i+1])
        size = dx*dx+dy*dy
        f = min(1, max(0, (x*dx+y*dy)/size)) if size else 0
        d = hypot(x-f*dx, y-f*dy)
        if best is None or d < best:
            best, where = d, i+f
    return where


def simplify(line, tolerance=2):
    """Douglas-Peucker without recursion; the ends stay."""
    keep, todo, offset = {0, len(line)-1}, [(0, len(line)-1)], plane(line[0][0])
    while todo:
        a, b = todo.pop()
        dx, dy = offset(line[a], line[b])
        size, far, at = dx*dx+dy*dy, tolerance, None
        for i in range(a+1, b):
            x, y = offset(line[a], line[i])
            f = min(1, max(0, (x*dx+y*dy)/size)) if size else 0
            d = hypot(x-f*dx, y-f*dy)
            if d > far:
                far, at = d, i
        if at is not None:
            keep.add(at)
            todo += [(a, at), (at, b)]
    return [line[i] for i in sorted(keep)]


def legs(mode, points, reply):
    far, factor, extra, fastest = LIMITS[mode]
    shape, edges = decode(reply["shape"]), reply["edges"]
    spots = []
    for p, m in zip(points, reply["matched_points"], strict=True):
        edge = m.get("edge_index")
        if m["type"] == "unmatched" or edge is None or edge >= len(edges) or m.get("distance_from_trace_point", 0) > far:
            spots.append((None, (p[0], p[1])))
            continue
        spot = (m["lat"], m["lon"])
        spots.append((locate(shape, edges[edge]["begin_shape_index"], edges[edge]["end_shape_index"], spot), spot))
    out = []
    for i in range(len(points)-1):
        (at, a), (to, b) = spots[i], spots[i+1]
        t0, t1 = points[i][2], points[i+1][2]
        ok, line = at is not None and to is not None, [a, b]
        if ok and (reply["matched_points"][i].get("begin_route_discontinuity") or reply["matched_points"][i+1].get("end_route_discontinuity")):
            ok = False
        if ok and to > at:
            line = simplify([a, *shape[int(at)+1:int(to)+(to > int(to))], b])
        parts = [metres(p, q) for p, q in zip(line, line[1:])]
        total, straight = sum(parts), metres(points[i], points[i+1])
        if ok and (total > straight*factor+extra or total > fastest/3600*max(1, t1-t0)):
            ok, line, parts, total = False, [a, b], [0], 0
        done, timed = 0, [[*a, t0]]
        for q, part in zip(line[1:-1], parts):
            done += part
            timed.append([q[0], q[1], round(t0+(t1-t0)*done/total) if total else t0])
        out.append([ok, timed+[[*b, t1]]])
    return out


def straight(points):
    return [[False, [a, b]] for a, b in zip(points, points[1:])]


def match(actor, mode, points):
    far = LIMITS[mode][0]
    try:
        reply = json.loads(actor.trace_attributes(json.dumps(dict(
            shape=[dict(lat=p[0], lon=p[1], time=p[2]/1000) for p in points], costing=COSTING[mode], shape_match="map_snap",
            trace_options=dict(search_radius=far, gps_accuracy=15), filters=dict(action="include", attributes=WANTED)))))
        return legs(mode, points, reply)
    except RuntimeError:  # no road nearby, or a country without a road network
        pass
    except (ValueError, KeyError, IndexError) as error:  # an answer nobody expected must not come back every minute
        print("unexpected answer:", type(error).__name__, file=sys.stderr, flush=True)
    return straight(points)


class Handler(BaseHTTPRequestHandler):
    actor = net = None
    timeout = 30

    def address_string(self):
        return "-"

    def log_message(self, *args):  # never a request in the log
        pass

    def answer(self, code, data):
        body = json.dumps(data, separators=(",", ":")).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        self.answer(200, {"net": self.net})

    def do_POST(self):
        try:
            data = json.loads(self.rfile.read(min(int(self.headers["Content-Length"]), 4_000_000)))
            if data["mode"] not in COSTING or not 2 <= len(data["points"]) <= 16000:
                raise ValueError
        except (ValueError, KeyError, TypeError):
            return self.answer(422, {})
        self.answer(200, {"legs": match(self.actor, data["mode"], data["points"])})


def main(config, path):
    """Three processes on one socket. Each keeps the roads it has already read, which is most of the work."""
    import valhalla  # only exists in the Valhalla image

    Handler.net = json.load(open(config))["net"]
    if os.path.exists(path):
        os.unlink(path)
    with socketserver.UnixStreamServer(path, Handler) as server:
        for _ in range(WORKERS):
            if os.fork() == 0:
                Handler.actor = valhalla.Actor(config)
                server.serve_forever()
        signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))  # the first process of a container ignores it otherwise
        os.wait()  # one is gone: end them all, systemd starts anew
        sys.exit(1)


if __name__ == "__main__":
    main(*sys.argv[1:])
