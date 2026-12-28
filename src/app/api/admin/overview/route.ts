import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/admin/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  const context = await getAdminContext();
  if (!context) return NextResponse.json({ error: "Acceso administrativo no autorizado." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const db = context.admin;
  try {
    const [orders, paid, pending, paymentExceptions, memorials, published, drafts, inconsistentMemorials, failedRenders, users] = await Promise.all([
      db.from("orders").select("id", { count: "exact", head: true }),
      db.from("orders").select("id", { count: "exact", head: true }).not("paid_at", "is", null).eq("mp_provider_status", "approved").not("mp_payment_id", "is", null),
      db.from("orders").select("id", { count: "exact", head: true }).eq("status", "pending_payment"),
      db.from("orders").select("id", { count: "exact", head: true }).in("mp_provider_status", ["refunded", "partially_refunded", "charged_back"]),
      db.from("memorials").select("id", { count: "exact", head: true }),
      db.from("memorials").select("id", { count: "exact", head: true }).eq("is_public", true).eq("is_preview_draft", false).not("published_at", "is", null),
      db.from("memorials").select("id", { count: "exact", head: true }).eq("is_preview_draft", true).eq("is_public", false),
      db.from("memorials").select("id", { count: "exact", head: true }).eq("is_preview_draft", true).eq("is_public", true),
      db.from("render_jobs").select("id", { count: "exact", head: true }).eq("status", "failed"),
      db.from("profiles").select("id", { count: "exact", head: true })
    ]);
    if ([orders,paid,pending,paymentExceptions,memorials,published,drafts,inconsistentMemorials,failedRenders,users].some(result => result.error)) {
      return NextResponse.json({ error: "No se pudieron consultar las métricas administrativas." }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({
      access: context.access,
      metrics: {
        totalOrders: orders.count ?? 0, verifiedPaidOrders: paid.count ?? 0,
        pendingPaymentOrders: pending.count ?? 0, paymentExceptionOrders: paymentExceptions.count ?? 0, totalMemorials: memorials.count ?? 0,
        publishedMemorials: published.count ?? 0, previewDrafts: drafts.count ?? 0,
        inconsistentMemorialStates: inconsistentMemorials.count ?? 0,
        failedRenders: failedRenders.count ?? 0, registeredUsers: users.count ?? 0
      }
    }, { headers: { "Cache-Control": "no-store, max-age=0", "Vary": "Cookie" } });
  } catch {
    return NextResponse.json({ error: "No se pudieron consultar las métricas administrativas." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
