"""Versioned, non-destructive GPS diagnostics shared by import and track views."""
from math import asin, cos, radians, sin, sqrt


def distance(x, y, lon, lat):
    a = sin(radians(lat-y)/2)**2 + cos(radians(y))*cos(radians(lat))*sin(radians(lon-x)/2)**2
    return 12742000 * asin(sqrt(min(1, max(0, a))))


class Quality:
    def __init__(self):
        self.previous = None
        self.speed = None
        self.idle = 0
        self.counts = dict(version=2, points=0, missing_altitude=0, nonmonotonic=0,
                           gaps=0, high_speed=0, adjacent_duplicates=0, high_acceleration=0,
                           accuracy_known=0, low_accuracy=0, stationary_seconds=0, visits=0,
                           activity_seconds=dict(still=0, slow=0, medium=0, fast=0))

    def add(self, stamp, lon, lat, altitude, segment, accuracy=None):
        c = self.counts
        flags = []
        def mark(name):
            c[name] += 1
            flags.append(name)
        c["points"] += 1
        if altitude is None:
            mark("missing_altitude")
        if accuracy is not None:
            c["accuracy_known"] += 1
            if accuracy > 50:
                mark("low_accuracy")
        valid = False
        if self.previous is not None:
            old, x, y, old_segment = self.previous
            if old_segment == segment:
                dt = (stamp - old).total_seconds()
                if dt == 0 and x == lon and y == lat:
                    mark("adjacent_duplicates")
                if dt <= 0:
                    mark("nonmonotonic")
                elif dt > 900:
                    mark("gaps")
                else:
                    speed = distance(x,y,lon,lat)/dt
                    if speed > 100:
                        mark("high_speed")
                    else:
                        valid = True
                        if self.speed is not None and abs(speed-self.speed)/dt > 6:
                            mark("high_acceleration")
                        self.speed = speed
                        mode = "still" if speed <= .4 else "slow" if speed <= 2 else "medium" if speed <= 8 else "fast"
                        c["activity_seconds"][mode] += dt
                        if mode == "still":
                            c["stationary_seconds"] += dt
                            if self.idle < 300 <= self.idle+dt:
                                c["visits"] += 1
                            self.idle += dt
                        else:
                            self.idle = 0
        if not valid:
            self.speed = None
            self.idle = 0
        self.previous = (stamp, lon, lat, segment)
        return flags


def track_quality(rows, allow_smoothing):
    """Rows already privacy-filtered and split by the server's canonical legs."""
    q = Quality()
    groups = []
    for reason, lat, lon, stamp, altitude, estimate, source, accuracy in rows:
        if reason or not groups:
            groups.append([])
        flags = q.add(stamp, lon, lat, altitude, len(groups), accuracy)
        if reason in ("gap", "jump"):
            flags.append(reason)
            q.counts["gaps" if reason=="gap" else "high_speed"] += 1
        groups[-1].append(dict(original=[lat,lon,int(stamp.timestamp()*1000),altitude],
                               derived=[lat,lon,int(stamp.timestamp()*1000),altitude if altitude is not None else estimate],
                               elevation_source=source, accuracy=accuracy, flags=flags))
    if allow_smoothing:
        for group in groups:
            for a,b,c in zip(group,group[1:],group[2:]):
                y,x,_,_ = b["original"]
                ay,ax,_,_ = a["original"]
                cy,cx,_,_ = c["original"]
                if abs(ax-x)>180 or abs(cx-x)>180 or b["flags"] or a["flags"] or c["flags"]:
                    continue
                lon,lat = (ax+2*x+cx)/4,(ay+2*y+cy)/4
                if distance(x,y,lon,lat)<=10:
                    b["derived"][:2] = [lat,lon]
    return dict(summary=q.counts, groups=groups, smoothing=allow_smoothing,
                road_matching=False)
