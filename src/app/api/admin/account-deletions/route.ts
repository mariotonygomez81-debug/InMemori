import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminContext } from "@/lib/admin/server";
import { isCrossSiteMutation } from "@/lib/security/csrf";
import { readJsonBodyLimited, requestBodyErrorResponse } from "@/lib/security/request-body-limit";

export const dynamic = "force-dynamic";
export const revalidate = 0;
const noStore = { "Cache-Control": "private, no-store, max-age=0, must-revalidate", Vary: "Cookie" };
const holdSchema = z.object({
  action: z.literal("hold"), requestId: z.string().uuid(),
  category: z.enum(["financial_records","paid_orders","support_records","public_content","storage_reconciliation","transfer_journal","legal_dispute","security_audit","other"]),
  basis: z.enum(["statutory","contractual","operational","dispute","security","other"]),
  reason: z.string().trim().min(8).max(500), reviewAt: z.string().datetime(), holdUntil: z.string().datetime().optional()
}).strict();
const releaseSchema = z.object({ action: z.literal("release"), holdId: z.string().uuid(), reason: z.string().trim().min(3).max(500) }).strict();
const statusSchema = z.object({ action: z.enum(["review","approve"]), requestId: z.string().uuid() }).strict();

export async function GET() {
  const context = await getAdminContext();
  if (!context || context.access.scope !== "global") return NextResponse.json({ error: "Se requiere alcance administrativo global." }, { status: 403, headers: noStore });
  try {
    const { data: requests, error } = await context.admin.from("account_deletion_requests")
      .select("id,user_id,status,consent_version,requested_at,updated_at,completed_at")
      .order("requested_at", { ascending: false }).limit(100);
    if (error) return NextResponse.json({ error: "No se pudo consultar la bandeja de privacidad." }, { status: 503, headers: noStore });
    const ids = (requests ?? []).map(item => item.id);
    const { data: holds, error: holdError } = ids.length
      ? await context.admin.from("account_deletion_retention_holds")
        .select("id,request_id,category,basis,reason,review_at,hold_until,created_at,released_at,release_reason")
        .in("request_id", ids).order("created_at", { ascending: false })
      : { data: [], error: null };
    if (holdError) return NextResponse.json({ error: "No se pudieron consultar las retenciones." }, { status: 503, headers: noStore });
    const [{ data: events, error: eventError }, { data: verifications, error: verificationError }, { data: runs, error: runError }] = ids.length
      ? await Promise.all([
        context.admin.from("account_deletion_request_events").select("id,request_id,actor_id,event_type,details,created_at").in("request_id", ids).order("created_at", { ascending: true }),
        context.admin.from("account_deletion_verifications").select("id,request_id,check_code,result,evidence_sha256,checked_at").in("request_id", ids).order("checked_at", { ascending: false }),
        context.admin.from("account_deletion_processing_runs").select("id,request_id,status,manifest_item_count,started_at,updated_at,completed_at").in("request_id", ids)
      ])
      : [{ data: [], error: null }, { data: [], error: null }, { data: [], error: null }];
    if (eventError || verificationError || runError) return NextResponse.json({ error: "No se pudo consultar la trazabilidad de privacidad." }, { status: 503, headers: noStore });
    return NextResponse.json({ requests: requests ?? [], holds: holds ?? [], events: events ?? [], verifications: verifications ?? [], runs: runs ?? [] }, { headers: noStore });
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
