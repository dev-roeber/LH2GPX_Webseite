import asyncio
import json
import sys
from hashlib import sha256

from fastapi import HTTPException, Request

from .guests import LIMITS


def install(router, guests, guard, cookie_name):
    @router.post("/guest/preview")
    async def preview(request: Request):
        guard(request)
        token = request.cookies.get(cookie_name, "")
        deadline = guests.start(token, upload_bytes=0, expanded_bytes=0, points=0)
        session = guests.sessions[sha256(token.encode()).digest()]
        process = None
        try:
            async with asyncio.timeout(deadline-guests.clock()):
                data = bytearray()
                async for block in request.stream():
                    if len(data)+len(block)>LIMITS["upload_bytes"]:
                        raise HTTPException(413)
                    data.extend(block)
                process = await asyncio.create_subprocess_exec(
                    sys.executable, "-m", "app.guest_job", stdin=asyncio.subprocess.PIPE,
                    stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL,
                    env={"PYTHONDONTWRITEBYTECODE":"1"})
                session.process = process
                out, _ = await process.communicate(bytes(data))
                if process.returncode:
                    raise HTTPException(422)
                return json.loads(out)
        except TimeoutError:
            raise HTTPException(408) from None
        finally:
            if process and process.returncode is None:
                process.kill()
                await process.wait()
            session.deadline = 0
            session.process = None
