#!/usr/bin/env bash
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENTRYPOINT="$ROOT/start.sh"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

mkdir -p "$TMP/app" "$TMP/bin"
cp "$ENTRYPOINT" "$TMP/app/start.sh"
chmod +x "$TMP/app/start.sh"

cat > "$TMP/bin/npm" <<'MOCK'
#!/usr/bin/env bash
if [[ "${MOCK_WEB_MODE:-long}" == "fail" ]]; then
  echo web-failed >> "$MOCK_EVENTS"
  exit 42
fi
echo web-started >> "$MOCK_EVENTS"
trap 'echo web-stopped >> "$MOCK_EVENTS"; exit 0' TERM INT
while :; do sleep 0.05; done
MOCK

cat > "$TMP/bin/python" <<'MOCK'
#!/usr/bin/env bash
if [[ "${MOCK_SUPERVISOR_MODE:-long}" == "fail" ]]; then
  echo supervisor-failed >> "$MOCK_EVENTS"
  exit 43
fi
echo supervisor-started >> "$MOCK_EVENTS"
trap 'echo supervisor-stopped >> "$MOCK_EVENTS"; exit 0' TERM INT
while :; do sleep 0.05; done
MOCK
chmod +x "$TMP/bin/npm" "$TMP/bin/python"

# SIGTERM must stop both children and exit successfully.
: > "$TMP/events"
PATH="$TMP/bin:$PATH" INMEMORI_APP_DIR="$TMP/app" MOCK_EVENTS="$TMP/events" \
  bash "$TMP/app/start.sh" > "$TMP/sigterm.log" 2>&1 &
ENTRY_PID=$!
for _ in $(seq 1 100); do
  if grep -q supervisor-started "$TMP/events" 2>/dev/null; then break; fi
  sleep 0.05
done
grep -q web-started "$TMP/events"
grep -q supervisor-started "$TMP/events"
kill -TERM "$ENTRY_PID"
wait "$ENTRY_PID"
grep -q web-stopped "$TMP/events"
grep -q supervisor-stopped "$TMP/events"
echo "PASS: SIGTERM stops both children and exits 0"

# Failure of the web process must stop the supervisor and preserve its exit code.
: > "$TMP/events"
set +e
PATH="$TMP/bin:$PATH" INMEMORI_APP_DIR="$TMP/app" MOCK_EVENTS="$TMP/events" \
  MOCK_WEB_MODE=fail bash "$TMP/app/start.sh" > "$TMP/web-failure.log" 2>&1
EXIT_CODE=$?
set -e
[[ "$EXIT_CODE" -eq 42 ]]
grep -q supervisor-stopped "$TMP/events"
echo "PASS: web failure stops supervisor and propagates exit code"

# Failure of the worker supervisor must stop the web process and preserve its exit code.
: > "$TMP/events"
set +e
PATH="$TMP/bin:$PATH" INMEMORI_APP_DIR="$TMP/app" MOCK_EVENTS="$TMP/events" \
  MOCK_SUPERVISOR_MODE=fail bash "$TMP/app/start.sh" > "$TMP/supervisor-failure.log" 2>&1
EXIT_CODE=$?
set -e
[[ "$EXIT_CODE" -eq 43 ]]
grep -q web-stopped "$TMP/events"
echo "PASS: supervisor failure stops web and propagates exit code"
