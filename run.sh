#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if ! python3 -c "import duckdb, httpx" >/dev/null 2>&1; then
  echo "Installing dependencies (duckdb, httpx)..."
  python3 -m pip install --user -r requirements.txt
fi

exec python3 gateway.py
