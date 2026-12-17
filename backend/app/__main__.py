import logging

import uvicorn

from .api import create_app

logging.basicConfig(level=logging.INFO, format="%(message)s")
logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)
logging.getLogger("uvicorn").setLevel(logging.CRITICAL)
uvicorn.run(create_app(), host="0.0.0.0", port=8000, access_log=False,
            log_config=None, proxy_headers=False, server_header=False,
            ws="none", limit_concurrency=64, timeout_keep_alive=5)
