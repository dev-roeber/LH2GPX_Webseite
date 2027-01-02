"""Lightweight, zero-dependency Datadog APM tracer over the local Unix domain socket.

Privacy by design: never captures request bodies, query strings, headers, IPs,
coordinates, emails, UUIDs, or SQL parameters — only route templates, HTTP
status codes, durations, and sanitized SQL verb + table/function names.
"""

from __future__ import annotations

import contextvars
import http.client
import json
import os
import queue
import random
import re
import socket
import threading
import time
from typing import Any

from .version import VERSION

_SOCKET_PATH = os.getenv("DD_TRACE_UNIX_SOCKET", "")
_SERVICE = os.getenv("DD_SERVICE", "lh2gpx-web1")
_ENV = os.getenv("DD_ENV", "prod")
_VERSION = VERSION

_TRACE_CTX: contextvars.ContextVar[tuple[int, int] | None] = contextvars.ContextVar(
    "dd_trace_ctx", default=None
)
_SQL_VERB_RE = re.compile(r"^\s*(SELECT|INSERT|UPDATE|DELETE|WITH|SET|BEGIN|COMMIT)\b", re.I)
_SQL_OBJ_RE = re.compile(r"\b(web1\.[a-z_][a-z0-9_]*)\b", re.I)

_SPAN_QUEUE: queue.Queue[dict[str, Any]] = queue.Queue(maxsize=512)
_WORKER_STARTED = False
_WORKER_LOCK = threading.Lock()


def enabled() -> bool:
    path = os.getenv("DD_TRACE_UNIX_SOCKET", _SOCKET_PATH)
    return bool(path) and os.path.exists(path)


def _new_id() -> int:
    return random.getrandbits(63) or 1


def sanitize_sql_resource(query: Any) -> str:
    """Reduce any SQL string to '<VERB> <web1.object>' without literals or PII."""
    text = str(query) if query is not None else ""
    verb_m = _SQL_VERB_RE.search(text)
    verb = verb_m.group(1).upper() if verb_m else "SQL"
    obj_m = _SQL_OBJ_RE.search(text)
    if obj_m:
        return f"{verb} {obj_m.group(1).lower()}"
    return verb


def route_template(request: Any) -> str:
    """Return only the static FastAPI route template (never raw path params or queries)."""
    route = request.scope.get("route") if hasattr(request, "scope") else None
    path = getattr(route, "path", None)
    if isinstance(path, str) and path:
        return f"{request.method} {path}"
    return f"{getattr(request, 'method', 'HTTP')} /unmatched"


class _UnixHTTPConnection(http.client.HTTPConnection):
    def __init__(self, socket_path: str, timeout: float = 1.5):
        super().__init__("localhost", timeout=timeout)
        self._socket_path = socket_path

    def connect(self) -> None:
        sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        sock.settimeout(self.timeout)
        sock.connect(self._socket_path)
        self.sock = sock


def _flush_batch(socket_path: str, spans: list[dict[str, Any]]) -> None:
    if not spans:
        return
    by_trace: dict[int, list[dict[str, Any]]] = {}
    for span in spans:
        by_trace.setdefault(span["trace_id"], []).append(span)
    payload = json.dumps(list(by_trace.values()), separators=(",", ":")).encode("utf-8")
    conn = _UnixHTTPConnection(socket_path, timeout=1.5)
    try:
        conn.request(
            "PUT",
            "/v0.3/traces",
            body=payload,
            headers={"Content-Type": "application/json"},
        )
        resp = conn.getresponse()
        resp.read()
    except OSError:
        pass
    finally:
        try:
            conn.close()
        except OSError:
            pass


def _worker(socket_path: str) -> None:
    while True:
        batch: list[dict[str, Any]] = []
        try:
            first = _SPAN_QUEUE.get(timeout=2.0)
            batch.append(first)
            deadline = time.monotonic() + 0.5
            while len(batch) < 64 and time.monotonic() < deadline:
                try:
                    batch.append(_SPAN_QUEUE.get(timeout=0.1))
                except queue.Empty:
                    break
        except queue.Empty:
            continue
        _flush_batch(socket_path, batch)


def _ensure_worker(socket_path: str) -> None:
    global _WORKER_STARTED
    if _WORKER_STARTED:
        return
    with _WORKER_LOCK:
        if _WORKER_STARTED:
            return
        t = threading.Thread(target=_worker, args=(socket_path,), name="dd-apm-flush", daemon=True)
        t.start()
        _WORKER_STARTED = True


def emit_span(span: dict[str, Any]) -> None:
    path = os.getenv("DD_TRACE_UNIX_SOCKET", _SOCKET_PATH)
    if not path or not os.path.exists(path):
        return
    _ensure_worker(path)
    try:
        _SPAN_QUEUE.put_nowait(span)
    except queue.Full:
        pass


def build_span(
    *,
    name: str,
    resource: str,
    service: str,
    span_type: str,
    start_ns: int,
    duration_ns: int,
    trace_id: int,
    span_id: int,
    parent_id: int = 0,
    error: int = 0,
    meta: dict[str, str] | None = None,
) -> dict[str, Any]:
    tags = {"env": _ENV, "version": _VERSION}
    if meta:
        tags.update(meta)
    return {
        "trace_id": trace_id,
        "span_id": span_id,
        "parent_id": parent_id,
        "name": name,
        "resource": resource,
        "service": service,
        "type": span_type,
        "start": start_ns,
        "duration": max(1, duration_ns),
        "error": 1 if error else 0,
        "meta": tags,
    }


def install_apm(app: Any) -> None:
    """Attach zero-PII FastAPI HTTP request tracing middleware."""

    @app.middleware("http")
    async def dd_apm_middleware(request: Any, call_next: Any):
        if not enabled():
            return await call_next(request)
        trace_id = _new_id()
        span_id = _new_id()
        token = _TRACE_CTX.set((trace_id, span_id))
        start_ns = time.time_ns()
        status = 500
        err = 0
        try:
            response = await call_next(request)
            status = getattr(response, "status_code", 200)
            if status >= 500:
                err = 1
            return response
        except Exception:
            err = 1
            raise
        finally:
            dur_ns = time.time_ns() - start_ns
            _TRACE_CTX.reset(token)
            res = route_template(request)
            emit_span(
                build_span(
                    name="fastapi.request",
                    resource=res,
                    service=_SERVICE,
                    span_type="web",
                    start_ns=start_ns,
                    duration_ns=dur_ns,
                    trace_id=trace_id,
                    span_id=span_id,
                    error=err,
                    meta={
                        "http.method": str(getattr(request, "method", "HTTP")),
                        "http.status_code": str(status),
                    },
                )
            )


class _TracedConnection:
    """Thin proxy around psycopg AsyncConnection that records sanitized SQL timings."""

    def __init__(self, conn: Any):
        self._conn = conn

    async def execute(self, query: Any, *args: Any, **kwargs: Any) -> Any:
        ctx = _TRACE_CTX.get()
        if ctx is None or not enabled():
            return await self._conn.execute(query, *args, **kwargs)
        trace_id, parent_id = ctx
        span_id = _new_id()
        start_ns = time.time_ns()
        err = 0
        try:
            return await self._conn.execute(query, *args, **kwargs)
        except Exception:
            err = 1
            raise
        finally:
            dur_ns = time.time_ns() - start_ns
            emit_span(
                build_span(
                    name="postgres.query",
                    resource=sanitize_sql_resource(query),
                    service=f"{_SERVICE}-postgres",
                    span_type="sql",
                    start_ns=start_ns,
                    duration_ns=dur_ns,
                    trace_id=trace_id,
                    span_id=span_id,
                    parent_id=parent_id,
                    error=err,
                    meta={"db.system": "postgresql"},
                )
            )

    def __getattr__(self, item: str) -> Any:
        return getattr(self._conn, item)


class _TracedConnectionContext:
    def __init__(self, cm: Any):
        self._cm = cm

    async def __aenter__(self) -> Any:
        conn = await self._cm.__aenter__()
        if _TRACE_CTX.get() is None or not enabled():
            return conn
        return _TracedConnection(conn)

    async def __aexit__(self, exc_type: Any, exc: Any, tb: Any) -> Any:
        return await self._cm.__aexit__(exc_type, exc, tb)


def trace_connection(cm: Any) -> Any:
    if not enabled():
        return cm
    return _TracedConnectionContext(cm)
