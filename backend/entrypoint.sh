#!/bin/sh
set -e

python ai/enrich.py || true

exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}"
