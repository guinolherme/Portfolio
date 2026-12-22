#!/usr/bin/env python3
"""
SnowShield Clean Room & Data Monetization - Local Secure BFF Server (127.0.0.1:8797 only)
Exposes:
  - GET  /api/overview               -> Enclave Dual-Party Metadata, Privacy Budget, Audit Log, Default ROAS Run
  - POST /api/cleanroom/run-template -> Runs approved Clean Room template with real k-anonymity + Laplace DP
  - POST /api/firewall/test          -> Tests any SQL / red-team attack against Join & Aggregation Privacy Firewall
  - POST /api/advisor/ask            -> Live Cortex Clean Room Advisor (Gemini BFF + active PII refusal guard)
  - POST /api/roi/calculate          -> Multi-Cloud Zero-Copy TCO & Snowflake Marketplace Monetization Calculator
  - GET  /api/deploy-pack            -> 4 Native Snowflake Clean Room / Horizon Policy / Marketplace files
  - POST /api/session/reset          -> Resets Privacy Budget (10.0 epsilon) and Audit Log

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

from cleanroom_engine import (
    ALLOWED_LIVE_MODELS,
    APPROVED_TEMPLATES,
    FIREWALL_TEST_PRESETS,
    calculate_multicloud_roi,
    evaluate_firewall_sql,
    run_approved_template,
    run_cleanroom_advisor,
    run_firewall_benchmark_suite,
)
from db_engine import CleanRoomEnclaveEngine
from snowflake_native import SNOWFLAKE_DEPLOY_PACK


HOST = "127.0.0.1"
PORT = int(os.environ.get("SNOWSHIELD_PORT", "8797"))
BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = (BASE_DIR / "static").resolve()
SQL_PACK_DIR = (BASE_DIR / "snowflake_sql_pack").resolve()

ENGINE = CleanRoomEnclaveEngine()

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


class SnowShieldHandler(BaseHTTPRequestHandler):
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

        path = urllib.parse.urlparse(self.path).path
        try:
            if path == "/api/overview":
                meta = ENGINE.get_enclave_metadata()
                meta["templates"] = [
                    {"id": k, "title": v["title"], "description": v["description"]}
                    for k, v in APPROVED_TEMPLATES.items()
                ]
                meta["firewall_presets"] = FIREWALL_TEST_PRESETS
                meta["allowed_models"] = ALLOWED_LIVE_MODELS
                meta["default_roi"] = calculate_multicloud_roi()
                self._send_json(200, meta)
                return

            if path == "/api/deploy-pack":
                self._send_json(200, {"files": SNOWFLAKE_DEPLOY_PACK})
                return

            if path == "/api/health":
                self._send_json(200, {"status": "ok", "service": "snowshield-cleanroom", "port": PORT})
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

            if path == "/api/cleanroom/run-template":
                res = run_approved_template(
                    engine=ENGINE,
                    template_id=str(body.get("template_id", "attribution_roas")),
                    k_threshold=int(body.get("k_threshold", 50)),
                    epsilon=float(body.get("epsilon", 1.0)),
                    apply_dp=bool(body.get("apply_dp", True)),
                )
                self._send_json(200, res)
                return

            if path == "/api/firewall/test":
                res = evaluate_firewall_sql(
                    engine=ENGINE,
                    sql=str(body.get("sql", "")),
                    k_threshold=int(body.get("k_threshold", 50)),
                )
                self._send_json(200, res)
                return

            if path == "/api/firewall/run-suite":
                res = run_firewall_benchmark_suite(
                    engine=ENGINE,
                    k_threshold=int(body.get("k_threshold", 50)),
                )
                self._send_json(200, res)
                return

            if path == "/api/advisor/ask":
                res = run_cleanroom_advisor(
                    engine=ENGINE,
                    question=str(body.get("question", "")),
                    k_threshold=int(body.get("k_threshold", 50)),
                    epsilon=float(body.get("epsilon", 1.0)),
                    model=str(body.get("model", "gemini-3.5-flash-lite")),
                    lang=str(body.get("lang", "en")),
                )
                self._send_json(200, res)
                return

            if path == "/api/roi/calculate":
                res = calculate_multicloud_roi(
                    dataset_tb=float(body.get("dataset_tb", 12.0)),
                    partner_count=int(body.get("partner_count", 6)),
                    daily_syncs=int(body.get("daily_syncs", 4)),
                    price_per_partner_monthly_usd=float(body.get("price_per_partner_monthly_usd", 4500.0)),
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
    server = ThreadingHTTPServer((HOST, PORT), SnowShieldHandler)
    print(f"SnowShield Clean Room & Data Monetization listening on http://{HOST}:{PORT}/", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
