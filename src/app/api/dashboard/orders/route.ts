import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
export const dynamic = "force-dynamic";
export const revalidate = 0;
const PAGE_SIZE = 50;
const MAX_OFFSET = 100000;
const headers = { "Cache-Control": "private, no-store, max-age=0, must-revalidate", "Vary": "Cookie" };
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const rawOffset = url.searchParams.get("offset") ?? "0";
    const rawStatus = url.searchParams.get("status") ?? "all";
    const allowedStatuses = ["all", "pending", "confirmed", "processing", "shipped"];
    if (!allowedStatuses.includes(rawStatus)) return NextResponse.json({ error: "Filtro de estado inválido." }, { status: 400, headers });
    if (!/^[0-9]+$/.test(rawOffset) || !Number.isSafeInteger(Number(rawOffset)) || Number(rawOffset) > MAX_OFFSET)
      return NextResponse.json({ error: "Página inválida." }, { status: 400, headers });
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError) return NextResponse.json({ error: "No se pudo verificar la sesión." }, { status: 503, headers });
    if (!user) return NextResponse.json({ error: "Iniciá sesión." }, { status: 401, headers });
    const offset = Number(rawOffset);
    let query = supabase.from("orders")
      .select("id,status,amount_ars,paid_at,mp_payment_id,mp_provider_status,tracking_code,tracking_carrier,tracking_url,created_at,plans(name,slug)")
      .eq("user_id", user.id);
    if (rawStatus === "pending") query = query.in("status", ["draft", "pending_payment"]);
    if (rawStatus === "confirmed") query = query.eq("status", "paid");
    if (rawStatus === "processing") query = query.in("status", ["queued_render", "ready_to_print", "printed"]);
    if (rawStatus === "shipped") query = query.eq("status", "shipped");
    const { data, error } = await query.order("created_at", { ascending: false }).order("id", { ascending: false })
      .range(offset, offset + PAGE_SIZE);
    if (error || !data) return NextResponse.json({ error: "No se pudo cargar el historial de órdenes." }, { status: 503, headers });
    const hasMore = data.length > PAGE_SIZE;
    return NextResponse.json({ orders: data.slice(0, PAGE_SIZE), page: { offset, limit: PAGE_SIZE, hasMore, nextOffset: hasMore ? offset + PAGE_SIZE : null } }, { headers });
  } catch {
    return NextResponse.json({ error: "El historial de órdenes no está disponible." }, { status: 503, headers });
  }
}