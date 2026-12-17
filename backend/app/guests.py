"""Single-process admission. Guest content must never enter durable storage."""
from dataclasses import dataclass
from hashlib import sha256
from secrets import token_urlsafe
from time import monotonic

from fastapi import HTTPException

LIMITS = dict(upload_bytes=5*1024**2, expanded_bytes=25*1024**2,
              points=25000, seconds=120, parallel=1, hourly=2, ttl=1800)


@dataclass
class Session:
    expires: float
    source: bytes
    deadline: float = 0
    process: object = None


class Guests:
    def __init__(self, clock=monotonic):
        self.clock = clock
        self.sessions = {}
        self.history = {}

    def purge(self):
        now = self.clock()
        self.sessions = {key: s for key, s in self.sessions.items() if s.expires > now}
        self.history = {key: [t for t in times if t > now-3600]
                        for key, times in self.history.items() if times[-1] > now-3600}

    def open(self, source: bytes):
        self.purge()
        if len(self.sessions) >= 128 or any(s.source == source for s in self.sessions.values()):
            raise HTTPException(429)
        token = token_urlsafe(32)
        self.sessions[sha256(token.encode()).digest()] = Session(self.clock()+LIMITS["ttl"], source)
        return token

    def close(self, token):
        s = self.sessions.pop(sha256(token.encode()).digest(), None)
        if s and s.process and s.process.returncode is None:
            s.process.kill()

    def start(self, token, *, upload_bytes, expanded_bytes, points):
        self.purge()
        s = self.sessions.get(sha256(token.encode()).digest())
        if not s:
            raise HTTPException(401)
        for key, value in (("upload_bytes", upload_bytes), ("expanded_bytes", expanded_bytes),
                           ("points", points)):
            if type(value) is not int or not 0 <= value <= LIMITS[key]:
                raise HTTPException(413)
        now = self.clock()
        history = self.history.get(s.source, [])
        if (len(history) >= LIMITS["hourly"] or any(x.deadline > now for x in self.sessions.values())
                or (not history and len(self.history) >= 4096)):
            raise HTTPException(429)
        self.history[s.source] = history + [now]
        s.deadline = min(now + LIMITS["seconds"], s.expires)
        return s.deadline
