import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildMemorialBiographyUpdate, isPaidOrder, publishedMemorialDetailsSchema } from "@/lib/memorial-wizard";
import { getCommercialPlan } from "@/lib/commercial";
import { readJsonBodyLimited, requestBodyErrorResponse } from "@/lib/security/request-body-limit";

export const dynamic = "force-dynamic";
export const revalidate = 0;
const idSchema = z.string().uuid();
const json = (body: unknown, status = 200) => NextResponse.json(body, {
  status, headers: { "Cache-Control": "private, no-store, max-age=0", "Pragma": "no-cache", "Vary": "Cookie" }
});

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) { const { id } = await params; 
  try {
    if (!idSchema.safeParse(id).success) return json({ error: "Identificador inválido." }, 400);
    const session = await createClient();
    const { data: { user }, error: authError } = await session.auth.getUser();
    if (authError || !user) return json({ error: "Iniciá sesión para editar el homenaje." }, 401);
    let body: unknown;
    try { body = await readJsonBodyLimited(request, 16384); }
    catch (error) { return requestBodyErrorResponse(error) ?? json({ error: "La solicitud no contiene JSON válido." }, 400); }
    const parsed = publishedMemorialDetailsSchema.safeParse(body);
    if (!parsed.success) return json({ error: "Revisá los datos del homenaje.", fields: parsed.error.flatten().fieldErrors }, 400);

    const admin = createAdminClient();
    const { data: memorial, error: memorialError } = await admin.from("memorials")
      .select("id,order_id,is_public,is_preview_draft,published_at,biography_raw,biography_ai_enhanced").eq("id", id).eq("user_id", user.id).maybeSingle();
    if (memorialError) return json({ error: "No se pudo verificar el homenaje." }, 503);
    if (!memorial || !memorial.order_id) return json({ error: "No se encontró un homenaje propio editable." }, 404);
    if (!memorial.is_public || memorial.is_preview_draft || !memorial.published_at)
      return json({ error: "Esta operación está disponible únicamente para homenajes publicados." }, 409);

    const { data: order, error: orderError } = await admin.from("orders")
      .select("id,status,amount_ars,plan_id,paid_at,mp_payment_id,mp_provider_status")
      .eq("id", memorial.order_id).eq("user_id", user.id).maybeSingle();
    if (orderError) return json({ error: "No se pudo verificar el pago." }, 503);
    if (!order || !isPaidOrder(order.status, order.paid_at, order.mp_payment_id, order.mp_provider_status))
      return json({ error: "El pago verificado es requisito para editar este homenaje." }, 403);
    const { data: planRow, error: planError } = await admin.from("plans")
      .select("slug,price_ars").eq("id", order.plan_id).maybeSingle();
    if (planError) return json({ error: "No se pudo verificar el plan contratado." }, 503);
    const plan = planRow ? getCommercialPlan(planRow.slug) : null;
    if (!planRow || !plan || Number(planRow.price_ars) !== plan.priceArs || Number(order.amount_ars) !== plan.priceArs)
      return json({ error: "El plan o el importe de la orden no coincide con el catálogo." }, 409);

    const { biography, ...details } = parsed.data;
    const biographyUpdate = buildMemorialBiographyUpdate(memorial.biography_ai_enhanced, biography);
    const { data: updated, error: updateError } = await admin.from("memorials")
      .update({ ...details, ...biographyUpdate }).eq("id", memorial.id).eq("user_id", user.id).eq("order_id", order.id)
      .eq("is_public", true).eq("is_preview_draft", false).not("published_at", "is", null)
      .select("id,slug,full_name,birth_date,death_date,epitaph,biography_raw,biography_ai_enhanced,cemetery_name,grave_lat,grave_lng,grave_sector_notes,published_at")
      .maybeSingle();
    if (updateError) return json({ error: "No se pudieron guardar los cambios del homenaje." }, updateError.code === "23514" ? 400 : 503);
    if (!updated) return json({ error: "El homenaje dejó de estar disponible para edición. Actualizá la página." }, 409);
    return json({ memorial: updated });
  } catch { return json({ error: "El servicio de edición no está disponible." }, 503); }
}
