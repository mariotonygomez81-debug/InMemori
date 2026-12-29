#!/usr/bin/env bash
set -Eeuo pipefail

APP_DIR="${INMEMORI_APP_DIR:-/app}"
cd "$APP_DIR"
WEB_PID=""
WORKER_PID=""
READY_PID=""
SHUTTING_DOWN=0

shutdown() {
  if [[ "$SHUTTING_DOWN" -eq 1 ]]; then
    return
  fi
  SHUTTING_DOWN=1
  echo "[inmemori-entrypoint] stopping web and worker supervisor"
  for pid in "$WEB_PID" "$READY_PID" "$WORKER_PID"; do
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

WEB_PORT="${PORT:-3000}"
WEB_HOST="${NEXT_HOST:-0.0.0.0}"
WEB_READY_TIMEOUT_SECONDS="${INMEMORI_WEB_READY_TIMEOUT_SECONDS:-45}"
WEB_READY_INTERVAL_MS="${INMEMORI_WEB_READY_INTERVAL_MS:-250}"

echo "[inmemori-entrypoint] starting Next.js on port $WEB_PORT"
npm run start -- --hostname "$WEB_HOST" --port "$WEB_PORT" &
WEB_PID=$!

echo "[inmemori-entrypoint] waiting for Next.js HTTP liveness before starting workers"
INMEMORI_WEB_PID="$WEB_PID" PORT="$WEB_PORT" INMEMORI_WEB_READY_TIMEOUT_SECONDS="$WEB_READY_TIMEOUT_SECONDS" INMEMORI_WEB_READY_INTERVAL_MS="$WEB_READY_INTERVAL_MS" node --input-type=module -e '
const pid = Number(process.env.INMEMORI_WEB_PID);
const port = Number(process.env.PORT || 3000);
const timeoutSeconds = Number(process.env.INMEMORI_WEB_READY_TIMEOUT_SECONDS || 45);
const intervalMs = Number(process.env.INMEMORI_WEB_READY_INTERVAL_MS || 250);
const deadline = Date.now() + timeoutSeconds * 1000;
const url = `http://127.0.0.1:${port}/api/health/live`;

if (!Number.isInteger(pid) || pid <= 0 || !Number.isInteger(port) || port <= 0 ||
    !Number.isFinite(timeoutSeconds) || timeoutSeconds <= 0 ||
    !Number.isFinite(intervalMs) || intervalMs <= 0) {
  console.error("[inmemori-entrypoint] invalid web readiness configuration");
  process.exit(2);
}

while (Date.now() < deadline) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(1500), cache: "no-store" });
    if (response.status === 200) {
      console.log("[inmemori-entrypoint] Next.js HTTP liveness confirmed");
      process.exit(0);
    }
  } catch {
    // Next.js is still binding or warming up; retry until the bounded deadline.
  }

  try {
    process.kill(pid, 0);
  } catch {
    console.error("[inmemori-entrypoint] Next.js process exited before HTTP liveness");
    process.exit(1);
  }
  await new Promise((resolve) => setTimeout(resolve, intervalMs));
}

console.error(`[inmemori-entrypoint] Next.js did not return HTTP 200 from ${url} within ${timeoutSeconds}s`);
process.exit(1);
' &
READY_PID=$!
set +e
wait "$READY_PID"
READY_EXIT_CODE=$?
set -e
READY_PID=""

if [[ "$SHUTTING_DOWN" -eq 1 ]]; then
  echo "[inmemori-entrypoint] graceful container shutdown complete"
  exit 0
fi

if [[ "$READY_EXIT_CODE" -ne 0 ]]; then
  echo "[inmemori-entrypoint] web liveness gate failed (code=$READY_EXIT_CODE); stopping container"
  shutdown
  exit 1
fi

echo "[inmemori-entrypoint] starting supervised background workers"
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
