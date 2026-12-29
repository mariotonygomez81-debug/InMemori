import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { once } from "node:events";
import test from "node:test";
import { GET as getLiveness } from "../src/app/api/health/live/route";
import { createRuntimeHealthHandler, type RuntimeHealthDependencies } from "../src/lib/runtime-health-route";

async function withHttpEndpoint(
  dependencies: RuntimeHealthDependencies,
  run: (baseUrl: string) => Promise<void>
): Promise<void> {
  const handler = createRuntimeHealthHandler(dependencies);
  const server: Server = createServer(async (request, response) => {
    if (request.url !== "/api/health" || request.method !== "GET") {
      response.writeHead(404).end();
      return;
    }
    const result = await handler();
    response.writeHead(result.status, Object.fromEntries(result.headers.entries()));
    response.end(await result.text());
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    server.close();
    await once(server, "close");
  }
}

function healthyDependencies(): RuntimeHealthDependencies {
  return {
    checkSupabase: async () => true,
    checkWorkerSupervisor: async () => true,
    checkFfmpeg: () => true
  };
}

test("GET /api/health/live returns immediate 200 liveness without dependency probes", async () => {
  const response = getLiveness();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), {
    status: "ok",
    service: "inmemori-web",
    check: "liveness"
  });
});

test("GET /api/health returns 200, complete checks and no-store when ready", async () => {
  await withHttpEndpoint(healthyDependencies(), async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/health`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), {
      status: "ok",
      service: "inmemori-web",
      checks: { supabaseReachable: true, workerHealthy: true, ffmpegAvailable: true }
    });
  });
});

test("GET /api/health returns 503 when any critical dependency is unavailable", async (t) => {
  const cases: Array<[string, (dependencies: RuntimeHealthDependencies) => RuntimeHealthDependencies]> = [
    ["Supabase", (dependencies) => ({ ...dependencies, checkSupabase: async () => false })],
    ["supervisor", (dependencies) => ({ ...dependencies, checkWorkerSupervisor: async () => false })],
    ["FFmpeg", (dependencies) => ({ ...dependencies, checkFfmpeg: () => false })]
  ];
  for (const [name, degrade] of cases) {
    await t.test(name, async () => {
      await withHttpEndpoint(degrade(healthyDependencies()), async (baseUrl) => {
        const response = await fetch(`${baseUrl}/api/health`);
        assert.equal(response.status, 503);
        const body = await response.json();
        assert.equal(body.status, "degraded");
      });
    });
  }
});

test("GET /api/health treats rejected dependency probes as degraded instead of leaking errors", async () => {
  const dependencies = {
    ...healthyDependencies(),
    checkWorkerSupervisor: async () => { throw new Error("connection refused"); }
  };
  await withHttpEndpoint(dependencies, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/health`);
    assert.equal(response.status, 503);
    const body = await response.json();
    assert.equal(body.checks.workerHealthy, false);
  });
});

test("GET /api/health rejects unknown paths at the HTTP boundary", async () => {
  await withHttpEndpoint(healthyDependencies(), async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/health/extra`);
    assert.equal(response.status, 404);
  });
});
