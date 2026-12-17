import base64
import json
import time
import asyncio

import httpx
import pytest
from fastapi import HTTPException

from app.identity import identity


@pytest.mark.parametrize("age,status,subject,result", [
    (1, 200, "test", 200), (90, 200, "test", 401), (1, 401, "test", 401),
    (1, 200, "wrong", 401), (1, 302, "test", 503)])
def test_link(age, status, subject, result):
    now = int(time.time())
    data = dict(sub="test", via="password", n="nonce", iat=now-age, exp=now+60)
    token = base64.urlsafe_b64encode(json.dumps(data).encode()).decode().rstrip("=") + "." + "a"*43

    def verify(request):
        assert request.headers["cookie"] == "lh2gpx_session=" + token
        return httpx.Response(status, json={"user": subject, "via": "password"})

    call = identity(token, now-30, httpx.MockTransport(verify))
    if result == 200:
        assert asyncio.run(call)[:2] == ("password", "test")
    else:
        with pytest.raises(HTTPException) as exc:
            asyncio.run(call)
        assert exc.value.status_code == result
