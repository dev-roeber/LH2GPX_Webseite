import asyncio
from uuid import uuid4

from app.live_events import LiveEvents, routing_key, MAX_ACCOUNT_STREAMS


def test_fanout_isolated_bounded_and_cleanup():
    async def verify():
        async def listener():
            await asyncio.sleep(3600)

        broker = LiveEvents(listener)
        a,b = uuid4(),uuid4()
        try:
            signals = [broker.subscribe(a) for _ in range(MAX_ACCOUNT_STREAMS)]
            other = broker.subscribe(b)
            assert all(signals) and other
            assert broker.subscribe(a) is None
            broker.wake(routing_key(a))
            assert all(s.is_set() for s in signals)
            assert not other.is_set()
            broker.unsubscribe(a,signals[0])
            assert broker.subscribe(a) is not None
            broker.unsubscribe(b,other)
            broker.unsubscribe(b,other)
            assert routing_key(b) not in broker.subscribers
        finally:
            await broker.close()
    asyncio.run(verify())
