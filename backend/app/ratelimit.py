"""IP- and account-based rate limits and login failure lockouts."""
import hashlib
import hmac
import time

from fastapi import HTTPException


class WindowLimiter:
    """Bounded per-key fixed-window rate limiter with Retry-After headers."""

    def __init__(self, max_entries: int = 8192):
        self.max_entries = max_entries
        self.windows: dict[object, tuple[int, float]] = {}

    def take(self, key: object, limit: int, window_seconds: int = 60) -> None:
        now = time.monotonic()
        if len(self.windows) >= self.max_entries:
            self.windows = {k: v for k, v in self.windows.items() if v[1] > now}
            if key not in self.windows and len(self.windows) >= self.max_entries:
                raise HTTPException(429, headers={"Retry-After": str(window_seconds)})
        count, end = self.windows.get(key, (0, now + window_seconds))
        if now >= end:
            count, end = 0, now + window_seconds
        if count >= limit:
            raise HTTPException(429, headers={"Retry-After": str(1 + max(0, int(end - now)))})
        self.windows[key] = (count + 1, end)

    def purge(self) -> None:
        now = time.monotonic()
        for k in [k for k, (_, end) in self.windows.items() if end <= now]:
            del self.windows[k]


class AccountLimits:
    """Per-account rate limiter shared across all sessions of a user."""

    def __init__(self):
        self._limiter = WindowLimiter(max_entries=8192)

    def take(self, uid, group: str, limit: int, window_seconds: int = 60) -> None:
        self._limiter.take((uid, group), limit, window_seconds)

    def purge(self) -> None:
        self._limiter.purge()


class IpLimits:
    """Per-IP rate limiter keyed by HMAC-SHA256(secret, ip)."""

    def __init__(self, key: bytes):
        self._key = key
        self._limiter = WindowLimiter(max_entries=4096)

    def bucket(self, ip: str, scope: str = "global") -> bytes:
        return hmac.digest(self._key, f"{scope}:{ip}".encode(), "sha256")

    def take(self, ip: str, scope: str, limit: int, window_seconds: int = 60) -> bytes:
        token = self.bucket(ip, scope)
        self._limiter.take(token, limit, window_seconds)
        return token

    def purge(self) -> None:
        self._limiter.purge()


class FailureLockout:
    """Exponential backoff after repeated authentication failures per IP or account.

    Failures count until `memory` seconds pass without another one. Forgetting them as soon as
    no wait is active would let slow guessing run forever."""

    def __init__(self, key: bytes, free_attempts: int = 5, max_wait: int = 900, memory: int = 3600,
                 max_entries: int = 8192):
        self._key = key
        self.free_attempts = free_attempts
        self.max_wait = max_wait
        self.memory = memory
        self.max_entries = max_entries
        # digest -> (failures, locked until, forgotten at); oldest failure first
        self._hits: dict[bytes, tuple[int, float, float]] = {}

    def _digest(self, kind: str, identifier: str) -> bytes:
        return hashlib.sha256(self._key + kind.encode() + b":" + identifier.encode()).digest()

    def check(self, *keys: tuple[str, str]) -> None:
        now = time.monotonic()
        for kind, identifier in keys:
            if not identifier:
                continue
            _, until, _ = self._hits.get(self._digest(kind, identifier), (0, 0.0, 0.0))
            if until > now:
                raise HTTPException(429, headers={"Retry-After": str(1 + int(until - now))})

    def fail(self, *keys: tuple[str, str]) -> None:
        now = time.monotonic()
        for kind, identifier in keys:
            if not identifier:
                continue
            d = self._digest(kind, identifier)
            n, _, forget = self._hits.pop(d, (0, 0.0, 0.0))
            n = n + 1 if forget > now else 1
            wait = 0 if n < self.free_attempts else min(self.max_wait, 2 ** min(n - self.free_attempts + 1, 10) * 15)
            if len(self._hits) >= self.max_entries:
                self.purge()
                while len(self._hits) >= self.max_entries:
                    del self._hits[next(iter(self._hits))]
            self._hits[d] = (n, now + wait, now + max(wait, self.memory))

    def ok(self, *keys: tuple[str, str]) -> None:
        for kind, identifier in keys:
            if identifier:
                self._hits.pop(self._digest(kind, identifier), None)

    def purge(self) -> None:
        now = time.monotonic()
        for k in [k for k, (_, _, forget) in self._hits.items() if forget <= now]:
            del self._hits[k]
