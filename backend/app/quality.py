"""Non-destructive streaming diagnostics, versioned and free of coordinates."""
from math import asin, cos, radians, sin, sqrt


class Quality:
    def __init__(self):
        self.previous = None
        self.counts = dict(version=1, points=0, missing_altitude=0, nonmonotonic=0,
                           gaps=0, high_speed=0, adjacent_duplicates=0)

    def add(self, stamp, lon, lat, altitude, segment):
        c = self.counts
        c["points"] += 1
        c["missing_altitude"] += altitude is None
        if self.previous is not None:
            old, x, y, old_segment = self.previous
            if old_segment == segment:
                dt = (stamp - old).total_seconds()
                c["adjacent_duplicates"] += dt == 0 and x == lon and y == lat
                if dt <= 0:
                    c["nonmonotonic"] += 1
                elif dt > 900:
                    c["gaps"] += 1
                else:
                    a = sin(radians(lat-y)/2)**2 + cos(radians(y))*cos(radians(lat))*sin(radians(lon-x)/2)**2
                    distance = 12742000 * asin(sqrt(min(1, max(0, a))))
                    # Diagnostic threshold, not a deletion/filter rule (e.g. flights).
                    c["high_speed"] += distance/dt > 100
        self.previous = (stamp, lon, lat, segment)
