import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminContext } from "@/lib/admin/server";
import { getRuntimeEnv } from "@/lib/runtime-env";
import { isCrossSiteMutation } from "@/lib/security/csrf";
import { readJsonBodyLimited, requestBodyErrorResponse } from "@/lib/security/request-body-limit";

export const dynamic = "force-dynamic";
export const revalidate = 0;
const noStore = { "Cache-Control": "private, no-store, max-age=0, must-revalidate", Vary: "Cookie" };
const PAGE_SIZE = 50;
const MAX_OFFSET = 100_000;
const holdSchema = z.object({
  action: z.literal("hold"), requestId: z.string().uuid(),
  category: z.enum(["financial_records","paid_orders","support_records","public_content","storage_reconciliation","transfer_journal","legal_dispute","security_audit","other"]),
  basis: z.enum(["statutory","contractual","operational","dispute","security","other"]),
  reason: z.string().trim().min(8).max(500), reviewAt: z.string().datetime(), holdUntil: z.string().datetime().optional()
}).strict();
const releaseSchema = z.object({ action: z.literal("release"), holdId: z.string().uuid(), reason: z.string().trim().min(3).max(500) }).strict();
const statusSchema = z.object({ action: z.enum(["review","approve"]), requestId: z.string().uuid() }).strict();


type DeletionWorkerStatus = {
  status: "ready" | "processing" | "disabled" | "degraded" | "unknown";
  processAlive: boolean;
  heartbeatAgeSeconds: number | null;
  restartCount: number;
};

async function getDeletionWorkerStatus(): Promise<DeletionWorkerStatus> {
  const unknown: DeletionWorkerStatus = {
    status: "unknown", processAlive: false, heartbeatAgeSeconds: null, restartCount: 0
  };
  const rawPort = getRuntimeEnv("WORKER_HEALTH_PORT") ?? "8765";
  if (!/^\d{1,5}$/.test(rawPort)) return unknown;
  const port = Number(rawPort);
  if (port < 1 || port > 65535) return unknown;

  try {
    const response = await fetch(`http://127.0.0.1:${port}/healthz`, {
      cache: "no-store",
      signal: AbortSignal.timeout(1500)
    });
    const payload: unknown = await response.json();
    if (!payload || typeof payload !== "object" || !("workers" in payload)) return unknown;
    const workers = (payload as { workers?: unknown }).workers;
    if (!workers || typeof workers !== "object" || !("account-deletion" in workers)) return unknown;
    const worker = (workers as Record<string, unknown>)["account-deletion"];
    if (!worker || typeof worker !== "object") return unknown;
    const item = worker as Record<string, unknown>;
    const heartbeat = item.heartbeat && typeof item.heartbeat === "object"
      ? item.heartbeat as Record<string, unknown> : {};
    const heartbeatState = typeof heartbeat.state === "string" ? heartbeat.state : "";
    const processAlive = item.processAlive === true;
    const supervisorHealthy = item.status === "ok";
    const heartbeatAge = typeof item.heartbeatAgeSeconds === "number" && Number.isFinite(item.heartbeatAgeSeconds)
      ? Math.max(0, item.heartbeatAgeSeconds) : null;
    const restartCount = typeof item.restartCount === "number" && Number.isInteger(item.restartCount) && item.restartCount >= 0
      ? item.restartCount : 0;

    let status: DeletionWorkerStatus["status"] = "degraded";
    if (processAlive && supervisorHealthy && heartbeatState === "disabled") status = "disabled";
    else if (processAlive && supervisorHealthy && heartbeatState === "processing") status = "processing";
    else if (processAlive && supervisorHealthy && heartbeatState === "idle") status = "ready";
    return { status, processAlive, heartbeatAgeSeconds: heartbeatAge, restartCount };
  } catch {
    return unknown;
  }
}

export async function GET(request: Request) {
  const context = await getAdminContext();
  if (!context || context.access.scope !== "global") return NextResponse.json({ error: "Se requiere alcance administrativo global." }, { status: 403, headers: noStore });
  const params = new URL(request.url).searchParams;
  const requestId = params.get("requestId");
  if (requestId !== null) {
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuid.test(requestId)) return NextResponse.json({ error: "Solicitud de privacidad inválida." }, { status: 400, headers: noStore });
    try {
      const { data: requestRow, error: requestError } = await context.admin.from("account_deletion_requests")
        .select("id").eq("id", requestId).maybeSingle();
      if (requestError) return NextResponse.json({ error: "No se pudo verificar la solicitud." }, { status: 503, headers: noStore });
      if (!requestRow) return NextResponse.json({ error: "La solicitud no está disponible." }, { status: 404, headers: noStore });
      const [{ data: holds, error: holdsError }, { data: events, error: eventsError },
        { data: verifications, error: verificationsError }, { data: runs, error: runsError }] = await Promise.all([
        context.admin.from("account_deletion_retention_holds")
          .select("id,request_id,category,basis,reason,review_at,hold_until,created_at,released_at,release_reason")
          .eq("request_id", requestId).order("created_at", { ascending: false }),
        context.admin.from("account_deletion_request_events")
          .select("id,request_id,actor_id,event_type,details,created_at")
          .eq("request_id", requestId).order("created_at", { ascending: true }),
        context.admin.from("account_deletion_verifications")
          .select("id,request_id,check_code,result,evidence_sha256,checked_at")
          .eq("request_id", requestId).order("checked_at", { ascending: false }),
        context.admin.from("account_deletion_processing_runs")
          .select("id,request_id,status,manifest_item_count,started_at,updated_at,completed_at")
          .eq("request_id", requestId)
      ]);
      if (holdsError || eventsError || verificationsError || runsError) {
        return NextResponse.json({ error: "No se pudo consultar la trazabilidad de privacidad." }, { status: 503, headers: noStore });
      }
      return NextResponse.json({ holds: holds ?? [], events: events ?? [], verifications: verifications ?? [], runs: runs ?? [] }, { headers: noStore });
    } catch {
      return NextResponse.json({ error: "No se pudo consultar la trazabilidad de privacidad." }, { status: 503, headers: noStore });
    }
  }
  const rawOffset = params.get("offset") ?? "0";
  if (!/^\d+$/.test(rawOffset) || !Number.isSafeInteger(Number(rawOffset)) || Number(rawOffset) > MAX_OFFSET) {
    return NextResponse.json({ error: "Paginación inválida." }, { status: 400, headers: noStore });
  }
  const offset = Number(rawOffset);
  try {
    const { data: requestRows, error } = await context.admin.from("account_deletion_requests")
      .select("id,user_id,status,consent_version,requested_at,updated_at,completed_at")
      .order("requested_at", { ascending: false }).order("id", { ascending: false })
      .range(offset, offset + PAGE_SIZE);
    const requests = (requestRows ?? []).slice(0, PAGE_SIZE);
    if (error) return NextResponse.json({ error: "No se pudo consultar la bandeja de privacidad." }, { status: 503, headers: noStore });
    const worker = await getDeletionWorkerStatus();
    return NextResponse.json({ requests, hasMore: (requestRows ?? []).length > PAGE_SIZE, nextOffset: offset + requests.length, worker }, { headers: noStore });
  } catch {
    return NextResponse.json({ error: "No se pudo consultar la bandeja de privacidad." }, { status: 503, headers: noStore });
  }
}

export async function PATCH(request: Request) {
  if (isCrossSiteMutation(request)) return NextResponse.json({ error: "Solicitud no autorizada." }, { status: 403, headers: noStore });
  const context = await getAdminContext();
  if (!context || context.access.scope !== "global") return NextResponse.json({ error: "Se requiere alcance administrativo global." }, { status: 403, headers: noStore });
  let raw: unknown;
  try { raw = await readJsonBodyLimited(request, 8192); }
  catch (error) { return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "Solicitud inválida." }, { status: 400, headers: noStore }); }
  const parsed = z.discriminatedUnion("action", [holdSchema, releaseSchema, statusSchema]).safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Los datos de revisión o retención no son válidos." }, { status: 400, headers: noStore });
  try {
    if (parsed.data.action === "release") {
      const { error } = await context.admin.rpc("release_account_deletion_retention_hold", {
        p_actor_id: context.user.id, p_hold_id: parsed.data.holdId, p_release_reason: parsed.data.reason
      });
      if (error) return NextResponse.json({ error: "No se pudo liberar la retención; verificá que siga activa." }, { status: 409, headers: noStore });
      return NextResponse.json({ status: "released" }, { headers: noStore });
    }
    const { data, error } = await context.admin.rpc("admin_review_account_deletion_request", {
      p_actor_id: context.user.id, p_request_id: parsed.data.requestId, p_action: parsed.data.action,
      p_reason: parsed.data.action === "hold" ? parsed.data.reason : null,
      p_category: parsed.data.action === "hold" ? parsed.data.category : null,
      p_basis: parsed.data.action === "hold" ? parsed.data.basis : null,
      p_review_at: parsed.data.action === "hold" ? parsed.data.reviewAt : null,
      p_hold_until: parsed.data.action === "hold" ? parsed.data.holdUntil ?? null : null
    });
    if (error) return NextResponse.json({ error: "La transición no está permitida o existe una retención activa." }, { status: 409, headers: noStore });
    return NextResponse.json({ result: data }, { headers: noStore });
  } catch {
    return NextResponse.json({ error: "No se pudo actualizar la solicitud de privacidad." }, { status: 503, headers: noStore });
  }
}
