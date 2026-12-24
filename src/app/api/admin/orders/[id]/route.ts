import { requestBodyErrorResponse, readJsonBodyLimited } from "@/lib/security/request-body-limit";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminContext } from "@/lib/admin/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;
const idSchema = z.string().uuid();
const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("mark_printed") }),
  z.object({
    action: z.literal("ship"),
    trackingCode: z.string().trim().min(3).max(80),
    trackingCarrier: z.string().trim().min(2).max(80),
    trackingUrl: z.string().url().max(500).refine(value => {
      try { return new URL(value).protocol === "https:"; } catch { return false; }
    }, "El enlace de seguimiento debe usar HTTPS.")
  })
]);

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) { const { id } = await params; 
  if (!idSchema.safeParse(id).success) return NextResponse.json({ error: "Orden inválida." }, { status: 400 });
  const context = await getAdminContext();
  if (!context) return NextResponse.json({ error: "Acceso administrativo no autorizado." }, { status: 403 });
  let raw: unknown;
  try { raw = await readJsonBodyLimited(request, 8192); } catch (error) { return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "Solicitud inválida." }, { status: 400, headers: { "Cache-Control": "no-store" } }); }
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Acción o datos logísticos inválidos." }, { status: 400 });
  const { data, error } = await context.admin.rpc("admin_advance_order_fulfillment", {
    p_actor_id: context.user.id, p_order_id: id,
    p_next_status: parsed.data.action === "mark_printed" ? "printed" : "shipped",
    p_tracking_code: parsed.data.action === "ship" ? parsed.data.trackingCode : null,
    p_tracking_carrier: parsed.data.action === "ship" ? parsed.data.trackingCarrier : null,
    p_tracking_url: parsed.data.action === "ship" ? parsed.data.trackingUrl : null
  });
  if (error) {
    const message = error.message ?? "";
    if (message.includes("ADMIN_ORDER_NOT_FOUND")) return NextResponse.json({ error: "No se encontró la orden." }, { status: 404 });
    if (message.includes("ADMIN_ORDER_PAYMENT_NOT_VERIFIED")) return NextResponse.json({ error: "La orden no tiene un pago verificado por Mercado Pago." }, { status: 409 });
    if (message.includes("ADMIN_ORDER_TRANSITION_INVALID")) return NextResponse.json({ error: "La orden no permite esa transición logística." }, { status: 409 });
    if (message.includes("ADMIN_TRACKING_DETAILS_REQUIRED")) return NextResponse.json({ error: "Ingresá transportista, código y enlace HTTPS de seguimiento para despachar." }, { status: 400 });
    return NextResponse.json({ error: "No se pudo actualizar el estado logístico." }, { status: 503 });
  }
  return NextResponse.json({ result: data }, { headers: { "Cache-Control": "no-store" } });
}
