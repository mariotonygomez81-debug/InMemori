import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isVerifiedPaidOrder } from "@/lib/payments/order-status";

type RouteContext = { params: Promise<{ orderId: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  const { orderId } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orderId)) {
    return NextResponse.json({ error: "Identificador de orden inválido." }, {
      status: 400, headers: { "Cache-Control": "private, no-store" }
    });
  }

  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: "Iniciá sesión para consultar el estado de tu orden." }, {
        status: 401, headers: { "Cache-Control": "private, no-store", Vary: "Cookie" }
      });
    }

    const { data: order, error } = await supabase.from("orders")
      .select("id,status,amount_ars,paid_at,mp_payment_id,mp_provider_status,tracking_code,tracking_carrier,tracking_url")
      .eq("id", orderId).eq("user_id", user.id).maybeSingle();
    if (error) {
      return NextResponse.json({ error: "No se pudo actualizar el estado de la orden." }, {
        status: 503, headers: { "Cache-Control": "private, no-store", Vary: "Cookie" }
      });
    }
    if (!order) {
      return NextResponse.json({ error: "No encontramos una orden de tu cuenta." }, {
        status: 404, headers: { "Cache-Control": "private, no-store", Vary: "Cookie" }
      });
    }

    const { data: statusEvents, error: eventsError } = await supabase.from("order_status_events")
      .select("id,event_type,previous_status,status,occurred_at")
      .eq("order_id", orderId)
      .order("occurred_at", { ascending: true })
      .order("id", { ascending: true });
    if (eventsError) {
      return NextResponse.json({ error: "No se pudo consultar el historial de tu orden." }, {
        status: 503, headers: { "Cache-Control": "private, no-store", Vary: "Cookie" }
      });
    }

    return NextResponse.json({
      order: {
        id: order.id,
        status: order.status,
        amount_ars: order.amount_ars,
        paid_at: order.paid_at,
        mp_payment_id: order.mp_payment_id,
        mp_provider_status: order.mp_provider_status,
        tracking_code: order.tracking_code,\n        tracking_carrier: order.tracking_carrier,\n        tracking_url: order.tracking_url,
        status_events: statusEvents ?? [],
        verified_paid: isVerifiedPaidOrder(order)
      }
    }, { headers: { "Cache-Control": "private, no-store", Vary: "Cookie" } });
  } catch {
    return NextResponse.json({ error: "El estado de la orden no está disponible temporalmente." }, {
      status: 503, headers: { "Cache-Control": "private, no-store", Vary: "Cookie" }
    });
  }
}
