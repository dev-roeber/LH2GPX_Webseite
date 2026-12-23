"""Place and address search: the self-hosted Photon geocoder (Germany extract) and, only if asked for with
wide=True, the public worldwide Photon of komoot. That one gets the search text and nothing else.

The API container has no route to Photon's network. `python -m app.places` runs as a small relay container
(lh2gpx-web1-places) there and offers Photon on a Unix socket that the API mounts read-only."""
import asyncio
import os
import time
from collections import OrderedDict
from pathlib import Path

import httpx
from fastapi import HTTPException

from .ratelimit import WindowLimiter

SOCKET = "/run/places/photon.sock"
WORLD = "https://photon.komoot.io/api"  # "be fair - extensive usage will be throttled"
WORLD_LIMIT = 40  # requests a minute from the whole server, repeated searches come from the cache
AGENT = {"User-Agent": "gps-map-place-search/1.0"}
KINDS = {"city": "s", "town": "s", "village": "s", "hamlet": "s", "suburb": "s", "aerodrome": "f", "peak": "b",
         "volcano": "b", "saddle": "p", "island": "i", "islet": "i", "water": "w", "bay": "w", "attraction": "o",
         "museum": "o", "castle": "o", "monument": "o", "station": "h", "halt": "h"}


def place(feature):
    """Photon feature -> name, second line, position, kind and (if there is one) extent as west, south, east, north."""
    p = feature["properties"]
    lon, lat = feature["geometry"]["coordinates"]
    street = " ".join(x for x in (p.get("street"), p.get("housenumber")) if x)
    town = " ".join(x for x in (p.get("postcode"), p.get("city") or p.get("county")) if x)
    name = p.get("name") or street or town
    if p.get("type") == "city":  # postcode and city would only repeat the name
        rest = [p.get("county"), p.get("state")]
    else:
        rest = [street, p.get("district"), town]
    kind = "a" if p.get("type") in ("house", "street") and not p.get("name") or p.get("osm_key") == "highway" \
        else KINDS.get(p.get("osm_value"), "s" if p.get("osm_key") == "place" else "x")
    if p.get("countrycode") != "DE":
        rest.append(p.get("country"))
    out = dict(name=name, detail=", ".join(x for x in dict.fromkeys(rest) if x and x != name),
               lat=round(lat, 6), lon=round(lon, 6), kind=kind)
    if box := p.get("extent"):
        out["box"] = [box[0], box[3], box[2], box[1]]
    return out


def hits(data):
    """At most 8 hits, a street that comes back once per section only once."""
    found = {}
    for feature in data["features"]:
        hit = place(feature)
        if hit["name"]:
            found.setdefault((hit["name"], hit["detail"]), hit)
    return list(found.values())[:8]


async def search_world(query, cache=OrderedDict(), limiter=WindowLimiter()):
    """Worldwide search without position. Kept for a day in memory, without any account."""
    key = " ".join(query.lower().split())
    known = cache.get(key)
    if known and known[0] > time.monotonic():
        cache.move_to_end(key)
        return known[1]
    limiter.take("world", WORLD_LIMIT)
    async with httpx.AsyncClient(trust_env=False, timeout=6, headers=AGENT) as client:
        response = await client.get(WORLD, params=dict(q=query, limit=12, lang="de"))
        response.raise_for_status()
        found = hits(response.json())
    cache[key] = (time.monotonic()+86400, found)
    if len(cache) > 1000:
        cache.popitem(last=False)
    return found


async def search(query, lat=None, lon=None, wide=False):
    """Places near lat/lon rank higher. Raises httpx.HTTPError if Photon is not reachable."""
    if wide:
        return await search_world(query)
    params = dict(q=query, limit=12, lang="de")
    if lat is not None:
        params |= dict(lat=round(lat, 2), lon=round(lon, 2))
    transport = httpx.AsyncHTTPTransport(uds=os.getenv("WEB1_PLACES", SOCKET))
    async with httpx.AsyncClient(transport=transport, trust_env=False, timeout=4) as client:
        response = await client.get("http://photon/api", params=params)
        response.raise_for_status()
        return hits(response.json())


async def relay(path=SOCKET, host="dawarich-photon", port=2322):
    async def pipe(reader, writer):
        while data := await reader.read(65536):
            writer.write(data)
            await writer.drain()

    async def handle(reader, writer):
        up = None
        try:
            async with asyncio.timeout(10):
                back, up = await asyncio.open_connection(host, port)
                sending = asyncio.create_task(pipe(reader, up))
                try:
                    await pipe(back, writer)
                finally:
                    sending.cancel()
        except (OSError, TimeoutError):
            pass
        finally:
            for w in (writer, up):
                if w:
                    w.close()

    Path(path).unlink(missing_ok=True)
    server = await asyncio.start_unix_server(handle, path)
    async with server:
        await server.serve_forever()


if __name__ == "__main__":
    asyncio.run(relay())
