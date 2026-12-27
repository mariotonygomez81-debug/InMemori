import { NextResponse } from "next/server";
import { getRuntimeEnv } from "@/lib/runtime-env";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { summarizePartnerOrders } from "@/lib/partners";

const PAGE_SIZE = 50;
const MAX_OFFSET = 100000;
const privateHeaders = { "Cache-Control": "private, no-store, max-age=0, must-revalidate", "Vary": "Cookie" };
const sections = ["orders", "counterIntakes", "settlements"] as const;
const ORDER_STATUSES = ["all", "draft", "pending_payment", "paid", "queued_render", "ready_to_print", "printed", "shipped"] as const;
type Section = typeof sections[number];

function parseOffset(value: string | null): number | null {
  if (value === null) return 0;
  if (!/^(0|[1-9][0-9]*)$/.test(value)) return null;
  const offset = Number(value);
  return Number.isSafeInteger(offset) && offset <= MAX_OFFSET ? offset : null;
}

function pagePayload<T>(rows: T[] | null, offset: number, totalCount: number | null) {
  const values = rows ?? [];
  const hasMore = values.length > PAGE_SIZE;
  return {
    items: values.slice(0, PAGE_SIZE),
    page: { offset, limit: PAGE_SIZE, hasMore, nextOffset: hasMore ? offset + PAGE_SIZE : null, totalCount }
  };
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const rawSection = url.searchParams.get("section");
    if (rawSection !== null && !sections.includes(rawSection as Section)) {
      return NextResponse.json({ error: "Sección de historial inválida." }, { status: 400, headers: privateHeaders });
    }
    const offset = parseOffset(url.searchParams.get("offset"));
    if (offset === null) return NextResponse.json({ error: "Desplazamiento de página inválido." }, { status: 400, headers: privateHeaders });
    const rawStatus = rawSection === "orders" ? (url.searchParams.get("status") ?? "all") : "all";
    if (rawSection === "orders" && !ORDER_STATUSES.includes(rawStatus as typeof ORDER_STATUSES[number])) {
      return NextResponse.json({ error: "Estado de orden inválido." }, { status: 400, headers: privateHeaders });
    }
    const rawSearch = rawSection === "orders" ? (url.searchParams.get("q") ?? "").trim() : "";
    if (rawSearch.length > 100) {
      return NextResponse.json({ error: "La búsqueda no puede superar los 100 caracteres." }, { status: 400, headers: privateHeaders });
    }

    const userClient = await createClient();
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Autenticación requerida." }, { status: 401, headers: privateHeaders });
    const { data: partnerAccount, error: partnerError } = await userClient.from("partner_accounts")
      .select("user_id,partner_code,commission_rate").eq("user_id", user.id).eq("active", true).maybeSingle();
    if (partnerError) return NextResponse.json({ error: "No se pudo validar la relación comercial." }, { status: 503, headers: privateHeaders });
    if (!partnerAccount || !partnerAccount.partner_code) {
      return NextResponse.json({ error: "Acceso exclusivo para aliados habilitados." }, { status: 403, headers: privateHeaders });
    }

    const admin = createAdminClient();
    const queryOrders = async (status: typeof ORDER_STATUSES[number] = "all", search = "") => {
      let query = admin.from("orders").select("id,status,amount_ars,commission_ars,created_at,plans(name,slug)", { count: "exact" })
        .eq("partner_id", user.id);
      if (status !== "all") query = query.eq("status", status);
      if (search) {
        const orderId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(search) ? search : null;
        const escapedSearch = search.replace(/[\\%_]/g, "\\    const admin = createAdminClient();
    const queryOrders = (status: typeof ORDER_STATUSES[number] = "all") => {
      let query = admin.from("orders").select("id,status,amount_ars,commission_ars,created_at,plans(name,slug)", { count: "exact" })
        .eq("partner_id", user.id);
      if (status !== "all") query = query.eq("status", status);
      return query.order("created_at", { ascending: false }).order("id", { ascending: false }).range(offset, offset + PAGE_SIZE);
    };");
        const { data: matchingPlans, error: plansError } = await admin.from("plans").select("id")
          .ilike("name", `%${escapedSearch}%`);
        if (plansError) return { data: null, count: null, error: plansError };
        const conditions: string[] = [];
        if (orderId) conditions.push(`id.eq.${orderId}`);
        const planIds = (matchingPlans ?? []).map((plan) => plan.id);
        if (planIds.length) conditions.push(`plan_id.in.(${planIds.join(",")})`);
        if (!conditions.length) return { data: [], count: 0, error: null };
        query = query.or(conditions.join(","));
      }
      return query.order("created_at", { ascending: false }).order("id", { ascending: false }).range(offset, offset + PAGE_SIZE);
    };
    const queryIntakes = () => admin.from("partner_counter_intakes")
      .select("id,status,amount_ars,created_at,customer_name,plans(name,slug)", { count: "exact" })
      .eq("partner_id", user.id).order("created_at", { ascending: false }).order("id", { ascending: false }).range(offset, offset + PAGE_SIZE);
    const querySettlements = () => admin.from("partner_commission_settlements").select("id,reference,total_ars,item_count,created_at", { count: "exact" })
      .eq("partner_id", user.id).order("created_at", { ascending: false }).order("id", { ascending: false }).range(offset, offset + PAGE_SIZE);

    if (rawSection === "orders") {
      const { data, count, error } = await queryOrders(rawStatus as typeof ORDER_STATUSES[number], rawSearch);
      if (error) return NextResponse.json({ error: "No se pudo cargar el historial de órdenes." }, { status: 503, headers: privateHeaders });
      const result = pagePayload(data, offset, count);
      return NextResponse.json({ orders: result.items, page: result.page }, { headers: privateHeaders });
    }
    if (rawSection === "counterIntakes") {
      const { data, count, error } = await queryIntakes();
      if (error) return NextResponse.json({ error: "No se pudieron cargar los pedidos de mostrador." }, { status: 503, headers: privateHeaders });
      const result = pagePayload(data, offset, count);
      return NextResponse.json({ counterIntakes: result.items, page: result.page }, { headers: privateHeaders });
    }
    if (rawSection === "settlements") {
      const { data, count, error } = await querySettlements();
      if (error) return NextResponse.json({ error: "No se pudieron cargar las liquidaciones." }, { status: 503, headers: privateHeaders });
      const result = pagePayload(data, offset, count);
      return NextResponse.json({ settlements: result.items, page: result.page }, { headers: privateHeaders });
    }

    const [{ data: orders, count: orderCount, error: ordersError }, { data: intakes, count: intakeCount, error: intakesError }, { data: summary, error: summaryError }, { data: settlements, count: settlementCount, error: settlementsError }] = await Promise.all([
      queryOrders(), queryIntakes(), admin.rpc("get_partner_commission_summary", { p_partner_id: user.id }), querySettlements()
    ]);
    if (ordersError || intakesError || summaryError || settlementsError) {
      return NextResponse.json({ error: "No se pudo cargar la actividad del aliado." }, { status: 503, headers: privateHeaders });
    }
    const orderPage = pagePayload(orders, offset, orderCount);
    const intakePage = pagePayload(intakes, offset, intakeCount);
    const settlementPage = pagePayload(settlements, offset, settlementCount);
    const metrics = {
      ...summarizePartnerOrders(orderPage.items, Number(summary?.settled_commission_ars ?? 0)),
      orderCount: orderCount ?? 0,
      paidOrderCount: Number(summary?.paid_order_count ?? 0),
      paidSalesArs: Number(summary?.paid_sales_ars ?? 0),
      accruedCommissionArs: Number(summary?.accrued_commission_ars ?? 0),
      settledCommissionArs: Number(summary?.settled_commission_ars ?? 0),
      pendingCommissionArs: Number(summary?.pending_commission_ars ?? 0)
    };
    const baseUrl = getRuntimeEnv("NEXT_PUBLIC_APP_URL")?.replace(/\/$/, "");
    return NextResponse.json({
      partnerCode: partnerAccount.partner_code,
      referralUrl: baseUrl ? `${baseUrl}/?ref=${encodeURIComponent(partnerAccount.partner_code)}` : null,
      metrics,
      orders: orderPage.items,
      counterIntakes: intakePage.items,
      settlements: settlementPage.items,
      pages: { orders: orderPage.page, counterIntakes: intakePage.page, settlements: settlementPage.page },
      commissionSummary: summary
    }, { headers: privateHeaders });
  } catch {
    return NextResponse.json({ error: "No se pudo cargar el portal de aliados." }, { status: 503, headers: privateHeaders });
  }
}
