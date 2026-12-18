"""Bounded per-process notification fan-out. Only opaque account routing keys on NOTIFY."""
import asyncio
import hashlib

import psycopg

CHANNEL = "web1_live"
MAX_STREAMS = 32
MAX_ACCOUNT_STREAMS = 3


def routing_key(uid):
    return hashlib.sha256(str(uid).encode()).hexdigest()


class LiveEvents:
    def __init__(self, listener):
        self.listener = listener
        self.subscribers = {}
        self.count = 0
        self.ready = False
        self.task = None

    def subscribe(self, uid):
        key = routing_key(uid)
        entries = self.subscribers.get(key, set())
        if self.count >= MAX_STREAMS or len(entries) >= MAX_ACCOUNT_STREAMS:
            return None
        signal = asyncio.Event()
        entries.add(signal)
        self.subscribers[key] = entries
        self.count += 1
        if self.task is None or self.task.done():
            self.task = asyncio.create_task(self.run())
        return signal

    def unsubscribe(self, uid, signal):
        key = routing_key(uid)
        entries = self.subscribers.get(key)
        if entries is not None and signal in entries:
            entries.remove(signal)
            self.count -= 1
            if not entries:
                self.subscribers.pop(key, None)

    def wake(self, key):
        for signal in self.subscribers.get(key, ()):
            signal.set()

    def wake_all(self):
        for entries in self.subscribers.values():
            for signal in entries:
                signal.set()

    async def close(self):
        task, self.task = self.task, None
        if task:
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)

    async def run(self):
        delay = 1
        while True:
            try:
                async with await self.listener() as db:
                    await db.execute("LISTEN web1_live")
                    self.ready = True
                    self.wake_all()  # reconcile anything committed before LISTEN
                    delay = 1
                    while True:
                        async for notice in db.notifies(timeout=5):
                            self.wake(notice.payload)
            except asyncio.CancelledError:
                raise
            except (psycopg.Error, OSError, RuntimeError):
                # No location data or exception strings in logs. Streams fall back
                # to bounded periodic reads until a new connection is established.
                pass
            finally:
                self.ready = False
                self.wake_all()
            await asyncio.sleep(delay)
            delay = min(15, delay * 2)
