#!/usr/bin/env python3
"""
Snowflake Executive Master Deck - Local Loopback Preview Server (127.0.0.1:8798)
Strict static file containment, GET/HEAD allowlist, OWASP security headers & CSP.
"""

import http.server
import mimetypes
import os
import socketserver
from urllib.parse import urlparse

HOST = "127.0.0.1"
PORT = int(os.environ.get("DECK_PORT", "8798"))
ROOT_DIR = os.path.realpath(os.path.dirname(os.path.abspath(__file__)))
ALLOWED_EXTENSIONS = {".html", ".css", ".js", ".png", ".svg", ".pdf", ".json"}


class SecureDeckHandler(http.server.BaseHTTPRequestHandler):
    server_version = "SnowflakeDeck/1.0"

    def _send_security_headers(self, content_type: str, content_len: int, pdf_name: str | None = None) -> None:
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(content_len))
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; "
            "script-src 'self'; "
            "style-src 'self' https://fonts.googleapis.com; "
            "font-src 'self' https://fonts.gstatic.com; "
            "img-src 'self' data:; "
            "object-src 'none'; "
            "frame-ancestors 'none';",
        )
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        self.send_header("Cache-Control", "no-store")
        if pdf_name:
            self.send_header("Content-Disposition", f'attachment; filename="{pdf_name}"')

    def _resolve_safe_path(self, raw_path: str) -> str | None:
        parsed = urlparse(raw_path).path
        rel = "index.html" if parsed in ("/", "") else parsed.lstrip("/")
        if "\\" in rel or ".." in rel.split("/"):
            return None
        candidate = os.path.realpath(os.path.join(ROOT_DIR, rel))
        if not candidate.startswith(ROOT_DIR + os.sep):
            return None
        if not os.path.isfile(candidate):
            return None
        ext = os.path.splitext(candidate)[1].lower()
        if ext not in ALLOWED_EXTENSIONS:
            return None
        return candidate

    def _serve(self, head_only: bool = False) -> None:
        filepath = self._resolve_safe_path(self.path)
        if not filepath:
            body = b"Not Found"
            self.send_response(404)
            self._send_security_headers("text/plain; charset=utf-8", len(body))
            self.end_headers()
            if not head_only:
                self.wfile.write(body)
            return

        with open(filepath, "rb") as f:
            data = f.read()

        ctype, _ = mimetypes.guess_type(filepath)
        ctype = ctype or "application/octet-stream"
        if ctype.startswith("text/") or ctype == "application/javascript":
            ctype += "; charset=utf-8"

        self.send_response(200)
        pdf_name = os.path.basename(filepath) if filepath.endswith(".pdf") else None
        self._send_security_headers(ctype, len(data), pdf_name=pdf_name)
        self.end_headers()
        if not head_only:
            self.wfile.write(data)

    def do_GET(self) -> None:
        self._serve(head_only=False)

    def do_HEAD(self) -> None:
        self._serve(head_only=True)

    def log_message(self, format: str, *args) -> None:
        return


class ReusableTCPServer(socketserver.TCPServer):
    allow_reuse_address = True


if __name__ == "__main__":
    # TODO(security): Local loopback read-only presentation preview on 127.0.0.1 only; no auth/sessions needed.
    with ReusableTCPServer((HOST, PORT), SecureDeckHandler) as httpd:
        print(f"Executive Deck live at http://{HOST}:{PORT}/")
        httpd.serve_forever()
