#!/usr/bin/env python3
"""Country borders for backend/db/035.sql: rows of code and base64 TWKB, from Natural Earth (public domain).

  curl -LO https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries_deu.geojson
  python3 tools/countries.py ne_10m_admin_0_countries_deu.geojson | psql -Xq -d SCRATCH_DB_WITH_POSTGIS > pieces.tsv
"""
import json
import sys

BASES = {"Dhekelia Sovereign Base Area": "CY", "Akrotiri Sovereign Base Area": "CY", "US Naval Base Guantanamo Bay": "CU"}
print("CREATE TEMP TABLE raw(code text,shape text);\nCOPY raw FROM stdin;")
with open(sys.argv[1], encoding="utf-8") as file:
    for feature in json.load(file)["features"]:
        p = feature["properties"]
        code = BASES.get(p["ADMIN"], p["ISO_A2_EH"])
        if len(code) == 2 and code.isalpha():
            print(code, json.dumps(feature["geometry"]), sep="\t")
print(r"""\.
COPY (SELECT code,replace(encode(ST_AsTWKB(geom,4),'base64'),chr(10),'') FROM (
 SELECT code,ST_Subdivide(ST_CollectionExtract(ST_MakeValid(ST_SnapToGrid(ST_SimplifyPreserveTopology(
  ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON(shape),4326)),0.002),0.0001)),3),200) geom FROM raw) s
 WHERE NOT ST_IsEmpty(geom) ORDER BY code) TO stdout;""")
