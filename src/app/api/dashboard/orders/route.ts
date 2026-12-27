import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
export const dynamic = "force-dynamic";
export const revalidate = 0;
const PAGE_SIZE = 50;
const MAX_OFFSET = 100000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const headers = { "Cache-Control": "private, no-store, max-age=0, must-revalidate", "Vary": "Cookie" };
function escapeLikePattern(value: string) {
  return value.replace(/[\\%_]/g, character => "\\" + character);
}
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const rawOffset = url.searchParams.get("offset") ?? "0";
    const rawStatus = url.searchParams.get("status") ?? "all";
    const rawQuery = url.searchParams.get("q") ?? "";
    const query = rawQuery.trim();
    const allowedStatuses = ["all", "pending", "confirmed", "processing", "shipped"];
    if (!allowedStatuses.includes(rawStatus)) return NextResponse.json({ error: "Filtro de estado inválido." }, { status: 400, headers });
    if (!/^[0-9]+$/.test(rawOffset) || !Number.isSafeInteger(Number(rawOffset)) || Number(rawOffset) > MAX_OFFSET)
      return NextResponse.json({ error: "Página inválida." }, { status: 400, headers });
    if (rawQuery.trim().length > 100) return NextResponse.json({ error: "La búsqueda admite hasta 100 caracteres." }, { status: 400, headers });
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError) return NextResponse.json({ error: "No se pudo verificar la sesión." }, { status: 503, headers });
    if (!user) return NextResponse.json({ error: "Iniciá sesión." }, { status: 401, headers });
    const offset = Number(rawOffset);
    let planIds: string[] | null = null;
    if (query && !UUID_PATTERN.test(query)) {
      const { data: plans, error: plansError } = await supabase.from("plans")
        .select("id")
        .ilike("name", "%" + escapeLikePattern(query) + "%");
      if (plansError) return NextResponse.json({ error: "No se pudo buscar el nombre del plan." }, { status: 503, headers });
      planIds = (plans ?? []).map(plan => plan.id);
      if (!planIds.length) {
        return NextResponse.json({ orders: [], page: { offset, limit: PAGE_SIZE, hasMore: false, nextOffset: null } }, { headers });
      }
    }
    let queryBuilder = supabase.from("orders")
      .select("id,status,amount_ars,paid_at,mp_payment_id,mp_provider_status,tracking_code,tracking_carrier,tracking_url,created_at,plans(name,slug)")
      .eq("user_id", user.id);
    if (query && UUID_PATTERN.test(query)) queryBuilder = queryBuilder.eq("id", query);
    else if (planIds) queryBuilder = queryBuilder.in("plan_id", planIds);
    if (rawStatus === "pending") queryBuilder = queryBuilder.in("status", ["draft", "pending_payment"]);
    if (rawStatus === "confirmed") queryBuilder = queryBuilder.eq("status", "paid");
    if (rawStatus === "processing") queryBuilder = queryBuilder.in("status", ["queued_render", "ready_to_print", "printed"]);
    if (rawStatus === "shipped") queryBuilder = queryBuilder.eq("status", "shipped");
    const { data, error } = await queryBuilder.order("created_at", { ascending: false }).order("id", { ascending: false })
      .range(offset, offset + PAGE_SIZE);
    if (error || !data) return NextResponse.json({ error: "No se pudo cargar el historial de órdenes." }, { status: 503, headers });
    const hasMore = data.length > PAGE_SIZE;
    return NextResponse.json({ orders: data.slice(0, PAGE_SIZE), page: { offset, limit: PAGE_SIZE, hasMore, nextOffset: hasMore ? offset + PAGE_SIZE : null } }, { headers });
  } catch {
    return NextResponse.json({ error: "El historial de órdenes no está disponible." }, { status: 503, headers });
  }
}