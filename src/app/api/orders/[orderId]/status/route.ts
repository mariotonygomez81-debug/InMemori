import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isVerifiedPaidOrder } from "@/lib/payments/order-status";
type RouteContext = { params: Promise<{ orderId: string }> };
const PAGE_SIZE = 50;
const MAX_OFFSET = 100000;
const headers = { "Cache-Control": "private, no-store, max-age=0, must-revalidate", "Vary": "Cookie" };
export async function GET(request: Request, { params }: RouteContext) {
  const { orderId } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orderId))
    return NextResponse.json({ error: "Identificador de orden inválido." }, { status: 400, headers });
  const rawOffset = new URL(request.url).searchParams.get("offset") ?? "0";
  if (!/^[0-9]+$/.test(rawOffset) || !Number.isSafeInteger(Number(rawOffset)) || Number(rawOffset) > MAX_OFFSET)
    return NextResponse.json({ error: "Página inválida." }, { status: 400, headers });
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError) return NextResponse.json({ error: "No se pudo verificar la sesión." }, { status: 503, headers });
    if (!user) return NextResponse.json({ error: "Iniciá sesión para consultar el estado de tu orden." }, { status: 401, headers });
    const { data: order, error } = await supabase.from("orders")
      .select("id,status,amount_ars,paid_at,mp_payment_id,mp_provider_status,tracking_code,tracking_carrier,tracking_url")
      .eq("id", orderId).eq("user_id", user.id).maybeSingle();
    if (error) return NextResponse.json({ error: "No se pudo actualizar el estado de la orden." }, { status: 503, headers });
    if (!order) return NextResponse.json({ error: "No encontramos una orden de tu cuenta." }, { status: 404, headers });
    const offset = Number(rawOffset);
    const { data: events, error: eventsError } = await supabase.from("order_status_events")
      .select("id,event_type,previous_status,status,occurred_at").eq("order_id", orderId)
      .order("occurred_at", { ascending: true }).order("id", { ascending: true })
      .range(offset, offset + PAGE_SIZE);
    if (eventsError || !events) return NextResponse.json({ error: "No se pudo consultar el historial de tu orden." }, { status: 503, headers });
    const hasMore = events.length > PAGE_SIZE;
    const statusEvents = events.slice(0, PAGE_SIZE);
    return NextResponse.json({
      order: { id: order.id, status: order.status, amount_ars: order.amount_ars, paid_at: order.paid_at,
        mp_payment_id: order.mp_payment_id, mp_provider_status: order.mp_provider_status,
        tracking_code: order.tracking_code, tracking_carrier: order.tracking_carrier, tracking_url: order.tracking_url,
        status_events: statusEvents, verified_paid: isVerifiedPaidOrder(order) },
      page: { offset, limit: PAGE_SIZE, hasMore, nextOffset: hasMore ? offset + PAGE_SIZE : null }
    }, { headers });
  } catch {
    return NextResponse.json({ error: "El estado de la orden no está disponible temporalmente." }, { status: 503, headers });
  }
}