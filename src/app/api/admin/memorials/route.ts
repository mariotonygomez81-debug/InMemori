import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/admin/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: Request) {
  const context = await getAdminContext();
  if (!context) return NextResponse.json({ error: "Acceso administrativo no autorizado." }, { status: 403 });
  const query = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 80).toLocaleLowerCase("es");
  try {
    const { data, error } = await context.admin.from("memorials")
      .select("id,user_id,order_id,slug,category,full_name,is_public,is_preview_draft,published_at,created_at")
      .order("created_at", { ascending: false }).limit(150);
    if (error) return NextResponse.json({ error: "No se pudieron consultar los homenajes." }, { status: 503 });
    const ids = Array.from(new Set((data ?? []).map(item => item.user_id)));
    const { data: owners, error: ownersError } = ids.length
      ? await context.admin.from("profiles").select("id,full_name").in("id", ids)
      : { data: [], error: null };
    if (ownersError) return NextResponse.json({ error: "No se pudieron consultar los titulares." }, { status: 503 });
    const orderIds = Array.from(new Set((data ?? []).map(item => item.order_id).filter(Boolean)));
    const { data: orders, error: ordersError } = orderIds.length
      ? await context.admin.from("orders").select("id,user_id,plan_id,status,amount_ars,paid_at,mp_payment_id,mp_provider_status").in("id", orderIds)
      : { data: [], error: null };
    if (ordersError) return NextResponse.json({ error: "No se pudo verificar la elegibilidad de las placas." }, { status: 503 });
    const planIds = Array.from(new Set((orders ?? []).map(order => order.plan_id)));
    const { data: plans, error: plansError } = planIds.length
      ? await context.admin.from("plans").select("id,price_ars,plaques_count").in("id", planIds)
      : { data: [], error: null };
    if (plansError) return NextResponse.json({ error: "No se pudo verificar el catálogo de placas." }, { status: 503 });
    const platesResult = orderIds.length
      ? await context.admin.from("memorial_qr_plates").select("memorial_id").in("memorial_id", (data ?? []).map(item => item.id))
      : { data: [], error: null };
    if (platesResult.error) return NextResponse.json({ error: "No se pudo verificar el estado de las placas." }, { status: 503 });
    const plates = platesResult.data ?? [];
    const byOwner = new Map((owners ?? []).map(owner => [owner.id, owner.full_name]));
    const byOrder = new Map((orders ?? []).map(order => [order.id, order]));
    const byPlan = new Map((plans ?? []).map(plan => [plan.id, plan]));
    const plateIds = new Set((plates ?? []).map(plate => plate.memorial_id));
    const memorials = (data ?? []).map(item => {
      const order = item.order_id ? byOrder.get(item.order_id) : null;
      const plan = order ? byPlan.get(order.plan_id) : null;
      const plateEligible = Boolean(order && plan && order.user_id === item.user_id &&
        ["paid","queued_render","ready_to_print","printed","shipped"].includes(order.status) &&
        order.paid_at && order.mp_payment_id && order.mp_provider_status === "approved" &&
        Number(order.amount_ars) === Number(plan.price_ars) && Number(plan.plaques_count) > 0);
      return {
        id: item.id, slug: item.slug, category: item.category, full_name: item.full_name,
        is_public: item.is_public, is_preview_draft: item.is_preview_draft,
        published_at: item.published_at, created_at: item.created_at,
        ownerName: byOwner.get(item.user_id) ?? "Titular",
        plateEligible, plateReady: plateIds.has(item.id)
      };
    }).filter(item => !query || [item.slug,item.full_name,item.ownerName,item.category].some(value => String(value ?? "").toLocaleLowerCase("es").includes(query)));
    return NextResponse.json({ memorials }, { headers: { "Cache-Control": "no-store, max-age=0", "Vary": "Cookie" } });
  } catch {
    return NextResponse.json({ error: "No se pudieron consultar los homenajes." }, { status: 503 });
  }
}
