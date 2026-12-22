"""Long downloads hold a database connection while the client reads. Keep most of the pool free."""
import asyncio
from collections import Counter

from fastapi import HTTPException
from fastapi.responses import StreamingResponse

MAX_ACTIVE = 4  # of 12 pooled connections
MAX_ACCOUNT = 2
STALL = 60  # seconds a client may accept nothing before the download is dropped

_active = Counter()


class Download(StreamingResponse):
    """Streaming response with a slot per account, released on every way out."""

    def __init__(self, uid, content, **kwargs):
        if _active.total() >= MAX_ACTIVE or _active[uid] >= MAX_ACCOUNT:
            raise HTTPException(429, headers={"Retry-After": "15"})
        super().__init__(content, **kwargs)
        self.uid = uid
        _active[uid] += 1

    async def __call__(self, scope, receive, send):
        async def bounded(message):
            await asyncio.wait_for(send(message), STALL)
        try:
            await super().__call__(scope, receive, bounded)
        finally:
            _active[self.uid] -= 1
            if not _active[self.uid]:
                del _active[self.uid]
            # Close the generator now, not at garbage collection: it owns the connection.
            await self.body_iterator.aclose()
