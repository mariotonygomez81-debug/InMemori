import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const PAGE_SIZE = 50;
const MAX_OFFSET = 100000;
const headers = {
  "Cache-Control": "private, no-store, max-age=0, must-revalidate",
  "Vary": "Cookie"
};

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const rawOffset = url.searchParams.get("offset") ?? "0";
    if (!/^[0-9]+$/.test(rawOffset) || !Number.isSafeInteger(Number(rawOffset)) || Number(rawOffset) > MAX_OFFSET) {
      return NextResponse.json({ error: "Página inválida." }, { status: 400, headers });
    }

    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError) return NextResponse.json({ error: "No se pudo verificar la sesión." }, { status: 503, headers });
    if (!user) return NextResponse.json({ error: "Iniciá sesión." }, { status: 401, headers });

    const offset = Number(rawOffset);
    const { data, error } = await supabase.from("orders")
      .select("id,status,amount_ars,paid_at,mp_payment_id,mp_provider_status,tracking_code,tracking_carrier,tracking_url,created_at,plans(name,slug)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + PAGE_SIZE);
    if (error || !data) return NextResponse.json({ error: "No se pudo cargar el historial de órdenes." }, { status: 503, headers });

    const hasMore = data.length > PAGE_SIZE;
    const orders = data.slice(0, PAGE_SIZE);
    const orderIds = orders.map(order => order.id);
    const { data: statusEvents, error: eventsError } = orderIds.length
      ? await supabase.from("order_status_events")
        .select("id,order_id,event_type,previous_status,status,occurred_at")
        .in("order_id", orderIds)
        .order("occurred_at", { ascending: true })
        .order("id", { ascending: true })
      : { data: [], error: null };
    if (eventsError || !statusEvents) return NextResponse.json({ error: "No se pudo cargar el seguimiento de las órdenes." }, { status: 503, headers });

    return NextResponse.json({
      orders,
      statusEvents,
      page: { offset, limit: PAGE_SIZE, hasMore, nextOffset: hasMore ? offset + PAGE_SIZE : null }
    }, { headers });
  } catch {
    return NextResponse.json({ error: "El historial de órdenes no está disponible." }, { status: 503, headers });
  }
}
