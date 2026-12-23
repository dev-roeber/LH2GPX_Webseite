import asyncio

import httpx
import pytest

from app import places
from app.places import place, relay, search


def feature(**properties):
    return {"properties": properties, "geometry": {"coordinates": [8.2146017, 53.1389753]}}


def test_place():
    city = place(feature(type="city", osm_key="place", osm_value="city", name="Oldenburg", state="Niedersachsen", countrycode="DE",
                         extent=[8.12, 53.2, 8.31, 53.08]))
    assert city == dict(name="Oldenburg", detail="Niedersachsen", lat=53.138975, lon=8.214602, kind="s",
                        box=[8.12, 53.08, 8.31, 53.2])
    house = place(feature(type="house", osm_key="building", osm_value="yes", street="Markt", housenumber="1",
                          postcode="26122", city="Oldenburg", countrycode="DE"))
    assert (house["name"], house["detail"], house["kind"]) == ("Markt 1", "26122 Oldenburg", "a")


def test_search_through_relay(tmp_path, monkeypatch):
    path, seen = str(tmp_path/"photon.sock"), []

    async def photon(reader, writer):
        seen.append((await reader.readuntil(b"\r\n\r\n")).split()[1].decode())
        street = ('{"properties":{"type":"street","osm_key":"highway","name":"Lange Straße","countrycode":"DE","city":"Oldenburg"},'
                  '"geometry":{"coordinates":[8.21,53.14]}}')
        body = ('{"features":[' + street + "," + street + "]}").encode()
        writer.write(b"HTTP/1.1 200 OK\r\nContent-Length: %d\r\n\r\n" % len(body) + body)
        await writer.drain()
        writer.close()

    async def run():
        monkeypatch.setenv("WEB1_PLACES", path)
        with pytest.raises(httpx.HTTPError):
            await search("Lange")
        server = await asyncio.start_server(photon, "127.0.0.1", 0)
        task = asyncio.create_task(relay(path, "127.0.0.1", server.sockets[0].getsockname()[1]))
        await asyncio.sleep(.1)
        hits = await search("Lange Str", 53.14159, 8.2)
        task.cancel()
        server.close()
        return hits

    hits = asyncio.run(run())
    assert [(h["name"], h["detail"], h["kind"]) for h in hits] == [("Lange Straße", "Oldenburg", "a")]
    assert "lat=53.14&lon=8.2" in seen[0] and "q=Lange" in seen[0]


def test_search_world(monkeypatch):
    asked, client = [], httpx.AsyncClient

    def answer(request):
        asked.append(request.url)
        return httpx.Response(200, json={"features": [feature(type="house", osm_key="office", osm_value="government",
                              name="10 Downing Street", street="Downing Street", city="London", postcode="SW1A 2AA",
                              country="Vereinigtes Königreich", countrycode="GB")]})

    monkeypatch.setattr(places.httpx, "AsyncClient", lambda **k: client(transport=httpx.MockTransport(answer), **k))
    monkeypatch.setattr(places, "WORLD_LIMIT", 1)
    hit = asyncio.run(search("10 Downing  Street", 53.1, 8.2, wide=True))[0]
    assert hit["detail"] == "Downing Street, SW1A 2AA London, Vereinigtes Königreich"
    assert set(asked[0].params) == {"q", "limit", "lang"}  # no position leaves the server
    assert asyncio.run(search("10 downing street", wide=True)) == [hit] and len(asked) == 1
    with pytest.raises(places.HTTPException) as limited:
        asyncio.run(search("Rue de Rivoli", wide=True))
    assert limited.value.status_code == 429
