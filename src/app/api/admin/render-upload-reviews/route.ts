import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminContext } from "@/lib/admin/server";
import { isCrossSiteMutation } from "@/lib/security/csrf";
import { readJsonBodyLimited, requestBodyErrorResponse } from "@/lib/security/request-body-limit";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const reviewStatus = z.enum(["open", "escalated", "resolved"]);
const uuid = z.string().uuid();
const resolveSchema = z.object({
  reviewId: uuid,
  expectedVersion: z.number().int().min(0).max(2_147_483_646),
  requestId: uuid,
  decision: z.enum(["acknowledge_preserve_evidence", "confirm_absent", "escalate"]),
  reasonCode: z.enum(["preserve_evidence", "absence_confirmed", "needs_second_review"])
}).strict();
const noStore = { "Cache-Control": "no-store, max-age=0", "Vary": "Cookie" };

export async function GET(request: Request) {
  const context = await getAdminContext();
  if (!context || context.access.access_level !== "superadmin") {
    return NextResponse.json({ error: "Esta operación requiere acceso superadministrador." }, { status: 403, headers: noStore });
  }
  const params = new URL(request.url).searchParams;
  const rawLimit = params.get("limit") ?? "25";
  const rawStatus = params.get("status") ?? "open";
  if (!/^(?:[1-9]|[1-4][0-9]|50)$/.test(rawLimit) || !reviewStatus.safeParse(rawStatus).success) {
    return NextResponse.json({ error: "Los filtros de revisión no son válidos." }, { status: 400, headers: noStore });
  }
  const afterCreatedAt = params.get("afterCreatedAt");
  const afterReviewId = params.get("afterReviewId");
  if ((afterCreatedAt === null) !== (afterReviewId === null) ||
      (afterCreatedAt !== null && (!Number.isFinite(Date.parse(afterCreatedAt)) || !uuid.safeParse(afterReviewId).success))) {
    return NextResponse.json({ error: "El cursor de revisión no es válido." }, { status: 400, headers: noStore });
  }
  try {
    const { data, error } = await context.admin.rpc("list_render_storage_upload_reviews", {
      p_actor_id: context.user.id, p_status: rawStatus, p_limit: Number(rawLimit) + 1,
      p_after_created_at: afterCreatedAt, p_after_review_id: afterReviewId
    });
    if (error || !Array.isArray(data)) return NextResponse.json({ error: "No se pudo consultar la cola de revisión." }, { status: 503, headers: noStore });
    const hasMore = data.length > Number(rawLimit);
    const reviews = data.slice(0, Number(rawLimit));
    const last = reviews.length ? reviews[reviews.length - 1] : null;
    return NextResponse.json({
      reviews, hasMore,
      nextCursor: hasMore && last ? { createdAt: last.created_at, reviewId: last.review_id } : null
    }, { headers: noStore });
  } catch {
    return NextResponse.json({ error: "No se pudo consultar la cola de revisión." }, { status: 503, headers: noStore });
  }
}

export async function POST(request: Request) {
  if (isCrossSiteMutation(request)) {
    return NextResponse.json({ error: "Solicitud no autorizada." }, { status: 403, headers: noStore });
  }
  const context = await getAdminContext();
  if (!context || context.access.access_level !== "superadmin") {
    return NextResponse.json({ error: "Esta operación requiere acceso superadministrador." }, { status: 403, headers: noStore });
  }
  let raw: unknown;
  try { raw = await readJsonBodyLimited(request, 4096); }
  catch (error) {
    return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "Solicitud inválida." }, { status: 400, headers: noStore });
  }
  const parsed = resolveSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "La decisión de revisión no es válida." }, { status: 400, headers: noStore });
  const { data, error } = await context.admin.rpc("resolve_render_storage_upload_review", {
    p_actor_id: context.user.id, p_review_id: parsed.data.reviewId,
    p_expected_version: parsed.data.expectedVersion, p_request_id: parsed.data.requestId,
    p_decision: parsed.data.decision, p_reason_code: parsed.data.reasonCode
  });
  if (error) {
    const message = error.message ?? "";
    if (message.includes("SUPERADMIN_REQUIRED")) return NextResponse.json({ error: "Tu acceso superadministrador ya no está habilitado." }, { status: 403, headers: noStore });
    if (message.includes("NOT_FOUND")) return NextResponse.json({ error: "La revisión ya no está disponible." }, { status: 404, headers: noStore });
    if (message.includes("INPUT_INVALID") || message.includes("REASON_INVALID")) return NextResponse.json({ error: "La decisión o el motivo no son válidos." }, { status: 400, headers: noStore });
    if (message.includes("STALE_VERSION") || message.includes("ALREADY_RESOLVED") || message.includes("ACTIVE") || message.includes("ABSENCE_UNPROVEN") || message.includes("REQUEST_CONFLICT")) {
      return NextResponse.json({ error: "La revisión cambió o ya fue atendida. Actualizá la cola antes de continuar." }, { status: 409, headers: noStore });
    }
    return NextResponse.json({ error: "No se pudo registrar la decisión de revisión." }, { status: 503, headers: noStore });
  }
  return NextResponse.json({ result: data }, { status: 200, headers: noStore });
}
