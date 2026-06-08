#!/usr/bin/env bash
set -e
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR/.."
python3 ai/enrich.py --force
curl -s -X POST http://127.0.0.1:8000/api/reload >/dev/null || true
