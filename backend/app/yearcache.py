"""Finished answers per account and year, kept in memory while the data is unchanged.

Validity comes from the database (migration 031): `base` changes with everything except plain
point inserts, and those only raise the versions of the years they touch. Live tracking thus
renews the current year, all others stay. Versions are read before the data, so a write in
between can only store newer data under an old version, which nobody asks for again."""
from collections import OrderedDict
from time import monotonic


class Cache:
    def __init__(self, limit):
        self.limit, self.size, self.items = limit, 0, OrderedDict()

    def get(self, key, version):
        item = self.items.get(key)
        if not item or item[0] != version or item[1] < monotonic():
            return None
        self.items.move_to_end(key)
        return item[2]

    def put(self, key, version, value, size, ttl=86400):
        self.drop(key)
        if size > self.limit/4:
            return
        self.items[key] = (version, monotonic()+ttl, value, size)
        self.size += size
        while self.size > self.limit:
            self.drop(next(iter(self.items)))

    def drop(self, key):
        item = self.items.pop(key, None)
        if item:
            self.size -= item[3]


async def versions(db):
    """(base, {year: version}) of the signed-in account."""
    row = await (await db.execute("""SELECT (SELECT base FROM web1.map_version),
        (SELECT json_object_agg(year,version) FROM web1.year_versions)""")).fetchone()
    return row[0], {int(y): v for y, v in (row[1] or {}).items()}
