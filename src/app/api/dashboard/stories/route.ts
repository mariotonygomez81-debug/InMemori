import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;
const PAGE_SIZE = 50;
const querySchema = z.object({
  offset: z.coerce.number().int().min(0).max(100000).default(0)
});

export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store, max-age=0, must-revalidate", "Vary": "Cookie" };
  try {
    const url = new URL(request.url);
    const parsed = querySchema.safeParse({ offset: url.searchParams.get("offset") ?? 0 });
    if (!parsed.success) return NextResponse.json({ error: "Página inválida." }, { status: 400, headers });
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError) return NextResponse.json({ error: "No se pudo verificar la sesión." }, { status: 503, headers });
    if (!user) return NextResponse.json({ error: "Iniciá sesión." }, { status: 401, headers });
    const offset = parsed.data.offset;
    const { data, error } = await supabase.from("memorials")
      .select("id,order_id,slug,category,story_purpose,life_status,full_name,birth_date,death_date,epitaph,created_at,archived_at,is_preview_draft,is_public,published_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + PAGE_SIZE);
    if (error || !data) return NextResponse.json({ error: "No se pudo cargar la biblioteca." }, { status: 503, headers });
    const hasMore = data.length > PAGE_SIZE;
    const stories = data.slice(0, PAGE_SIZE);
    const orderIds = Array.from(new Set(stories.map(story => story.order_id).filter((id): id is string => Boolean(id))));
    const { data: orders, error: ordersError } = orderIds.length
      ? await supabase.from("orders")
        .select("id,status,paid_at,mp_payment_id,mp_provider_status,plans(slug)")
        .eq("user_id", user.id)
        .in("id", orderIds)
      : { data: [], error: null };
    if (ordersError || !orders) return NextResponse.json({ error: "No se pudo verificar la elegibilidad de las historias." }, { status: 503, headers });
    const isVerifiedPaid = (order: typeof orders[number]) =>
      ["paid", "queued_render", "ready_to_print", "printed", "shipped"].includes(order.status)
      && Boolean(order.paid_at && order.mp_payment_id && order.mp_provider_status === "approved");
    const verifiedPaidOrderIds = orders.filter(isVerifiedPaid).map(order => order.id);
    const capsuleEligibleOrderIds = orders.filter(order => {
      const plan = Array.isArray(order.plans) ? order.plans[0] : order.plans;
      return isVerifiedPaid(order) && plan?.slug === "legado";
    }).map(order => order.id);
    return NextResponse.json({
      stories, verifiedPaidOrderIds, capsuleEligibleOrderIds,
      page: { offset, limit: PAGE_SIZE, hasMore, nextOffset: hasMore ? offset + PAGE_SIZE : null }
    }, { headers });
  } catch {
    return NextResponse.json({ error: "La biblioteca no está disponible." }, { status: 503, headers });
  }
}
