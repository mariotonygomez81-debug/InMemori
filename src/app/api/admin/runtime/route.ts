import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/admin/server";
import { getRuntimeEnv } from "@/lib/runtime-env";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const revalidate = 0;

const WORKERS = ["render", "youtube", "account-deletion", "memorial-audio-cleanup"] as const;
type WorkerName = (typeof WORKERS)[number];

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function projectWorker(value: unknown) {
  if (!value || typeof value !== "object") return null;
  const worker = value as Record<string, unknown>;
  const heartbeat = worker.heartbeat && typeof worker.heartbeat === "object"
    ? worker.heartbeat as Record<string, unknown>
    : null;
  const heartbeatState = typeof heartbeat?.state === "string"
    ? heartbeat.state.slice(0, 40)
    : null;
  const processAlive = worker.processAlive === true;
  const restartStorm = worker.restartStorm === true;
  return {
    status: worker.status === "ok" && processAlive && !restartStorm ? "ok" as const : "degraded" as const,
    processAlive,
    heartbeatAgeSeconds: finiteNumber(worker.heartbeatAgeSeconds),
    heartbeatState,
    restartCount: finiteNumber(worker.restartCount) ?? 0,
    restartsInWindow: finiteNumber(worker.restartsInWindow) ?? 0,
    restartStorm
  };
}

export async function GET() {
  const context = await getAdminContext();
  if (!context) {
    return NextResponse.json(
      { error: "Acceso administrativo no autorizado." },
      { status: 403, headers: { "Cache-Control": "private, no-store" } }
    );
  }

  const rawPort = getRuntimeEnv("WORKER_HEALTH_PORT") ?? "8765";
  const port = /^\d{1,5}$/.test(rawPort) ? Number(rawPort) : 0;
  if (port < 1 || port > 65535) {
    return NextResponse.json(
      { status: "degraded", error: "La supervisión local no está configurada.", workers: {} },
      { status: 503, headers: { "Cache-Control": "private, no-store" } }
    );
  }

  try {
    const response = await fetch(`http://127.0.0.1:${port}/healthz`, {
      cache: "no-store",
      signal: AbortSignal.timeout(1500)
    });
    const payload: unknown = await response.json();
    if (!payload || typeof payload !== "object") throw new Error("INVALID_SUPERVISOR_PAYLOAD");
    const source = payload as Record<string, unknown>;
    if (source.service !== "inmemori-worker-supervisor") {
      return NextResponse.json(
        { status: "degraded", error: "La respuesta no corresponde al supervisor esperado.", workers: {} },
        { status: 503, headers: { "Cache-Control": "private, no-store", "Vary": "Cookie" } }
      );
    }
    const sourceWorkers = source.workers && typeof source.workers === "object"
      ? source.workers as Record<string, unknown>
      : {};
    const workers: Partial<Record<WorkerName, NonNullable<ReturnType<typeof projectWorker>>>> = {};
    for (const name of WORKERS) {
      const projected = projectWorker(sourceWorkers[name]);
      if (projected) workers[name] = projected;
    }
    if (Object.keys(workers).length !== WORKERS.length) {
      return NextResponse.json(
        { status: "degraded", error: "El supervisor no informó todos los procesos.", workers },
        { status: 503, headers: { "Cache-Control": "private, no-store" } }
      );
    }

    const status = source.status === "ok" && Object.values(workers).every(worker => worker?.status === "ok")
      ? "ok"
      : "degraded";
    return NextResponse.json(
      { status, workers, checkedAt: typeof source.checkedAt === "string" ? source.checkedAt : null },
      { headers: { "Cache-Control": "private, no-store", "Vary": "Cookie" } }
    );
  } catch {
    return NextResponse.json(
      { status: "degraded", error: "No se pudo consultar el supervisor local.", workers: {} },
      { status: 503, headers: { "Cache-Control": "private, no-store", "Vary": "Cookie" } }
    );
  }
}
