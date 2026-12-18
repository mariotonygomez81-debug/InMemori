import { NextResponse } from "next/server";
import { getRuntimeEnv } from "@/lib/runtime-env";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { summarizePartnerOrders } from "@/lib/partners";

export async function GET() {
  try {
    const userClient = await createClient();
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Autenticación requerida." }, { status: 401 });
    const { data: profile, error: profileError } = await userClient.from("profiles")
      .select("id,role,partner_code").eq("id", user.id).maybeSingle();
    if (profileError) return NextResponse.json({ error: "No se pudo validar el perfil." }, { status: 503 });
    if (!profile || profile.role !== "partner" || !profile.partner_code) {
      return NextResponse.json({ error: "Acceso exclusivo para aliados habilitados." }, { status: 403 });
    }

    const admin = createAdminClient();
    const [{ data: orders, error: ordersError }, { data: intakes, error: intakesError }, { data: summary, error: summaryError }, { data: settlements, error: settlementsError }] = await Promise.all([
      admin.from("orders").select("id,status,amount_ars,commission_ars,created_at,plans(name,slug)")
        .eq("partner_id", user.id).order("created_at", { ascending: false }).limit(100),
      admin.from("partner_counter_intakes")
        .select("id,status,amount_ars,created_at,customer_name,plans(name,slug)")
        .eq("partner_id", user.id).order("created_at", { ascending: false }).limit(100),
      admin.rpc("get_partner_commission_summary", { p_partner_id: user.id }),
      admin.from("partner_commission_settlements").select("id,reference,total_ars,item_count,created_at")
        .eq("partner_id", user.id).order("created_at", { ascending: false }).limit(100)
    ]);
    if (ordersError || intakesError || summaryError || settlementsError) return NextResponse.json({ error: "No se pudo cargar la actividad del aliado." }, { status: 503 });
    const safeOrders = orders ?? [];
    const metrics = {
      ...summarizePartnerOrders(safeOrders, Number(summary?.settled_commission_ars ?? 0)),
      paidOrderCount: Number(summary?.paid_order_count ?? 0),
      paidSalesArs: Number(summary?.paid_sales_ars ?? 0),
      accruedCommissionArs: Number(summary?.accrued_commission_ars ?? 0),
      settledCommissionArs: Number(summary?.settled_commission_ars ?? 0),
      pendingCommissionArs: Number(summary?.pending_commission_ars ?? 0)
    };
    const baseUrl = getRuntimeEnv("NEXT_PUBLIC_APP_URL")?.replace(/\/$/, "");
    return NextResponse.json({
      partnerCode: profile.partner_code,
      referralUrl: baseUrl ? `${baseUrl}/?ref=${encodeURIComponent(profile.partner_code)}` : null,
      metrics,
      orders: safeOrders,
      counterIntakes: intakes ?? [],\n      settlements: settlements ?? [],\n      commissionSummary: summary
    }, { headers: { "Cache-Control": "no-store, max-age=0", "Vary": "Cookie" } });
  } catch {
    return NextResponse.json({ error: "No se pudo cargar el portal de aliados." }, { status: 503 });
  }
}
