import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/admin/server";
import { readJsonBodyLimited, requestBodyErrorResponse } from "@/lib/security/request-body-limit";
import { partnerCommissionSettlementSchema } from "@/lib/partner-commissions";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  const context = await getAdminContext();
  if (!context) return NextResponse.json({ error: "Acceso administrativo no autorizado." }, { status: 403 });
  try {
    const [partnersResult, ordersResult, settledResult, settlementsResult] = await Promise.all([
      context.admin.from("partner_accounts").select("user_id,partner_code,profiles(full_name,email)")
        .eq("active", true).order("partner_code").limit(1000),
      context.admin.from("orders")
        .select("id,partner_id,amount_ars,commission_ars,commission_rate_snapshot,paid_at,created_at,plans(name,slug)")
        .in("status", ["paid", "queued_render", "ready_to_print", "printed", "shipped"])
        .not("partner_id", "is", null).not("paid_at", "is", null)
        .not("mp_payment_id", "is", null).not("commission_rate_snapshot", "is", null).eq("mp_provider_status", "approved")
        .gt("commission_ars", 0).order("paid_at", { ascending: true }).limit(2000),
      context.admin.from("partner_commission_settlement_items").select("order_id").limit(10000),
      context.admin.from("partner_commission_settlements")
        .select("id,partner_id,reference,total_ars,item_count,created_at")
        .order("created_at", { ascending: false }).limit(100)
    ]);
    if (partnersResult.error || ordersResult.error || settledResult.error || settlementsResult.error) {
      return NextResponse.json({ error: "No se pudo consultar el estado de comisiones." }, { status: 503 });
    }
    const settledOrderIds = new Set((settledResult.data ?? []).map(item => item.order_id));
    const orders = (ordersResult.data ?? []).filter(order => !settledOrderIds.has(order.id));
    const partners = (partnersResult.data ?? []).map(partner => ({
      id: partner.user_id,
      partner_code: partner.partner_code,
      full_name: partner.profiles?.[0]?.full_name ?? null,
      email: partner.profiles?.[0]?.email ?? null
    }));
    const partnerNames = new Map(partners.map(partner => [
      partner.id, partner.full_name || partner.email || partner.partner_code
    ]));
    const settlements = (settlementsResult.data ?? []).map(item => ({
      ...item, partner_name: partnerNames.get(item.partner_id) ?? "Aliado"
    }));
    return NextResponse.json({
      partners,
      eligibleOrders: orders,
      settlements
    }, { headers: { "Cache-Control": "no-store, max-age=0", "Vary": "Cookie" } });
  } catch {
    return NextResponse.json({ error: "No se pudo consultar el estado de comisiones." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  const context = await getAdminContext();
  if (!context) return NextResponse.json({ error: "Acceso administrativo no autorizado." }, { status: 403 });
  let raw: unknown;
  try {
    raw = await readJsonBodyLimited(request, 16384);
  } catch (error) {
    return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "Solicitud inválida." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const parsed = partnerCommissionSettlementSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({
    error: "Revisá el aliado, las órdenes y la referencia de liquidación.",
    fields: parsed.error.flatten().fieldErrors
  }, { status: 400 });
  const { data, error } = await context.admin.rpc("admin_record_partner_commission_settlement", {
    p_actor_id: context.user.id,
    p_partner_id: parsed.data.partnerId,
    p_order_ids: parsed.data.orderIds,
    p_reference: parsed.data.reference,
    p_notes: parsed.data.notes ?? null
  });
  if (error) {
    const message = error.message ?? "";
    if (message.includes("ACTOR_FORBIDDEN")) return NextResponse.json({ error: "Tu acceso administrativo ya no está habilitado." }, { status: 403 });
    if (message.includes("PARTNER_INVALID")) return NextResponse.json({ error: "El aliado seleccionado no está habilitado." }, { status: 409 });
    if (message.includes("ORDER_NOT_FOUND")) return NextResponse.json({ error: "Una o más órdenes ya no están disponibles." }, { status: 404 });
    if (message.includes("ORDER_ALREADY_SETTLED")) return NextResponse.json({ error: "Una o más órdenes ya fueron liquidadas. Actualizá la lista." }, { status: 409 });
    if (message.includes("PAYMENT_NOT_VERIFIED")) return NextResponse.json({ error: "Solo se liquidan órdenes con pago aprobado y verificado." }, { status: 409 });
    if (message.includes("ORDER_PARTNER_MISMATCH")) return NextResponse.json({ error: "Todas las órdenes deben pertenecer al mismo aliado." }, { status: 409 });
    if (message.includes("NO_COMMISSION")) return NextResponse.json({ error: "Las órdenes seleccionadas no tienen comisión liquidable." }, { status: 409 });
    if (message.includes("INPUT_INVALID")) return NextResponse.json({ error: "Los datos de liquidación no son válidos." }, { status: 400 });
    return NextResponse.json({ error: "No se pudo registrar la liquidación. Actualizá la lista y verificá si ya existe." }, { status: 409 });
  }
  return NextResponse.json({ settlement: data }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
