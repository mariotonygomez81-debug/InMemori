import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminContext } from "@/lib/admin/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: Request) {
  const context = await getAdminContext();
  if (!context) return NextResponse.json({ error: "Acceso administrativo no autorizado." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const params = new URL(request.url).searchParams;
  const query = (params.get("q") ?? "").trim().slice(0, 80).toLocaleLowerCase("es");
  const status = params.get("status");
  const allowedStatuses = ["draft","pending_payment","paid","queued_render","ready_to_print","printed","shipped"];
  if (status && !allowedStatuses.includes(status)) return NextResponse.json({ error: "Estado de orden inválido." }, { status: 400 });
  try {
    let requestQuery = context.admin.from("orders")
      .select("id,user_id,status,amount_ars,paid_at,mp_payment_id,mp_provider_status,tracking_code,tracking_carrier,tracking_url,created_at,plans(name,slug)")
      .order("created_at", { ascending: false }).limit(100);
    if (status) requestQuery = requestQuery.eq("status", status);
    const { data: orders, error } = await requestQuery;
    if (error) return NextResponse.json({ error: "No se pudieron cargar las órdenes." }, { status: 503 });
    const ids = Array.from(new Set((orders ?? []).map(order => order.user_id)));
    const { data: profiles, error: profileError } = ids.length
      ? await context.admin.from("profiles").select("id,full_name,email").in("id", ids)
      : { data: [], error: null };
    if (profileError) return NextResponse.json({ error: "No se pudieron resolver los compradores." }, { status: 503 });
    const byId = new Map((profiles ?? []).map(profile => [profile.id, profile]));
    const rows = (orders ?? []).map(order => {
      const { mp_payment_id, user_id, ...safeOrder } = order;
      return {
        ...safeOrder,
        customer: byId.get(order.user_id) ?? null,
        paymentVerified: Boolean(order.paid_at && mp_payment_id && order.mp_provider_status === "approved")
      };
    }).filter(order => !query || [
      order.id, order.customer?.full_name, order.customer?.email,
      order.status, order.tracking_code
    ].some(value => String(value ?? "").toLocaleLowerCase("es").includes(query)));
    return NextResponse.json({ orders: rows }, { headers: { "Cache-Control": "no-store, max-age=0", "Vary": "Cookie" } });
  } catch {
    return NextResponse.json({ error: "No se pudieron cargar las órdenes." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
