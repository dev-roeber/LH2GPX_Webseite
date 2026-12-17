"""Use the existing verifier without copying its signing secret."""
import base64
import hashlib
import json
import re
import time

import httpx
from fastapi import HTTPException


async def identity(token, since, transport=None):
    if not re.fullmatch(r"[a-zA-Z0-9_-]{1,4096}\.[a-zA-Z0-9_-]{43}", token):
        raise HTTPException(401)
    try:
        async with httpx.AsyncClient(transport=transport, trust_env=False,
                                     follow_redirects=False, timeout=4) as client:
            response = await client.get(
                "https://lh2gpx.devroeber.de/auth/me",
                headers={"Cookie": "lh2gpx_session=" + token, "Cache-Control": "no-store"})
        if response.status_code != 200:
            raise HTTPException(401 if response.status_code == 401 else 503)
        user = response.json()
        claims = json.loads(base64.urlsafe_b64decode(token.split(".")[0] + "==="))
        now = time.time()
        if not (now - 300 <= since < claims["iat"] <= now < claims["exp"]
                and user["user"] == claims["sub"] and user["via"] == claims["via"]
                and claims["sub"] and claims["via"] and claims["n"]):
            raise HTTPException(401)
        return claims["via"], claims["sub"], hashlib.sha256(token.encode()).digest()
    except httpx.HTTPError:
        raise HTTPException(503) from None
    except (ValueError, KeyError, TypeError):
        raise HTTPException(401) from None
