#!/usr/bin/env bash
set -Eeuo pipefail

APP_DIR="${INMEMORI_APP_DIR:-/app}"
cd "$APP_DIR"
WEB_PID=""
WORKER_PID=""
SHUTTING_DOWN=0

shutdown() {
  if [[ "$SHUTTING_DOWN" -eq 1 ]]; then
    return
  fi
  SHUTTING_DOWN=1
  echo "[inmemori-entrypoint] stopping web and worker supervisor"
  for pid in "$WEB_PID" "$WORKER_PID"; do
    if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
      kill -TERM "$pid" 2>/dev/null || true
    fi
  done
  for pid in "$WEB_PID" "$WORKER_PID"; do
    if [[ -n "$pid" ]]; then
      wait "$pid" 2>/dev/null || true
    fi
  done
}

trap shutdown TERM INT

echo "[inmemori-entrypoint] starting Next.js on port ${PORT:-3000}"
npm run start -- --hostname "${NEXT_HOST:-0.0.0.0}" --port "${PORT:-3000}" &
WEB_PID=$!

echo "[inmemori-entrypoint] starting supervised render and YouTube workers"
python -m workers.worker_supervisor &
WORKER_PID=$!

set +e
wait -n "$WEB_PID" "$WORKER_PID"
EXIT_CODE=$?
set -e

if [[ "$SHUTTING_DOWN" -eq 1 ]]; then
  echo "[inmemori-entrypoint] graceful container shutdown complete"
  exit 0
fi

echo "[inmemori-entrypoint] a critical child exited (code=$EXIT_CODE); stopping sibling process"
shutdown
if [[ "$EXIT_CODE" -eq 0 ]]; then
  EXIT_CODE=1
fi
exit "$EXIT_CODE"
