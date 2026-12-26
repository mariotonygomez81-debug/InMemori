import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/admin/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const PAGE_SIZE = 50;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  const context = await getAdminContext();
  if (!context) return NextResponse.json({ error: "Acceso administrativo no autorizado." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const params = new URL(request.url).searchParams;
  const query = (params.get("q") ?? "").trim().replace(/[,%()]/g, " ").replace(/\s+/g, " ").slice(0, 80);
  const rawOffset = params.get("offset") ?? "0";
  if (!/^(0|[1-9][0-9]{0,5})$/.test(rawOffset) || !Number.isSafeInteger(Number(rawOffset)) || Number(rawOffset) > 100_000) {
    return NextResponse.json({ error: "El desplazamiento solicitado no es válido." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const offset = Number(rawOffset);
  const status = params.get("status");
  const allowedStatuses = ["all","draft","pending_payment","paid","queued_render","ready_to_print","printed","shipped","payment_rejected","payment_cancelled","payment_exception"];
  if (status && !allowedStatuses.includes(status)) return NextResponse.json({ error: "Estado de orden inválido." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  try {
    let matchingUserIds: string[] = [];
    if (query) {
      const { data: matchingProfiles, error: matchingProfilesError } = await context.admin.from("profiles")
        .select("id").or(`full_name.ilike.%${query}%,email.ilike.%${query}%`).limit(500);
      if (matchingProfilesError) return NextResponse.json({ error: "No se pudo completar la búsqueda de compradores." }, { status: 503, headers: { "Cache-Control": "no-store" } });
      matchingUserIds = (matchingProfiles ?? []).map(profile => profile.id);
    }

    let requestQuery = context.admin.from("orders")
      .select("id,user_id,status,amount_ars,paid_at,mp_payment_id,mp_provider_status,tracking_code,tracking_carrier,tracking_url,created_at,plans(name,slug)")
      .order("created_at", { ascending: false }).order("id", { ascending: false });
    if (status === "payment_rejected") requestQuery = requestQuery.eq("mp_provider_status", "rejected");
    else if (status === "payment_cancelled") requestQuery = requestQuery.eq("mp_provider_status", "cancelled");
    else if (status === "payment_exception") requestQuery = requestQuery.in("mp_provider_status", ["refunded", "partially_refunded", "charged_back"]);
    else if (status && status !== "all") requestQuery = requestQuery.eq("status", status);
    if (query) {
      const filters = [`tracking_code.ilike.%${query}%`];
      if (UUID.test(query)) filters.push(`id.eq.${query}`);
      if (matchingUserIds.length) filters.push(`user_id.in.(${matchingUserIds.join(",")})`);
      requestQuery = requestQuery.or(filters.join(","));
    }
    const { data: rows, error } = await requestQuery.range(offset, offset + PAGE_SIZE);
    if (error) return NextResponse.json({ error: "No se pudieron cargar las órdenes." }, { status: 503, headers: { "Cache-Control": "no-store" } });
    const page = (rows ?? []).slice(0, PAGE_SIZE);
    const ids = Array.from(new Set(page.map(order => order.user_id)));
    const { data: profiles, error: profileError } = ids.length
      ? await context.admin.from("profiles").select("id,full_name,email").in("id", ids)
      : { data: [], error: null };
    if (profileError) return NextResponse.json({ error: "No se pudieron resolver los compradores." }, { status: 503, headers: { "Cache-Control": "no-store" } });
    const byId = new Map((profiles ?? []).map(profile => [profile.id, profile]));
    const orders = page.map(order => {
      const { mp_payment_id, user_id, ...safeOrder } = order;
      return {
        ...safeOrder,
        customer: byId.get(order.user_id) ?? null,
        paymentVerified: Boolean(order.paid_at && mp_payment_id && order.mp_provider_status === "approved")
      };
    });
    return NextResponse.json({ orders, hasMore: (rows ?? []).length > PAGE_SIZE, nextOffset: offset + page.length, pageSize: PAGE_SIZE }, { headers: { "Cache-Control": "no-store, max-age=0", "Vary": "Cookie" } });
  } catch {
    return NextResponse.json({ error: "No se pudieron cargar las órdenes." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
