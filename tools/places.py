"""Weltweites Ortsverzeichnis für die Ortssuche: dist/places.json aus GeoNames (CC BY 4.0).

  python3 tools/places.py ORDNER   # ORDNER enthält allCountries.zip, alternateNamesV2.zip, admin1CodesASCII.txt,
                                   # countryInfo.txt
Quelle: https://download.geonames.org/export/dump/

Eine Zeile je Ort, wichtigste zuerst: Name|Land|Region|Breite|Länge|Art|Weitere Namen (;). Die Region steht nur da,
wo es den Namen im selben Land mehrfach gibt."""
import io
import json
import re
import sys
import unicodedata
import zipfile
from collections import Counter
from pathlib import Path

NEAR = {"DE", "AT", "CH", "LI", "LU"}
ALPS = NEAR | {"IT", "FR", "SI"}
SKIP = {"PPLX", "PPLH", "PPLQ", "PPLW", "PPLCH", "STLMT"}
KINDS = {**dict.fromkeys(("MT", "PK", "VLC", "MTS"), "b"), "PASS": "p", **dict.fromkeys(("ISL", "ISLS"), "i"),
         **dict.fromkeys(("LK", "LKS", "FLLS", "FJD", "GLCR", "BAY", "STRT", "SEA"), "w"),
         **dict.fromkeys(("PRK", "RESN", "RGN", "DSRT", "CAPE", "PEN", "CNYN", "VAL", "BCH"), "n"), "AIRP": "f",
         **dict.fromkeys(("CSTL", "PAL", "MNMT", "TOWR", "RUIN", "ANS", "BDG", "MUS", "STDM", "ZOO", "CH", "MSTY",
                          "SQR", "OPRA", "AMTH", "PYR", "PYRS", "TMPL", "MSQE", "FT", "LTHSE", "BLDG", "DAM", "GATE", "GDN"), "o")}


def fold(text):
    """Wie fold() in dist/places.js: ohne Akzente, klein, nur Buchstaben und Ziffern."""
    text = unicodedata.normalize("NFD", text.lower().replace("ß", "ss"))
    return " ".join(re.sub(r"[^\w]+|_", " ", "".join(c for c in text if not unicodedata.combining(c))).split())


def lines(folder, name):
    return io.TextIOWrapper(zipfile.ZipFile(folder / f"{name}.zip").open(f"{name}.txt"), "utf8")


def names(folder):
    """GeoNames-Nummer -> bester deutscher und englischer Name, ohne umgangssprachliche und historische."""
    best = {"de": {}, "en": {}}
    for line in lines(folder, "alternateNamesV2"):
        c = line.rstrip("\n").split("\t")
        if c[2] in best and not c[6] and not c[7] and "|" not in c[3] and ";" not in c[3]:
            rank, known = c[4] == "1", best[c[2]].get(int(c[1]))
            if known is None or rank > known[0]:
                best[c[2]][int(c[1])] = (rank, c[3])
    return best["de"], best["en"]


def local(folder, chosen):
    """GeoNames-Nummer -> Name in der ersten Sprache des Landes (Milano, Praha), soweit in lateinischer Schrift."""
    speech = {}
    for line in (folder / "countryInfo.txt").read_text("utf8").splitlines():
        if not line.startswith("#"):
            c = line.split("\t")
            speech[c[0]] = c[15].split(",")[0].split("-")[0]
    out = {}
    for line in lines(folder, "alternateNamesV2"):
        c = line.rstrip("\n").split("\t")
        land = chosen.get(c[1])
        if land and c[2] == speech.get(land) and not c[6] and not c[7] and all(ord(x) < 0x250 for x in c[3]) \
                and "|" not in c[3] and ";" not in c[3] and (c[1] not in out or c[4] == "1"):
            out[c[1]] = c[3]
    return out


def build(folder):
    german, english = names(folder)
    regions = dict(row.split("\t")[:2] for row in (folder / "admin1CodesASCII.txt").read_text("utf8").splitlines())
    found, chosen = [], {}
    for line in lines(folder, "allCountries"):
        c = line.rstrip("\n").split("\t")
        ident, name, kind, code, land, people = int(c[0]), c[1], c[6], c[7], c[8], int(c[14])
        extra = []
        if kind == "P":
            if code in SKIP or not (people >= 10000 or code == "PPLC" or people >= 2000 and land in NEAR
                                    or people >= 1000 and ident in german):
                continue
            art, weight = "s", people
        elif kind in "THLS" and code in KINDS and (ident in german or c[3].count(",") >= 11
                                                         or code == "PASS" and land in ALPS and c[3]):
            # Bekanntheit: in wie vielen Schreibweisen der Ort vorkommt
            art, weight = KINDS[code], 4000 * (c[3].count(",") + 1 if c[3] else 0)
            extra = [n for n in c[3].split(",") if len(n) > 3 and all(ord(x) < 0x250 for x in n)][:3]
        else:
            continue
        title = german.get(ident, (0, name))[1]
        seen, more = {fold(title)}, []
        for other in (name, english.get(ident, (0, ""))[1], *extra):
            if fold(other) and fold(other) not in seen and "|" not in other and ";" not in other:
                seen.add(fold(other))
                more.append(other)
        chosen[c[0]] = land
        digits = 4 if art == "o" else 3
        found.append((-weight, title, land, regions.get(f"{land}.{c[10]}", ""), round(float(c[4]), digits),
                      round(float(c[5]), digits), art, c[0], more, seen))
    native = local(folder, chosen)
    for *_, ident, more, seen in found:
        if ident in native and fold(native[ident]) not in seen:
            more.append(native[ident])
    found.sort(key=lambda row: row[:7])
    twice = Counter((row[1], row[2]) for row in found)
    return ["|".join(map(str, (title, land, region if twice[title, land] > 1 else "", lat, lon, art, ";".join(more))))
            for _, title, land, region, lat, lon, art, _, more, _ in found if "|" not in title]


if __name__ == "__main__":
    rows = build(Path(sys.argv[1]))
    out = Path(__file__).parent.parent / "dist/places.json"
    out.write_text(json.dumps({"source": "GeoNames, CC BY 4.0", "places": "\n".join(rows)}, ensure_ascii=False), "utf8")
    print(len(rows), "Orte,", out.stat().st_size, "Bytes")
