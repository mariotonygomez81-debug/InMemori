import test from "node:test";
import assert from "node:assert/strict";
import {
  createRuntimeHealthResponse,
  runtimeHealthHttpStatus
} from "../src/lib/runtime-health";

test("runtime health is ready only when every dependency is healthy", () => {
  const response = createRuntimeHealthResponse({
    supabaseReachable: true,
    workerHealthy: true,
    ffmpegAvailable: true
  });
  assert.equal(response.status, "ok");
  assert.equal(runtimeHealthHttpStatus(response), 200);
  assert.deepEqual(response.checks, {
    supabaseReachable: true,
    workerHealthy: true,
    ffmpegAvailable: true
  });
});

test("Supabase outage degrades readiness", () => {
  const response = createRuntimeHealthResponse({
    supabaseReachable: false,
    workerHealthy: true,
    ffmpegAvailable: true
  });
  assert.equal(response.status, "degraded");
  assert.equal(runtimeHealthHttpStatus(response), 503);
});

test("worker supervisor outage degrades readiness", () => {
  const response = createRuntimeHealthResponse({
    supabaseReachable: true,
    workerHealthy: false,
    ffmpegAvailable: true
  });
  assert.equal(response.status, "degraded");
  assert.equal(runtimeHealthHttpStatus(response), 503);
});

test("missing FFmpeg degrades readiness", () => {
  const response = createRuntimeHealthResponse({
    supabaseReachable: true,
    workerHealthy: true,
    ffmpegAvailable: false
  });
  assert.equal(response.status, "degraded");
  assert.equal(runtimeHealthHttpStatus(response), 503);
});
