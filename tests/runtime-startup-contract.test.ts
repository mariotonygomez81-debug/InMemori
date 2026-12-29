import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import test from "node:test";

const script = readFileSync(new URL("../start.sh", import.meta.url), "utf8");

test("container entrypoint has valid Bash syntax", () => {
  const result = spawnSync("bash", ["-n"], { input: script, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr || "bash -n failed");
});

test("Next.js HTTP liveness is confirmed before background workers start", () => {
  const webStart = script.indexOf("npm run start --");
  const readinessGate = script.indexOf("waiting for Next.js HTTP liveness");
  const readinessProbe = script.indexOf("fetch(url");
  const workersStart = script.indexOf("starting supervised background workers");

  assert.ok(webStart >= 0, "Next.js start command must exist");
  assert.ok(readinessGate > webStart, "liveness gate must follow web process start");
  assert.ok(readinessProbe > readinessGate, "liveness gate must perform an HTTP probe");
  assert.ok(script.includes("/api/health/live"), "startup gate must use the liveness endpoint");
  assert.ok(workersStart > readinessProbe, "workers must start only after HTTP liveness gate");
});

test("liveness gate is bounded and reports early web-process exit", () => {
  assert.match(script, /INMEMORI_WEB_READY_TIMEOUT_SECONDS:-45/);
  assert.match(script, /Next\.js process exited before HTTP liveness/);
  assert.match(script, /did not return HTTP 200/);
  assert.match(script, /web liveness gate failed.*stopping container/);
});

test("entrypoint retains critical-child supervision and graceful shutdown", () => {
  assert.match(script, /wait -n "\$WEB_PID" "\$WORKER_PID"/);
  assert.match(script, /trap shutdown TERM INT/);
  assert.match(script, /READY_PID=\$!/);
  assert.match(script, /wait "\$READY_PID"/);
  assert.match(script, /for pid in "\$WEB_PID" "\$READY_PID" "\$WORKER_PID"/);
  assert.match(script, /graceful container shutdown complete/);
});
