"""Unit tests for zero-PII Datadog APM tracing."""

from types import SimpleNamespace

from app.apm import build_span, route_template, sanitize_sql_resource


def test_sanitize_sql_resource_strips_pii_and_coordinates():
    q = (
        "SELECT ST_Y(position), ST_X(position) FROM web1.visible "
        "WHERE user_id='a71a440d-3ff7-4e2c-a377-d09b32c83010' "
        "AND lat=53.1435 AND email='devroeber@icloud.com'"
    )
    res = sanitize_sql_resource(q)
    assert res == "SELECT web1.visible"
    assert "53.1435" not in res
    assert "devroeber" not in res
    assert "a71a440d" not in res


def test_sanitize_sql_resource_handles_insert_and_functions():
    assert sanitize_sql_resource("INSERT INTO web1.points VALUES (1,2)") == "INSERT web1.points"
    assert sanitize_sql_resource("SELECT web1.admin_system_stats()") == "SELECT web1.admin_system_stats"
    assert sanitize_sql_resource("SET LOCAL statement_timeout='3000'") == "SET"


def test_route_template_never_leaks_ids_or_query_params():
    req = SimpleNamespace(
        method="GET",
        scope={"route": SimpleNamespace(path="/api/v1/sync/tracks/{track}/points")},
    )
    assert route_template(req) == "GET /api/v1/sync/tracks/{track}/points"

    unmatched = SimpleNamespace(method="POST", scope={})
    assert route_template(unmatched) == "POST /unmatched"


def test_build_span_structure():
    span = build_span(
        name="fastapi.request",
        resource="GET /api/v1/ready",
        service="lh2gpx-web1",
        span_type="web",
        start_ns=1_000_000,
        duration_ns=5_000_000,
        trace_id=123,
        span_id=456,
        meta={"http.status_code": "200"},
    )
    assert span["service"] == "lh2gpx-web1"
    assert span["resource"] == "GET /api/v1/ready"
    assert span["error"] == 0
    assert span["meta"]["http.status_code"] == "200"
