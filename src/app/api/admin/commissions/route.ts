import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminContext } from "@/lib/admin/server";
import { readJsonBodyLimited, requestBodyErrorResponse } from "@/lib/security/request-body-limit";
import { partnerCommissionSettlementSchema } from "@/lib/partner-commissions";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const privateHeaders = { "Cache-Control": "no-store, max-age=0", "Vary": "Cookie" };
const PAGE_SECTIONS = new Set(["all", "partners", "orders", "settlements"]);
const offsetSchema = z.string().regex(/^(0|[1-9][0-9]{0,5})$/).transform(Number)
  .refine(value => Number.isSafeInteger(value) && value <= 100_000);
const partnerIdSchema = z.string().uuid();

function parseOffset(value: string | null) {
  const parsed = offsetSchema.safeParse(value ?? "0");
  return parsed.success ? parsed.data : null;
}

export async function GET(request: Request) {
  const context = await getAdminContext();
  if (!context) return NextResponse.json({ error: "Acceso administrativo no autorizado." }, {
    status: 403, headers: { "Cache-Control": "no-store" }
  });

  const params = new URL(request.url).searchParams;
  const section = params.get("section") ?? "all";
  if (!PAGE_SECTIONS.has(section)) return NextResponse.json({ error: "La sección solicitada no es válida." }, {
    status: 400, headers: { "Cache-Control": "no-store" }
  });

  const partnerOffset = parseOffset(params.get("partnerOffset"));
  const orderOffset = parseOffset(params.get("orderOffset"));
  const settlementOffset = parseOffset(params.get("settlementOffset"));
  if (partnerOffset === null || orderOffset === null || settlementOffset === null) {
    return NextResponse.json({ error: "El desplazamiento solicitado no es válido." }, {
      status: 400, headers: { "Cache-Control": "no-store" }
    });
  }

  const rawPartnerId = params.get("partnerId");
  const partnerId = rawPartnerId ? partnerIdSchema.safeParse(rawPartnerId) : null;
  if (rawPartnerId && !partnerId?.success) return NextResponse.json({
    error: "El aliado seleccionado no es válido."
  }, { status: 400, headers: { "Cache-Control": "no-store" } });

  try {
    const { data, error } = await context.admin.rpc("admin_list_partner_commission_dashboard", {
      p_actor_id: context.user.id,
      p_partner_offset: partnerOffset,
      p_order_offset: orderOffset,
      p_settlement_offset: settlementOffset,
      p_partner_id: partnerId?.success ? partnerId.data : null
    });
    if (error || !data) return NextResponse.json({ error: "No se pudo consultar el estado de comisiones." }, {
      status: 503, headers: { "Cache-Control": "no-store" }
    });

    if (section === "partners") return NextResponse.json({ partners: data.partners }, { headers: privateHeaders });
    if (section === "orders") return NextResponse.json({
      selectedPartnerId: data.selectedPartnerId, eligibleOrders: data.eligibleOrders
    }, { headers: privateHeaders });
    if (section === "settlements") return NextResponse.json({ settlements: data.settlements }, { headers: privateHeaders });
    return NextResponse.json(data, { headers: privateHeaders });
  } catch {
    return NextResponse.json({ error: "No se pudo consultar el estado de comisiones." }, {
      status: 503, headers: { "Cache-Control": "no-store" }
    });
  }
}

export async function POST(request: Request) {
  const context = await getAdminContext();
  if (!context) return NextResponse.json({ error: "Acceso administrativo no autorizado." }, { status: 403, headers: privateHeaders });
  let raw: unknown;
  try {
    raw = await readJsonBodyLimited(request, 16384);
  } catch (error) {
    return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "Solicitud inválida." }, { status: 400, headers: privateHeaders });
  }
  const parsed = partnerCommissionSettlementSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({
    error: "Revisá el aliado, las órdenes y la referencia de liquidación.",
    fields: parsed.error.flatten().fieldErrors
  }, { status: 400, headers: privateHeaders });
  const { data, error } = await context.admin.rpc("admin_record_partner_commission_settlement", {
    p_actor_id: context.user.id,
    p_partner_id: parsed.data.partnerId,
    p_order_ids: parsed.data.orderIds,
    p_reference: parsed.data.reference,
    p_notes: parsed.data.notes ?? null
  });
  if (error) {
    const message = error.message ?? "";
    if (message.includes("ACTOR_FORBIDDEN")) return NextResponse.json({ error: "Tu acceso administrativo ya no está habilitado." }, { status: 403, headers: privateHeaders });
    if (message.includes("PARTNER_INVALID")) return NextResponse.json({ error: "El aliado seleccionado no está habilitado." }, { status: 409, headers: privateHeaders });
    if (message.includes("ORDER_NOT_FOUND")) return NextResponse.json({ error: "Una o más órdenes ya no están disponibles." }, { status: 404, headers: privateHeaders });
    if (message.includes("ORDER_ALREADY_SETTLED")) return NextResponse.json({ error: "Una o más órdenes ya fueron liquidadas. Actualizá la lista." }, { status: 409, headers: privateHeaders });
    if (message.includes("PAYMENT_NOT_VERIFIED")) return NextResponse.json({ error: "Solo se liquidan órdenes con pago aprobado y verificado." }, { status: 409, headers: privateHeaders });
    if (message.includes("ORDER_PARTNER_MISMATCH")) return NextResponse.json({ error: "Todas las órdenes deben pertenecer al mismo aliado." }, { status: 409, headers: privateHeaders });
    if (message.includes("NO_COMMISSION")) return NextResponse.json({ error: "Las órdenes seleccionadas no tienen comisión liquidable." }, { status: 409, headers: privateHeaders });
    if (message.includes("INPUT_INVALID")) return NextResponse.json({ error: "Los datos de liquidación no son válidos." }, { status: 400, headers: privateHeaders });
    return NextResponse.json({ error: "No se pudo registrar la liquidación. Actualizá la lista y verificá si ya existe." }, { status: 409, headers: privateHeaders });
  }
  return NextResponse.json({ settlement: data }, { status: 201, headers: privateHeaders });
}
