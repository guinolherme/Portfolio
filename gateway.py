#!/usr/bin/env python3
"""
Unified Portfolio Gateway & Process Supervisor.

Serves Guilherme Lira's interactive demos and executive deck behind a single HTTP port:
  - /               -> Portfolio landing hub (static HTML/CSS, zero inline scripts)
  - /pulse/         -> SnowPulse Intelligence (FSI / BACEN 4.966 / LGPD)
  - /solis/         -> Solis Ops Ledger (Omnichannel Retail / ML & AISQL)
  - /shield/        -> SnowShield Enclave (Cross-Cloud Clean Room / AWS x GCP)
  - /deck/          -> 11-Slide Interactive Executive Deck + PDF download
  - /psico/         -> PsicoGestao (static clinical sandbox, Web Crypto AES-GCM)
  - /graph/         -> GraphGuard (static W3C SHACL knowledge graph explorer)
  - /briefings/     -> BriefingOps (static executive briefing program console)
  - /atelier/       -> Atelier Lens (static retail lookbook & styling studio)
  - /healthz        -> Liveness probe (200 JSON when all upstreams are ready)

Security posture:
  - All 4 child apps bind strictly to 127.0.0.1 on internal ports (never exposed directly).
  - Gateway defaults to BIND_HOST=127.0.0.1 for local usage and testing. Set BIND_HOST=0.0.0.0
    only inside an isolated container runtime (Render / Hugging Face Spaces).
  - Strict HTTP method allow-list (GET, HEAD, POST), strict path-prefix allow-list,
    per-IP sliding-window rate limiting, 512 KB request body cap, and hop-by-hop header stripping.
  - Strict CSP (no unsafe-inline / unsafe-eval), X-Content-Type-Options: nosniff,
    Referrer-Policy: no-referrer, Permissions-Policy, Cache-Control: no-store.
  - Optional ALLOW_HF_IFRAME=1 relaxes frame-ancestors solely to Hugging Face Spaces origins;
    defaults to X-Frame-Options: DENY and frame-ancestors 'none'.
  - No API keys are required or stored. If GEMINI_API_KEY is unset, all 3 demos run in live
    deterministic mode (in-memory DuckDB 1.5.2 OLAP + Python math/privacy engines).

TODO(security): Intentionally unauthenticated public portfolio showcase operating exclusively
on synthetic, read-only/ephemeral in-memory datasets with zero user accounts or PII. For any
multi-tenant production workload, add OAuth2/OIDC auth, __Host- HttpOnly/Secure session cookies,
synchronizer CSRF tokens, TLS termination (handled upstream by Render/HF), and persistent RBAC.
"""

from __future__ import annotations

from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import signal
import socket
import subprocess
import sys
import threading
import time
from typing import Any
from urllib.parse import urlsplit

import httpx

ROOT = Path(__file__).resolve().parent
SUITE = ROOT / "snowflake-ai-data-cloud"
HUB_DIR = ROOT / "hub"
APPS_DIR = ROOT / "apps"
SHOTS_DIR = ROOT / "docs" / "screenshots"

# Default strictly to 127.0.0.1; container runtimes override via BIND_HOST=0.0.0.0.
BIND_HOST = os.environ.get("BIND_HOST", "127.0.0.1").strip() or "127.0.0.1"
PORT = int(os.environ.get("PORT", "8080"))
INTERNAL_BASE = int(os.environ.get("INTERNAL_PORT_BASE", "18795"))
ALLOW_HF_IFRAME = os.environ.get("ALLOW_HF_IFRAME", "0").strip() == "1"
MAX_BODY_BYTES = 512 * 1024

UPSTREAMS: dict[str, dict[str, Any]] = {
    "pulse": {
        "port": INTERNAL_BASE,
        "cwd": SUITE / "snowflake-demo",
        "script": SUITE / "snowflake-demo" / "server.py",
        "env_var": "SNOWPULSE_PORT",
    },
    "solis": {
        "port": INTERNAL_BASE + 1,
        "cwd": SUITE / "snowflake-demo-retail",
        "script": SUITE / "snowflake-demo-retail" / "server.py",
        "env_var": "SNOWFLOW_PORT",
    },
    "shield": {
        "port": INTERNAL_BASE + 2,
        "cwd": SUITE / "snowflake-demo-cleanroom",
        "script": SUITE / "snowflake-demo-cleanroom" / "server.py",
        "env_var": "SNOWSHIELD_PORT",
    },
    "deck": {
        "port": INTERNAL_BASE + 3,
        "cwd": SUITE / "deck",
        "script": SUITE / "deck" / "server.py",
        "env_var": "DECK_PORT",
    },
}

STATIC_APPS = frozenset({
    "psico",
    "graph",
    "briefings",
    "atelier",
})

STATIC_EXTS: dict[str, str] = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".svg": "image/svg+xml",
    ".webp": "image/webp",
}

MOUNT_SLUGS = frozenset(UPSTREAMS) | STATIC_APPS

ALLOWED_SHOTS = frozenset({
    "demo1_main.png",
    "demo2_ledger.png",
    "demo2_drawer.png",
    "demo3_topology.png",
    "app_psico.png",
    "app_graph.png",
    "app_briefings.png",
    "app_atelier.png",
})

HOP_BY_HOP = frozenset({
    "connection",
    "keep-alive",
    "proxy-authenticate",
    "proxy-authorization",
    "te",
    "trailers",
    "transfer-encoding",
    "upgrade",
    "host",
})

_CHILDREN: dict[str, subprocess.Popen[bytes]] = {}
_CHILDREN_LOCK = threading.Lock()
_RATE_LOCK = threading.Lock()
_RATE_BUCKETS: dict[tuple[str, str], deque[float]] = {}
_HTTP_CLIENT = httpx.Client(timeout=httpx.Timeout(25.0, connect=3.0), follow_redirects=False)


def _check_rate_limit(client_ip: str, method: str) -> bool:
    bucket_kind = "post" if method == "POST" else "read"
    limit = 60 if bucket_kind == "post" else 300
    window_s = 60.0
    now = time.monotonic()
    key = (client_ip, bucket_kind)
    with _RATE_LOCK:
        dq = _RATE_BUCKETS.get(key)
        if dq is None:
            dq = deque()
            _RATE_BUCKETS[key] = dq
        while dq and (now - dq[0]) > window_s:
            dq.popleft()
        if len(dq) >= limit:
            return False
        dq.append(now)
        if len(_RATE_BUCKETS) > 4096:
            stale = [k for k, v in _RATE_BUCKETS.items() if not v or (now - v[-1]) > window_s]
            for k in stale:
                del _RATE_BUCKETS[k]
    return True


def _frame_policy() -> tuple[str, str | None]:
    if ALLOW_HF_IFRAME:
        return "frame-ancestors 'self' https://huggingface.co https://*.hf.space", None
    return "frame-ancestors 'none'", "DENY"


def _hub_csp() -> str:
    frame_anc, _ = _frame_policy()
    return (
        "default-src 'self'; "
        "script-src 'none'; "
        "style-src 'self' https://fonts.googleapis.com; "
        "font-src 'self' https://fonts.gstatic.com; "
        "img-src 'self' data:; "
        "object-src 'none'; "
        "base-uri 'self'; "
        f"{frame_anc};"
    )


def _static_app_csp() -> str:
    frame_anc, _ = _frame_policy()
    return (
        "default-src 'self'; "
        "script-src 'self'; "
        "style-src 'self' https://fonts.googleapis.com; "
        "font-src 'self' https://fonts.gstatic.com; "
        "img-src 'self' data:; "
        "connect-src 'self'; "
        "object-src 'none'; "
        "base-uri 'self'; "
        f"{frame_anc};"
    )


def _is_port_open(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.settimeout(0.3)
        return sock.connect_ex(("127.0.0.1", port)) == 0


def _spawn_upstream(name: str) -> None:
    cfg = UPSTREAMS[name]
    script = cfg["script"].resolve()
    cwd = cfg["cwd"].resolve()
    if not str(script).startswith(str(SUITE) + os.sep):
        raise RuntimeError(f"Refusing upstream outside suite directory: {name}")
    env = {
        "PATH": os.environ.get("PATH", "/usr/local/bin:/usr/bin:/bin"),
        "PYTHONUNBUFFERED": "1",
        cfg["env_var"]: str(cfg["port"]),
    }
    gemini_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if gemini_key:
        env["GEMINI_API_KEY"] = gemini_key
    t0 = time.monotonic()
    print(f"[gateway] starting {name} on 127.0.0.1:{cfg['port']}...", flush=True)
    proc = subprocess.Popen([sys.executable, str(script)], cwd=str(cwd), env=env)
    with _CHILDREN_LOCK:
        _CHILDREN[name] = proc
    deadline = time.monotonic() + 120.0
    while time.monotonic() < deadline:
        if proc.poll() is not None:
            print(f"[gateway] ERROR: {name} exited with code {proc.returncode}", flush=True)
            return
        if _is_port_open(cfg["port"]):
            print(f"[gateway] ready: {name} ({time.monotonic() - t0:.2f}s)", flush=True)
            return
        time.sleep(0.1)
    print(f"[gateway] WARNING: timed out waiting for {name} after 120s", flush=True)


def start_upstreams_background() -> None:
    """Start deck immediately, then launch DuckDB demos sequentially to stay fast under 0.1 vCPU / 512 MB."""
    _spawn_upstream("deck")

    def _boot_demos() -> None:
        for name in ("pulse", "solis", "shield"):
            _spawn_upstream(name)

    threading.Thread(target=_boot_demos, name="demo-bootstrap", daemon=True).start()


def stop_upstreams(*_args: Any) -> None:
    with _CHILDREN_LOCK:
        procs = list(_CHILDREN.values())
        _CHILDREN.clear()
    for proc in procs:
        if proc.poll() is None:
            proc.terminate()
    deadline = time.monotonic() + 5.0
    for proc in procs:
        remaining = max(0.0, deadline - time.monotonic())
        if proc.poll() is None:
            try:
                proc.wait(timeout=remaining)
            except subprocess.TimeoutExpired:
                proc.kill()


class PortfolioGatewayHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "PortfolioGateway/1.0"

    def log_message(self, fmt: str, *args: Any) -> None:
        return

    def _client_ip(self) -> str:
        fwd = self.headers.get("X-Forwarded-For", "").split(",")[0].strip()
        if fwd and len(fwd) <= 64:
            return fwd
        return self.client_address[0] if self.client_address else "unknown"

    def _send_bytes(
        self,
        status: int,
        body: bytes,
        content_type: str,
        *,
        csp: str | None = None,
        extra_headers: dict[str, str] | None = None,
        head_only: bool = False,
    ) -> None:
        _, xfo = _frame_policy()
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        if not (extra_headers and "Content-Length" in extra_headers):
            self.send_header("Content-Length", str(len(body)))
        self.send_header("Content-Security-Policy", csp or _hub_csp())
        self.send_header("X-Content-Type-Options", "nosniff")
        if xfo:
            self.send_header("X-Frame-Options", xfo)
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        self.send_header("Cache-Control", "no-store")
        if extra_headers:
            for k, v in extra_headers.items():
                self.send_header(k, v)
        self.end_headers()
        if not head_only and body:
            self.wfile.write(body)

    def _send_json(self, status: int, payload: dict[str, Any], head_only: bool = False) -> None:
        raw = json.dumps(payload).encode("utf-8")
        self._send_bytes(status, raw, "application/json; charset=utf-8", head_only=head_only)

    def _serve_static_file(self, base_dir: Path, filename: str, content_type: str, head_only: bool) -> None:
        safe_name = os.path.basename(filename)
        candidate = (base_dir / safe_name).resolve()
        if not str(candidate).startswith(str(base_dir.resolve()) + os.sep) or not candidate.is_file():
            self._send_bytes(404, b"Not Found", "text/plain; charset=utf-8", head_only=head_only)
            return
        self._send_bytes(200, candidate.read_bytes(), content_type, head_only=head_only)

    def _serve_static_app_file(self, slug: str, remainder: str, head_only: bool) -> None:
        if slug not in STATIC_APPS:
            self._send_bytes(404, b"Not Found", "text/plain; charset=utf-8", head_only=head_only)
            return
        rel = remainder or "index.html"
        if rel.endswith("/"):
            rel += "index.html"
        if "\x00" in rel or "\\" in rel or rel.startswith("/"):
            self._send_bytes(400, b"Bad Request", "text/plain; charset=utf-8", head_only=head_only)
            return
        segments = [seg for seg in rel.split("/") if seg]
        if not segments or any(seg in (".", "..") for seg in segments):
            self._send_bytes(400, b"Bad Request", "text/plain; charset=utf-8", head_only=head_only)
            return
        app_root = os.path.realpath(str(APPS_DIR / slug))
        candidate = os.path.realpath(os.path.join(app_root, *segments))
        if not candidate.startswith(app_root + os.sep) or not os.path.isfile(candidate):
            self._send_bytes(404, b"Not Found", "text/plain; charset=utf-8", head_only=head_only)
            return
        ext = Path(candidate).suffix.lower()
        content_type = STATIC_EXTS.get(ext)
        if content_type is None:
            self._send_bytes(404, b"Not Found", "text/plain; charset=utf-8", head_only=head_only)
            return
        self._send_bytes(
            200,
            Path(candidate).read_bytes(),
            content_type,
            csp=_static_app_csp(),
            head_only=head_only,
        )

    def _handle(self, method: str) -> None:
        head_only = method == "HEAD"
        if not _check_rate_limit(self._client_ip(), method):
            self._send_json(429, {"error": "Rate limit exceeded. Please wait a moment."}, head_only=head_only)
            return

        parts = urlsplit(self.path)
        raw_path = parts.path or "/"
        query = parts.query

        # Reject path traversal or backslashes immediately.
        if "\\" in raw_path or ".." in raw_path.split("/"):
            self._send_bytes(400, b"Bad Request", "text/plain; charset=utf-8", head_only=head_only)
            return

        # Health probe (200 as soon as gateway + deck are live; individual demos warm up sequentially)
        if raw_path == "/healthz" and method in ("GET", "HEAD"):
            ready = {k: _is_port_open(v["port"]) for k, v in UPSTREAMS.items()}
            mode = "live_llm" if os.environ.get("GEMINI_API_KEY", "").strip() else "deterministic_sandbox"
            self._send_json(
                200,
                {
                    "ok": True,
                    "all_ready": all(ready.values()),
                    "mode": mode,
                    "services": ready,
                    "static_apps": sorted(STATIC_APPS),
                },
                head_only=head_only,
            )
            return

        # Portfolio landing hub & static assets
        if raw_path in ("/", "/index.html") and method in ("GET", "HEAD"):
            self._serve_static_file(HUB_DIR, "index.html", "text/html; charset=utf-8", head_only)
            return
        if raw_path == "/favicon.ico" and method in ("GET", "HEAD"):
            self._send_bytes(204, b"", "image/x-icon", head_only=True)
            return

        if raw_path == "/hub.css" and method in ("GET", "HEAD"):
            self._serve_static_file(HUB_DIR, "hub.css", "text/css; charset=utf-8", head_only)
            return
        if raw_path.startswith("/screenshots/") and method in ("GET", "HEAD"):
            fname = raw_path[len("/screenshots/"):]
            if fname in ALLOWED_SHOTS:
                self._serve_static_file(SHOTS_DIR, fname, "image/png", head_only)
                return
            self._send_bytes(404, b"Not Found", "text/plain; charset=utf-8", head_only=head_only)
            return

        # Exact trailing-slash redirect for allow-listed app mount points (zero open redirect)
        bare_slug = raw_path[1:] if raw_path.startswith("/") and "/" not in raw_path[1:] else ""
        if bare_slug in MOUNT_SLUGS and method in ("GET", "HEAD"):
            self._send_bytes(
                301,
                b"",
                "text/plain; charset=utf-8",
                extra_headers={"Location": f"/{bare_slug}/"},
                head_only=True,
            )
            return

        stripped = raw_path.lstrip("/")
        slug, _, remainder = stripped.partition("/")

        # Route static clean-room portfolio apps (zero extra runtime processes / RAM)
        if slug in STATIC_APPS:
            if method not in ("GET", "HEAD"):
                self._send_bytes(
                    405,
                    b"Method Not Allowed",
                    "text/plain; charset=utf-8",
                    extra_headers={"Allow": "GET, HEAD"},
                )
                return
            self._serve_static_app_file(slug, remainder, head_only)
            return

        # Route to allow-listed internal 127.0.0.1 upstream
        cfg = UPSTREAMS.get(slug)
        if cfg is None:
            self._send_bytes(404, b"Not Found", "text/plain; charset=utf-8", head_only=head_only)
            return

        upstream_path = "/" + remainder
        req_body = b""
        if method == "POST":
            try:
                content_len = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                self._send_json(400, {"error": "Invalid Content-Length"})
                return
            if content_len < 0 or content_len > MAX_BODY_BYTES:
                self._send_json(413, {"error": "Request payload too large"})
                return
            req_body = self.rfile.read(content_len) if content_len > 0 else b""

        fwd_headers: dict[str, str] = {}
        for k, v in self.headers.items():
            if k.lower() in HOP_BY_HOP or k.lower() == "content-length":
                continue
            fwd_headers[k] = v

        # Hardcoded loopback scheme + host + allow-listed integer port (prevents SSRF)
        upstream_url = httpx.URL(
            scheme="http",
            host="127.0.0.1",
            port=cfg["port"],
            raw_path=upstream_path.encode("utf-8", errors="ignore"),
            query=query.encode("utf-8", errors="ignore") if query else None,
        )
        try:
            resp = _HTTP_CLIENT.request(method, upstream_url, headers=fwd_headers, content=req_body if method == "POST" else None)
        except httpx.HTTPError:
            if method in ("GET", "HEAD") and upstream_path in ("/", "/index.html"):
                warming = (
                    b'<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8" />'
                    b'<meta name="viewport" content="width=device-width, initial-scale=1.0" />'
                    b'<meta http-equiv="refresh" content="2" />'
                    b'<title>Starting Demo Sandbox...</title>'
                    b'<link rel="stylesheet" href="/hub.css" /></head><body>'
                    b'<main class="wrap"><section class="hero">'
                    b'<div class="eyebrow">COLD START &middot; FREE TIER SANDBOX</div>'
                    b'<h1>Warming up the DuckDB demo engine...</h1>'
                    b'<p class="lead">This page refreshes automatically every 2 seconds. '
                    b'All datasets are 100% synthetic and initialize in memory on first boot.</p>'
                    b'<a class="btn btn-secondary" href="/">Back to Portfolio Hub</a>'
                    b'</section></main></body></html>'
                )
                self._send_bytes(503, warming, "text/html; charset=utf-8", extra_headers={"Retry-After": "2"}, head_only=head_only)
                return
            self._send_json(503, {"error": "Demo engine is warming up. Please retry in a few seconds."}, head_only=head_only)
            return

        content = resp.content
        ctype = resp.headers.get("content-type", "application/octet-stream")
        upstream_csp = resp.headers.get("content-security-policy")
        if upstream_csp and ALLOW_HF_IFRAME:
            upstream_csp = upstream_csp.replace(
                "frame-ancestors 'none'",
                "frame-ancestors 'self' https://huggingface.co https://*.hf.space",
            )
        extra: dict[str, str] = {}
        if "content-disposition" in resp.headers:
            extra["Content-Disposition"] = resp.headers["content-disposition"]
        if head_only and "content-length" in resp.headers:
            extra["Content-Length"] = resp.headers["content-length"]

        self._send_bytes(
            resp.status_code,
            content,
            ctype,
            csp=upstream_csp,
            extra_headers=extra,
            head_only=head_only,
        )

    def do_GET(self) -> None:
        self._handle("GET")

    def do_HEAD(self) -> None:
        self._handle("HEAD")

    def do_POST(self) -> None:
        self._handle("POST")

    def _reject_method(self) -> None:
        self._send_bytes(405, b"Method Not Allowed", "text/plain; charset=utf-8", extra_headers={"Allow": "GET, HEAD, POST"})

    do_PUT = _reject_method
    do_DELETE = _reject_method
    do_PATCH = _reject_method
    do_OPTIONS = _reject_method
    do_TRACE = _reject_method


def main() -> None:
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    signal.signal(signal.SIGINT, lambda *_: sys.exit(0))
    start_upstreams_background()
    server = ThreadingHTTPServer((BIND_HOST, PORT), PortfolioGatewayHandler)
    mode = "live LLM" if os.environ.get("GEMINI_API_KEY", "").strip() else "deterministic sandbox (no API key)"
    print(f"Portfolio Gateway live at http://{BIND_HOST}:{PORT}/ [{mode}]", flush=True)
    try:
        server.serve_forever()
    finally:
        server.server_close()
        _HTTP_CLIENT.close()
        stop_upstreams()


if __name__ == "__main__":
    main()
