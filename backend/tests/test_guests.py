import pytest
from fastapi import HTTPException

from app.guests import Guests, LIMITS


def test_guest():
    now = 0
    guests = Guests(lambda: now)
    token = guests.open(b"a")
    args = {k: LIMITS[k] for k in ("points","expanded_bytes","upload_bytes")}
    for k in args:
        with pytest.raises(HTTPException) as e:
            guests.start(token, **{**args,k:args[k]+1})
        assert e.value.status_code == 413
    assert guests.start(token, **args) == 120
    with pytest.raises(HTTPException):
        guests.start(token, **args)
    now = 1799
    assert guests.start(token, **args) == 1800
    now = 1800
    guests.purge()
    assert not guests.sessions
    token = guests.open(b"a")
    with pytest.raises(HTTPException):
        guests.start(token, **args)
    now = 3600
    guests.purge()
    assert guests.start(guests.open(b"a"), **args) == 3720
