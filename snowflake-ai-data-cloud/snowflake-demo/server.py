#!/usr/bin/env python3
"""
SnowPulse Intelligence v2 - Local Secure BFF Server (127.0.0.1 only)
Exposes:
  - GET  /api/overview           -> Live DuckDB KPIs, Regional Risk, Quarterly Trend, Sector Matrix, Governance Diff
  - POST /api/agent/ask          -> Cortex Agent (Live Generative Text-to-SQL + Self-Healing + Hybrid RAG)
  - POST /api/sql/execute        -> Read-Only DuckDB SQL Worksheet + Query Profile + 24h Result Cache
  - POST /api/ingest/live-fx     -> Real HTTPS REST FX API -> VARIANT JSON + Cache Invalidation + Snapshot
  - POST /api/ingest/custom-event-> Custom Snowpipe Streaming JSON Webhook
  - POST /api/warehouse/zero-copy-clone -> Instant Zero-Copy Stress-Test Clone (0 MB storage duplicated)
  - POST /api/warehouse/time-travel     -> Time Travel Restore to SNAP-001
  - POST /api/rag/upload-doc     -> Secure in-memory .txt/.md policy upload into live Cortex Search
  - GET  /api/rag/docs           -> List indexed policy corpus chunks
  - GET  /api/deploy-pack        -> Production Snowsight SQL / Semantic YAML / Streamlit files
  - POST /api/session/reset      -> Cloud Space Kiosk Session Reset

TODO(security): Scoped intentionally as a single-user localhost (127.0.0.1) interactive
demo workstation. For multi-tenant production deployment, add OAuth2/OIDC authentication,
__Host- HttpOnly/Secure session cookies, synchronizer CSRF tokens, TLS, and per-tenant RBAC.
"""

from __future__ import annotations

from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
import os
from pathlib import Path
import threading
import time
import urllib.parse
from typing import Any

import httpx

from cortex_agent import (
    ALLOWED_LIVE_MODELS,
    SQL_PRESETS,
    add_custom_policy_document,
    list_indexed_docs,
    reset_uploaded_docs,
    run_cortex_agent,
)
from db_engine import ALLOWED_ROLES, WAREHOUSE_SIZES, SnowflakeWarehouseEngine
from snowflake_native import SNOWFLAKE_DEPLOY_PACK


HOST = "127.0.0.1"
PORT = int(os.environ.get("SNOWPULSE_PORT", "8795"))
BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = (BASE_DIR / "static").resolve()
SQL_PACK_DIR = (BASE_DIR / "snowflake_sql_pack").resolve()

ENGINE = SnowflakeWarehouseEngine()

_RATE_LOCK = threading.Lock()
_RATE_BUCKETS: dict[str, deque[float]] = {}
RATE_LIMIT_MAX = 140
RATE_LIMIT_WINDOW_S = 60.0

ALLOWED_FX_URLS = [
    ("https://api.frankfurter.dev/v1/latest?base=USD&symbols=BRL,EUR", "Live ECB / Frankfurter REST API"),
    ("https://open.er-api.com/v6/latest/USD", "Live Open Exchange Rates REST API"),
]


def _write_native_sql_pack() -> None:
    SQL_PACK_DIR.mkdir(parents=True, exist_ok=True)
    for item in SNOWFLAKE_DEPLOY_PACK:
        target = (SQL_PACK_DIR / Path(item["filename"]).name).resolve()
        if str(target).startswith(str(SQL_PACK_DIR) + os.sep):
            target.write_text(item["code"], encoding="utf-8")


def _check_rate_limit(client_ip: str) -> bool:
    now = time.monotonic()
    with _RATE_LOCK:
        bucket = _RATE_BUCKETS.setdefault(client_ip, deque())
        while bucket and (now - bucket[0]) > RATE_LIMIT_WINDOW_S:
            bucket.popleft()
        if len(bucket) >= RATE_LIMIT_MAX:
            return False
        bucket.append(now)
        return True


def _fetch_live_fx() -> tuple[dict[str, Any], float, str]:
    """Fetch live USD->BRL/EUR FX rates from allowlisted public REST APIs with failsafe."""
    for url, label in ALLOWED_FX_URLS:
        t0 = time.perf_counter()
        try:
            with httpx.Client(timeout=4.5) as client:
                resp = client.get(url, headers={"Accept": "application/json"})
                latency_ms = round((time.perf_counter() - t0) * 1000.0, 1)
                if resp.status_code == 200:
                    data = resp.json()
                    rates = data.get("rates", {})
                    if "BRL" in rates:
                        brl = float(rates["BRL"])
                        eur = float(rates.get("EUR", 0.948))
                        payload = {
                            "base": "USD",
                            "date": str(data.get("date") or data.get("time_last_update_utc") or "2026-12-20")[:22],
                            "rates": {"BRL": round(brl, 4), "EUR": round(eur, 4)},
                            "feed_mode": "Live HTTPS REST -> Openflow VARIANT",
                            "api_endpoint": urllib.parse.urlparse(url).netloc,
                            "latency_ms": latency_ms,
                        }
                        return payload, brl, label
        except Exception:
            continue

    fallback_brl = 5.8642
    payload = {
        "base": "USD",
        "date": "2026-12-20",
        "rates": {"BRL": fallback_brl, "EUR": 0.9495},
        "feed_mode": "Deterministic Failsafe Feed (Offline Resilient)",
        "api_endpoint": "local_failsafe_treasury_feed",
        "latency_ms": 2.4,
    }
    return payload, fallback_brl, "Treasury Failsafe Stream"


class SnowPulseHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt: str, *args: Any) -> None:
        return

    def _set_security_headers(self, content_type: str, body_len: int) -> None:
        csp = (
            "default-src 'self'; "
            "script-src 'self'; "
            "style-src 'self' https://fonts.googleapis.com; "
            "font-src 'self' https://fonts.gstatic.com; "
            "img-src 'self' data:; "
            "connect-src 'self'; "
            "object-src 'none'; "
            "base-uri 'self'; "
            "frame-ancestors 'none';"
        )
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(body_len))
        self.send_header("Content-Security-Policy", csp)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        self.send_header("Cache-Control", "no-store")

    def _send_json(self, status: int, payload: dict[str, Any]) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self._set_security_headers("application/json; charset=utf-8", len(raw))
        self.end_headers()
        self.wfile.write(raw)

    def _read_json_body(self, max_bytes: int = 80_000) -> dict[str, Any]:
        cl_str = self.headers.get("Content-Length", "0")
        try:
            length = int(cl_str)
        except ValueError:
            raise ValueError("Invalid Content-Length header.")
        if length < 0 or length > max_bytes:
            raise ValueError("Request body size out of permitted bounds.")
        if length == 0:
            return {}
        raw = self.rfile.read(length)
        data = json.loads(raw.decode("utf-8"))
        if not isinstance(data, dict):
            raise ValueError("JSON body must be an object.")
        return data

    def _serve_static(self, req_path: str) -> None:
        rel = "index.html" if req_path in ("/", "") else req_path.lstrip("/")
        parts = [p for p in Path(rel).parts if p not in ("", ".")]
        if any(p == ".." for p in parts):
            self._send_json(403, {"error": "Access denied."})
            return
        candidate = (STATIC_DIR / Path(*parts)).resolve()
        if not str(candidate).startswith(str(STATIC_DIR) + os.sep) or not candidate.is_file():
            self._send_json(404, {"error": "Resource not found."})
            return
        ctype, _ = mimetypes.guess_type(str(candidate))
        if not ctype:
            ctype = "application/octet-stream"
        elif ctype.startswith("text/") or ctype in ("application/javascript", "application/json", "image/svg+xml"):
            ctype = f"{ctype}; charset=utf-8"
        raw = candidate.read_bytes()
        self.send_response(200)
        self._set_security_headers(ctype, len(raw))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        if path.startswith("/api/"):
            if not _check_rate_limit(self.client_address[0]):
                self._send_json(429, {"error": "Rate limit exceeded."})
                return
            qs = urllib.parse.parse_qs(parsed.query)
            role = qs.get("role", ["ACCOUNTADMIN_CRO"])[0]
            pack = qs.get("pack", ["fsi"])[0]
            warehouse = qs.get("warehouse", ["XS"])[0]
            try:
                if path == "/api/health":
                    self._send_json(200, {"status": "ok", "engine": "duckdb", "models": list(ALLOWED_LIVE_MODELS.keys()), "roles": list(ALLOWED_ROLES.keys())})
                elif path == "/api/overview":
                    data = ENGINE.get_overview(role=role, pack=pack, warehouse=warehouse)
                    data["indexed_docs"] = list_indexed_docs()
                    self._send_json(200, data)
                elif path == "/api/sql-presets":
                    presets = SQL_PRESETS.get(pack, SQL_PRESETS["fsi"])
                    self._send_json(200, {"pack": pack, "presets": presets, "warehouses": WAREHOUSE_SIZES, "roles": ALLOWED_ROLES})
                elif path == "/api/deploy-pack":
                    self._send_json(200, {"files": SNOWFLAKE_DEPLOY_PACK})
                elif path == "/api/rag/docs":
                    self._send_json(200, {"docs": list_indexed_docs()})
                else:
                    self._send_json(404, {"error": "API endpoint not found."})
            except ValueError as ve:
                self._send_json(400, {"error": str(ve)})
            except Exception:
                self._send_json(500, {"error": "Internal warehouse processing error."})
            return
        self._serve_static(path)

    def do_POST(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        if not path.startswith("/api/"):
            self._send_json(405, {"error": "Method not allowed."})
            return
        if not _check_rate_limit(self.client_address[0]):
            self._send_json(429, {"error": "Rate limit exceeded."})
            return
        try:
            body = self._read_json_body()
            if path == "/api/agent/ask":
                res = run_cortex_agent(
                    engine=ENGINE,
                    question=str(body.get("question", "")),
                    role=str(body.get("role", "ACCOUNTADMIN_CRO")),
                    pack=str(body.get("pack", "fsi")),
                    warehouse=str(body.get("warehouse", "XS")),
                    model_choice=str(body.get("model_choice", "gemini-3.5-flash-lite")),
                    audience=str(body.get("audience", "cfo")),
                    force_live_sql=bool(body.get("force_live_sql", False)),
                    lang=str(body.get("lang", "en")),
                )
                self._send_json(200, res)
            elif path == "/api/sql/execute":
                res = ENGINE.execute_query(
                    sql=str(body.get("sql", "")),
                    role=str(body.get("role", "ACCOUNTADMIN_CRO")),
                    warehouse=str(body.get("warehouse", "XS")),
                    bypass_cache=bool(body.get("bypass_cache", False)),
                )
                self._send_json(200, res)
            elif path == "/api/ingest/live-fx":
                payload, brl_rate, source_label = _fetch_live_fx()
                ingested = ENGINE.ingest_openflow_event(
                    source_system=source_label,
                    event_type="FX_MARKET_TICK",
                    payload=payload,
                    fx_rate_brl=brl_rate,
                )
                self._send_json(200, ingested)
            elif path == "/api/ingest/custom-event":
                region = str(body.get("region", "Nordeste"))[:40]
                sector = str(body.get("sector", "Logistics & Ports"))[:50]
                severity = str(body.get("severity", "HIGH"))[:20]
                delta_bps = int(body.get("delta_bps", 45))
                if delta_bps < -500 or delta_bps > 1500:
                    raise ValueError("delta_bps must be between -500 and 1500.")
                payload = {
                    "region": region,
                    "sector": sector,
                    "severity": severity,
                    "trigger_rule": "BACEN_RES_4966_LIVE_WEBHOOK",
                    "delta_bps": delta_bps,
                    "source_protocol": "Snowpipe Streaming REST API",
                }
                ingested = ENGINE.ingest_openflow_event(
                    source_system="Custom Webhook REST API",
                    event_type="CREDIT_ALERT",
                    payload=payload,
                )
                self._send_json(200, ingested)
            elif path == "/api/warehouse/zero-copy-clone":
                shock = int(body.get("rate_shock_bps", 200))
                res = ENGINE.run_zero_copy_clone_stress_test(rate_shock_bps=shock)
                self._send_json(200, res)
            elif path == "/api/warehouse/time-travel":
                res = ENGINE.time_travel_restore_baseline()
                self._send_json(200, res)
            elif path == "/api/rag/upload-doc":
                res = add_custom_policy_document(
                    title=str(body.get("title", "Custom Policy Document")),
                    content=str(body.get("content", "")),
                    pack=str(body.get("pack", "fsi")),
                )
                self._send_json(200, res)
            elif path == "/api/session/reset":
                reset_uploaded_docs()
                res = ENGINE.reset_session()
                self._send_json(200, res)
            else:
                self._send_json(404, {"error": "API endpoint not found."})
        except ValueError as ve:
            self._send_json(400, {"error": str(ve)})
        except Exception:
            self._send_json(500, {"error": "Unable to complete request."})

    def do_PUT(self) -> None:
        self._send_json(405, {"error": "Method not allowed."})

    def do_DELETE(self) -> None:
        self._send_json(405, {"error": "Method not allowed."})

    def do_TRACE(self) -> None:
        self._send_json(405, {"error": "Method not allowed."})


def main() -> None:
    _write_native_sql_pack()
    server = ThreadingHTTPServer((HOST, PORT), SnowPulseHandler)
    print(f"SnowPulse Intelligence v2 running at http://{HOST}:{PORT}/")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
