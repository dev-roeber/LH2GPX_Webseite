"""Same statistics asked for several times at once are computed only once."""
import asyncio

from app import stats


def test_parallel_requests_share_one_computation(monkeypatch):
    runs = []

    async def versions(db):
        return 1, {2026: 3}

    async def report(db, uid, year, tz):
        runs.append(year)
        await asyncio.sleep(.01)
        return {"places": [], "year": year}

    monkeypatch.setattr(stats, "versions", versions)
    monkeypatch.setattr(stats, "report", report)
    monkeypatch.setattr(stats, "CACHE", stats.Cache(400))

    async def ask():
        same = [stats.cached(None, "a", 2026, "UTC") for _ in range(5)]
        return await asyncio.gather(*same, stats.cached(None, "a", 2025, "UTC"))

    answers = asyncio.run(ask())
    assert sorted(runs) == [2025, 2026]
    assert all(a is answers[0] for a in answers[:5])
    assert not stats.BUSY


def test_failure_does_not_block_the_next_request(monkeypatch):
    calls = []

    async def versions(db):
        return 1, {}

    async def report(db, uid, year, tz):
        calls.append(1)
        if len(calls) == 1:
            raise RuntimeError("database gone")
        return {"places": []}

    monkeypatch.setattr(stats, "versions", versions)
    monkeypatch.setattr(stats, "report", report)
    monkeypatch.setattr(stats, "CACHE", stats.Cache(400))

    async def ask():
        jobs = [stats.cached(None, "b", 2026, "UTC") for _ in range(2)]
        return await asyncio.gather(*jobs, return_exceptions=True)

    first, second = asyncio.run(ask())
    assert isinstance(first, RuntimeError) and second == {"places": []}
