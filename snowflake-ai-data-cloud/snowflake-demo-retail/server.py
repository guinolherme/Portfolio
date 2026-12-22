#!/usr/bin/env python3
"""
SnowFlow Retail & Margin Radar - Local Secure BFF Server (127.0.0.1:8796 only)
Exposes:
  - GET  /api/overview          -> Live DuckDB KPIs, Gold SKU Radar, 14d Trend, Dynamic Tables Lineage, AISQL VoC
  - POST /api/aisql/analyze     -> Live non-scripted Cortex AISQL (Sentiment/Classify/Summarize/Entity)
  - POST /api/stream/ingest     -> Live Snowpipe Streaming POS burst -> Bronze->Silver->Gold Dynamic Table refresh
  - POST /api/ml/forecast       -> Live Snowpark Python OLS+Seasonality Demand Forecast & Margin Simulator
  - POST /api/analyst/ask       -> Live Generative Text-to-SQL + Self-Healing Retail Analyst
  - POST /api/sql/execute       -> Read-Only DuckDB SQL Worksheet + 24h Result Cache
  - GET  /api/deploy-pack       -> Production Snowsight SQL / Snowpark ML / Streamlit files
  - POST /api/session/reset     -> Clean Kiosk Session Reset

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

from cortex_aisql import ALLOWED_LIVE_MODELS, SQL_PRESETS, run_live_cortex_aisql, run_retail_analyst
from db_engine import ALLOWED_REGIONS, RetailWarehouseEngine, WAREHOUSE_SIZES
from ml_forecast import run_snowpark_demand_forecast
from snowflake_native import SNOWFLAKE_DEPLOY_PACK


HOST = "127.0.0.1"
PORT = int(os.environ.get("SNOWFLOW_PORT", "8796"))
BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = (BASE_DIR / "static").resolve()
SQL_PACK_DIR = (BASE_DIR / "snowflake_sql_pack").resolve()

ENGINE = RetailWarehouseEngine()

_RATE_LOCK = threading.Lock()
_RATE_BUCKETS: dict[str, deque[float]] = {}
RATE_LIMIT_MAX = 160
RATE_LIMIT_WINDOW_S = 60.0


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


class SnowFlowHandler(BaseHTTPRequestHandler):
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
        length = int(self.headers.get("Content-Length", "0"))
        if length < 0 or length > max_bytes:
            raise ValueError("Request body size exceeds limit.")
        if length == 0:
            return {}
        raw = self.rfile.read(length)
        parsed = json.loads(raw.decode("utf-8"))
        if not isinstance(parsed, dict):
            raise ValueError("JSON body must be an object.")
        return parsed

    def _serve_static(self, req_path: str) -> None:
        rel = "index.html" if req_path in ("/", "") else req_path.lstrip("/")
        if ".." in rel or rel.startswith("/"):
            self._send_json(403, {"error": "Forbidden path."})
            return
        candidate = (STATIC_DIR / rel).resolve()
        if not str(candidate).startswith(str(STATIC_DIR) + os.sep) or not candidate.is_file():
            self._send_json(404, {"error": "Asset not found."})
            return
        ctype, _ = mimetypes.guess_type(str(candidate))
        content = candidate.read_bytes()
        self.send_response(200)
        self._set_security_headers(ctype or "application/octet-stream", len(content))
        self.end_headers()
        self.wfile.write(content)

    def _reject_method(self) -> None:
        self._send_json(405, {"error": "Method not allowed. Only GET and POST are supported."})

    def do_PUT(self) -> None:
        self._reject_method()

    def do_DELETE(self) -> None:
        self._reject_method()

    def do_PATCH(self) -> None:
        self._reject_method()

    def do_OPTIONS(self) -> None:
        self._reject_method()

    def do_TRACE(self) -> None:
        self._reject_method()

    def do_GET(self) -> None:
        client_ip = self.client_address[0]
        if not _check_rate_limit(client_ip):
            self._send_json(429, {"error": "Rate limit exceeded."})
            return

        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        qs = urllib.parse.parse_qs(parsed.query)

        try:
            if path == "/api/overview":
                region = qs.get("region", ["All Regions"])[0]
                warehouse = qs.get("warehouse", ["Small"])[0]
                data = ENGINE.get_overview(region=region, warehouse=warehouse)
                data["allowed_regions"] = ALLOWED_REGIONS
                data["warehouse_sizes"] = list(WAREHOUSE_SIZES.keys())
                data["allowed_models"] = ALLOWED_LIVE_MODELS
                data["sql_presets"] = SQL_PRESETS
                self._send_json(200, data)
                return

            if path == "/api/deploy-pack":
                self._send_json(200, {"files": SNOWFLAKE_DEPLOY_PACK})
                return

            if path == "/api/health":
                self._send_json(200, {"status": "ok", "service": "snowflow-retail", "port": PORT})
                return

            self._serve_static(path)
        except Exception as err:
            self._send_json(500, {"error": str(err)})

    def do_POST(self) -> None:
        client_ip = self.client_address[0]
        if not _check_rate_limit(client_ip):
            self._send_json(429, {"error": "Rate limit exceeded."})
            return

        path = urllib.parse.urlparse(self.path).path
        try:
            body = self._read_json_body()

            if path == "/api/aisql/analyze":
                res = run_live_cortex_aisql(
                    engine=ENGINE,
                    review_text=str(body.get("review_text", "")),
                    sku_id=str(body.get("sku_id", "SKU-104")),
                    region=str(body.get("region", "Sudeste - SP")),
                    source_channel=str(body.get("source_channel", "App Review")),
                    persist_to_warehouse=bool(body.get("persist", True)),
                    model=str(body.get("model", "gemini-3.5-flash-lite")),
                    lang=str(body.get("lang", "en")),
                )
                self._send_json(200, res)
                return

            if path == "/api/stream/ingest":
                res = ENGINE.ingest_pos_burst(
                    sku_id=str(body.get("sku_id", "SKU-101")),
                    region=str(body.get("region", "Sudeste - SP")),
                    burst_units=int(body.get("burst_units", 45)),
                    channel=str(body.get("channel", "App / Web")),
                    discount_pct=float(body.get("discount_pct", 0.05)),
                )
                self._send_json(200, res)
                return

            if path == "/api/ml/forecast":
                lt_raw = body.get("lead_time_days")
                lt_val = int(lt_raw) if lt_raw is not None and str(lt_raw).strip() != "" else None
                res = run_snowpark_demand_forecast(
                    engine=ENGINE,
                    sku_id=str(body.get("sku_id", "SKU-101")),
                    promo_lift_pct=float(body.get("promo_lift_pct", 15.0)),
                    safety_days=float(body.get("safety_days", 4.0)),
                    lead_time_override=lt_val,
                )
                self._send_json(200, res)
                return

            if path == "/api/inventory/replenish":
                res = ENGINE.replenish_inventory(
                    sku_id=str(body.get("sku_id", "SKU-101")),
                    transfer_units=int(body.get("transfer_units", 600)),
                    source_dc=str(body.get("source_dc", "CD Cajamar Hub")),
                )
                self._send_json(200, res)
                return

            if path == "/api/analyst/ask":
                res = run_retail_analyst(
                    engine=ENGINE,
                    question=str(body.get("question", "")),
                    warehouse=str(body.get("warehouse", "Small")),
                    model=str(body.get("model", "gemini-3.5-flash-lite")),
                    lang=str(body.get("lang", "en")),
                )
                self._send_json(200, res)
                return

            if path == "/api/sql/execute":
                res = ENGINE.execute_sql(
                    sql=str(body.get("sql", "")),
                    warehouse=str(body.get("warehouse", "Small")),
                    use_cache=bool(body.get("use_cache", True)),
                )
                self._send_json(200, res)
                return

            if path == "/api/session/reset":
                res = ENGINE.reset()
                self._send_json(200, res)
                return

            self._send_json(404, {"error": "Unknown API endpoint."})
        except ValueError as verr:
            self._send_json(400, {"error": str(verr)})
        except Exception as err:
            self._send_json(500, {"error": str(err)})


def main() -> None:
    _write_native_sql_pack()
    server = ThreadingHTTPServer((HOST, PORT), SnowFlowHandler)
    print(f"SnowFlow Retail & Margin Radar listening on http://{HOST}:{PORT}/", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
