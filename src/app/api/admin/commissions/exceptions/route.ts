import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminContext } from "@/lib/admin/server";
import { readJsonBodyLimited, requestBodyErrorResponse } from "@/lib/security/request-body-limit";

export const dynamic = "force-dynamic";
export const revalidate = 0;
const privateHeaders = { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie" };
const offsetSchema = z.string().regex(/^(0|[1-9][0-9]{0,5})$/).transform(Number)
  .refine(value => Number.isSafeInteger(value) && value <= 100_000);
const statusSchema = z.enum(["all", "pending", "reviewed"]);
const reasonCodeSchema = z.enum(["full_refund", "partial_refund", "chargeback", "other"]);

export async function GET(request: Request) {
  const context = await getAdminContext();
  if (!context) return NextResponse.json({ error: "Acceso administrativo no autorizado." }, { status: 403, headers: privateHeaders });
  const params = new URL(request.url).searchParams;
  const offset = offsetSchema.safeParse(params.get("offset") ?? "0");
  const status = statusSchema.safeParse(params.get("status") ?? "pending");
  if (!offset.success || !status.success) return NextResponse.json({ error: "El filtro o desplazamiento solicitado no es válido." }, { status: 400, headers: privateHeaders });
  try {
    const { data, error } = await context.admin.rpc("admin_list_partner_commission_exception_cases", {
      p_actor_id: context.user.id, p_offset: offset.data, p_status: status.data
    });
    if (error || !data || typeof data !== "object") {
      const message = error?.message ?? "";
      if (message.includes("ACTOR_FORBIDDEN")) return NextResponse.json({ error: "Tu permiso administrativo para revisar conciliaciones B2B ya no está vigente." }, { status: 403, headers: privateHeaders });
      if (message.includes("LIST_INPUT_INVALID")) return NextResponse.json({ error: "El filtro solicitado no es válido." }, { status: 400, headers: privateHeaders });
      return NextResponse.json({ error: "No se pudieron consultar las excepciones de comisiones." }, { status: 503, headers: privateHeaders });
    }
    const result = data as { items?: unknown; hasMore?: unknown; nextOffset?: unknown };
    return NextResponse.json({
      cases: Array.isArray(result.items) ? result.items : [],
      page: { offset: offset.data, limit: 50, hasMore: result.hasMore === true,
        nextOffset: typeof result.nextOffset === "number" ? result.nextOffset : offset.data }
    }, { headers: privateHeaders });
  } catch {
    return NextResponse.json({ error: "No se pudieron consultar las excepciones de comisiones." }, { status: 503, headers: privateHeaders });
  }
}

const reviewSchema = z.object({
  caseId: z.string().uuid(),
  decision: z.enum(["adjustment_recorded", "no_adjustment_required"]),
  adjustmentArs: z.number().int().positive().max(2_147_483_647).optional(),
  reasonCode: reasonCodeSchema.optional(),
  reference: z.string().trim().min(3).max(120).optional(),
  notes: z.string().trim().max(500).optional()
}).strict().superRefine((value, ctx) => {
  if (value.decision === "adjustment_recorded") {
    if (value.adjustmentArs === undefined) ctx.addIssue({ code: "custom", path: ["adjustmentArs"], message: "Ingresá el importe del ajuste." });
    if (!value.reasonCode) ctx.addIssue({ code: "custom", path: ["reasonCode"], message: "Seleccioná el motivo." });
    if (!value.reference) ctx.addIssue({ code: "custom", path: ["reference"], message: "Ingresá una referencia externa." });
  } else {
    if (value.adjustmentArs !== undefined || value.reasonCode !== undefined || value.reference !== undefined) {
      ctx.addIssue({ code: "custom", message: "La revisión sin ajuste no admite importes ni referencias de ajuste." });
    }
    if (!value.notes || value.notes.trim().length < 3) ctx.addIssue({ code: "custom", path: ["notes"], message: "Explicá por qué no corresponde un ajuste." });
  }
});

export async function POST(request: Request) {
  const context = await getAdminContext();
  if (!context) return NextResponse.json({ error: "Acceso administrativo no autorizado." }, { status: 403, headers: privateHeaders });
  let raw: unknown;
  try {
    raw = await readJsonBodyLimited(request, 16_384);
  } catch (error) {
    return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "Solicitud inválida." }, { status: 400, headers: privateHeaders });
  }
  const parsed = reviewSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({
    error: "Revisá la decisión, el importe, el motivo y la referencia.",
    fields: parsed.error.flatten().fieldErrors
  }, { status: 400, headers: privateHeaders });
  const { data, error } = await context.admin.rpc("admin_review_partner_commission_exception_case", {
    p_actor_id: context.user.id, p_case_id: parsed.data.caseId, p_decision: parsed.data.decision,
    p_adjustment_ars: parsed.data.adjustmentArs ?? null, p_reason_code: parsed.data.reasonCode ?? null,
    p_reference: parsed.data.reference ?? null, p_notes: parsed.data.notes ?? null
  });
  if (error) {
    const message = error.message ?? "";
    if (message.includes("ACTOR_FORBIDDEN")) return NextResponse.json({ error: "Tu permiso administrativo para revisar conciliaciones B2B ya no está vigente." }, { status: 403, headers: privateHeaders });
    if (message.includes("CASE_NOT_FOUND")) return NextResponse.json({ error: "La excepción ya no está disponible. Actualizá la lista." }, { status: 404, headers: privateHeaders });
    if (message.includes("ALREADY_REVIEWED")) return NextResponse.json({ error: "Esta excepción ya fue revisada. Actualizá la lista." }, { status: 409, headers: privateHeaders });
    if (message.includes("ADJUSTMENT_CAP_EXCEEDED")) return NextResponse.json({ error: "El ajuste supera la comisión original disponible para conciliar." }, { status: 409, headers: privateHeaders });
    if (message.includes("INPUT_INVALID") || message.includes("ADJUSTMENT_INPUT_INVALID") || message.includes("NO_ADJUSTMENT_REASON_REQUIRED")) return NextResponse.json({ error: "Los datos de revisión no son válidos." }, { status: 400, headers: privateHeaders });
    return NextResponse.json({ error: "No se pudo registrar la revisión de la excepción." }, { status: 503, headers: privateHeaders });
  }
  return NextResponse.json({ review: data }, { status: 201, headers: privateHeaders });
}
