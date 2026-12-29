#!/usr/bin/env python3
"""Regenradar für Europa: holt das OPERA-Komposit (EUMETNET, frei, CC BY 4.0) und legt es als kleine Kacheln für dist/radar.js ab.

Aufruf: radar.py ZIEL    (alle fünf Minuten durch lh2gpx-web1-radar.timer)
  ZIEL/index.json        {"times": [Minuten seit 1970, …]}, zuletzt geschrieben
  ZIEL/<Minuten>/map     ein Zeichen je Kachel, zeilenweise: "-" kein Radar, "0" trocken, "1" eigenes Bild
  ZIEL/<Minuten>/<n>.png Kachel n, 160 × 160 Pixel zu 1600 m in Web-Mercator
  ZIEL/<Minuten>/eu.png  ganz Europa, 8000 m je Pixel
Bilder: 4 Bit Grau, 0 trocken, 1 bis 14 Regenstufe des DWD, 15 kein Radar. Nur Standardbibliothek, damit nichts zu pflegen ist.
"""
import json, math, os, re, shutil, struct, sys, time, urllib.request, zlib
from array import array
from pathlib import Path

HOST = 'https://s3.r1.cloud.eumetsat.int/openradar-24h/'
KEEP, STEP = 190, 5  # Minuten
# Gleiche Zahlen in dist/radar.js (EU).
LEFT, TOP, PX, SIZE, COLS, ROWS = -4096000, 11264000, 1600, 160, 38, 30
WIDE, WCOLS, WROWS = 8000, COLS * SIZE // 5, ROWS * SIZE // 5
STEPS = [.1, .2, .4, 1, 2, 3, 5, 7.5, 10, 15, 30, 45, 75, 100]  # mm/h
A, F = 6378137.0, 1 / 298.257223563
E = math.sqrt(F * (2 - F))


def level(half):
    """Obere 16 Bit einer 32-Bit-Zahl in dBZ → Stufe. NaN heißt gemessen und trocken, -9999000 heißt kein Radar."""
    value = struct.unpack('<f', struct.pack('<HH', 0x8000, half))[0]
    if value != value: return 0
    if value < -9000: return 15
    rate = (10 ** (min(value, 80) / 10) / 200) ** .625  # Marshall-Palmer, Z = 200 · R^1,6
    return sum(rate >= s for s in STEPS)


LEVEL = bytes(map(level, range(65536)))


def q(s):
    return (1 - E * E) * (s / (1 - (E * s) ** 2) - math.log((1 - E * s) / (1 + E * s)) / (2 * E))


QP, S0 = q(1), math.sin(math.radians(55))
B0 = math.asin(q(S0) / QP)
RQ = A * math.sqrt(QP / 2)
D = A * math.cos(math.radians(55)) / math.sqrt(1 - (E * S0) ** 2) / (RQ * math.cos(B0))


def place(mx, my):
    """Web-Mercator → Meter ab der linken oberen Ecke des Komposits (flächentreue Azimutalprojektion um 55° N, 10° O)."""
    b = math.asin(q(math.sin(2 * math.atan(math.exp(my / A)) - math.pi / 2)) / QP)
    l = mx / A - math.radians(10)
    k = RQ * math.sqrt(2 / (1 + math.sin(B0) * math.sin(b) + math.cos(B0) * math.cos(b) * math.cos(l)))
    x = k * D * math.cos(b) * math.sin(l)
    y = k / D * (math.cos(B0) * math.sin(b) - math.sin(B0) * math.cos(b) * math.cos(l))
    return x + 1950000, 2100000 - y


class Image:
    """Eine Auflösung des GeoTIFF: Kacheln zu 512, zwei Kanäle 32 Bit (Wert, Güte), Deflate. Alles andere wird abgelehnt."""

    def __init__(self, data, want):
        if data[:4] != b'II*\0': raise ValueError('kein TIFF')
        at, tags = struct.unpack_from('<I', data, 4)[0], None
        while at:
            count, = struct.unpack_from('<H', data, at)
            tags = {}
            for i in range(count):
                tag, kind, n = struct.unpack_from('<HHI', data, at + 2 + 12 * i)
                size = {3: 'H', 4: 'I', 12: 'd'}.get(kind)
                if size:
                    here = at + 10 + 12 * i
                    if n * struct.calcsize(size) > 4: here, = struct.unpack_from('<I', data, here)
                    tags[tag] = struct.unpack_from(f'<{n}{size}', data, here)
            if tags[256][0] == want: break
            at, = struct.unpack_from('<I', data, at + 2 + 12 * count)
        else: raise ValueError('Auflösung fehlt')
        if (tags[258], tags[259], tags[277], tags[284], tags[317], tags[322], tags[323], tags[339]) != ((32, 32), (8,), (2,), (1,), (1,), (512,), (512,), (3, 3)):
            raise ValueError('anderer Aufbau')
        self.w, self.h = tags[256][0], tags[257][0]
        self.metre = 3800000 / self.w
        across = -(-self.w // 512)
        out = bytearray(b'\x0f') * (self.w * self.h)
        for n, (offset, length) in enumerate(zip(tags[324], tags[325])):
            if not length: continue
            raw = array('H', zlib.decompress(data[offset:offset + length]))[1::4]
            if sys.byteorder == 'big': raise ValueError('Bytefolge')
            tile = bytes(map(LEVEL.__getitem__, raw))
            x, y = n % across * 512, n // across * 512
            wide = min(512, self.w - x)
            for row in range(min(512, self.h - y)):
                out[(y + row) * self.w + x:(y + row) * self.w + x + wide] = tile[row * 512:row * 512 + wide]
        self.data = bytes(out)

    def cut(self, left, top, px, w, h, step=16):
        """Ausschnitt in Web-Mercator. Nur jeder 16. Punkt wird genau gerechnet, dazwischen linear (Fehler unter 50 m)."""
        gw, gh = w // step + 1, h // step + 1
        grid = [[place(left + i * step * px, top - j * step * px) for i in range(gw)] for j in range(gh)]
        out, data, sw, sh, m = bytearray(), self.data, self.w, self.h, self.metre
        inside = all(0 <= x < sw * m and 0 <= y < sh * m for row in grid for x, y in (row[0], row[-1])) and all(
            0 <= x < sw * m and 0 <= y < sh * m for row in (grid[0], grid[-1]) for x, y in row)
        for r in range(h):
            j, f = r // step, (r % step + .5) / step
            a, b = grid[j], grid[j + 1]
            for i in range(gw - 1):
                x0, y0 = a[i][0] + (b[i][0] - a[i][0]) * f, a[i][1] + (b[i][1] - a[i][1]) * f
                x1, y1 = a[i + 1][0] + (b[i + 1][0] - a[i + 1][0]) * f, a[i + 1][1] + (b[i + 1][1] - a[i + 1][1]) * f
                dx, dy = (x1 - x0) / step / m, (y1 - y0) / step / m
                x, y = x0 / m + dx / 2, y0 / m + dy / 2
                if inside:
                    out += bytes([data[int(y + dy * k) * sw + int(x + dx * k)] for k in range(step)])
                else:
                    for k in range(step):
                        u, v = x + dx * k, y + dy * k
                        out.append(data[int(v) * sw + int(u)] if 0 <= u < sw and 0 <= v < sh else 15)
        return bytes(out)


def png(pixels, w, h):
    rows = b''.join(b'\0' + bytes(a << 4 | b for a, b in zip(pixels[i:i + w:2], pixels[i + 1:i + w:2])) for i in range(0, w * h, w))
    part = lambda kind, body: struct.pack('>I', len(body)) + kind + body + struct.pack('>I', zlib.crc32(kind + body))
    return b'\x89PNG\r\n\x1a\n' + part(b'IHDR', struct.pack('>IIBBBBB', w, h, 4, 0, 0, 0, 0)) + part(b'IDAT', zlib.compress(rows, 9)) + part(b'IEND', b'')


def write(data, folder):
    """Schreibt einen Zeitpunkt. Der Ordner erscheint erst, wenn er vollständig ist."""
    fine, coarse = Image(data, 3800), Image(data, 950)
    part = folder.with_name('.' + folder.name)
    shutil.rmtree(part, ignore_errors=True)
    part.mkdir(parents=True)
    marks = ''
    for n in range(COLS * ROWS):
        left, top = LEFT + n % COLS * SIZE * PX, TOP - n // COLS * SIZE * PX
        # Erst grob nachsehen: Kacheln ganz ohne Radar müssen nicht gerechnet werden.
        probe = coarse.cut(left - 25600, top + 25600, 6400, 48, 48)
        if probe.count(15) == len(probe): marks += '-'; continue
        tile = fine.cut(left, top, PX, SIZE, SIZE)
        first = tile[0]
        if first in (0, 15) and tile.count(first) == len(tile): marks += '-' if first else '0'; continue
        marks += '1'
        (part / f'{n}.png').write_bytes(png(tile, SIZE, SIZE))
    (part / 'eu.png').write_bytes(png(coarse.cut(LEFT, TOP, WIDE, WCOLS, WROWS), WCOLS, WROWS))
    (part / 'map').write_text(marks)
    shutil.rmtree(folder, ignore_errors=True)
    part.rename(folder)


def fetch(url, limit):
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'radar-tiles/1'}), timeout=25) as r:
        body = r.read(limit + 1)
    if len(body) > limit: raise ValueError('Antwort zu groß')
    return body


def main(target):
    target.mkdir(parents=True, exist_ok=True)
    now = int(time.time() // 60)
    have = lambda: sorted(int(p.name) for p in target.iterdir() if p.name.isdigit() and (p / 'map').is_file())
    # Neueste zuerst, höchstens 60 Sekunden je Lauf; Lücken füllen die nächsten Läufe.
    known, end = set(have()), time.monotonic() + 60
    for t in range(now // STEP * STEP, now - KEEP + STEP, -STEP):
        # Alle fünf Minuten für die neueste Messung, davor reicht der Film mit einem Bild alle zehn Minuten.
        if t in known or t % 10 and t < now - 20: continue
        if time.monotonic() > end: break
        at = time.gmtime(t * 60)
        name = time.strftime('%Y/%m/%d/OPERA/COMP/OPERA@%Y%m%dT%H%M@0@DBZH.tiff', at)
        try: write(fetch(HOST + name, 40_000_000), target / str(t))
        except urllib.error.HTTPError as e:
            if e.code not in (403, 404): raise
            continue
        times = [x for x in have() if x > now - KEEP]
        index = target / '.index.json'
        index.write_text(json.dumps({'times': times}, separators=(',', ':')))
        index.replace(target / 'index.json')
    # Erst löschen, wenn das Verzeichnis die alten Zeiten schon länger nicht mehr nennt.
    for p in target.iterdir():
        if re.fullmatch(r'\.?\d+', p.name) and int(p.name.strip('.')) < now - KEEP - 15: shutil.rmtree(p)


if __name__ == '__main__': main(Path(sys.argv[1]))
