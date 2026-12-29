import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isPaidOrder, memorialWizardSchema } from "@/lib/memorial-wizard";
import { getCommercialPlan } from "@/lib/commercial";
import { readJsonBodyLimited, requestBodyErrorResponse } from "@/lib/security/request-body-limit";

const idSchema = z.string().uuid();
type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteContext) { const { id } = await params; 
  try {
    if (!idSchema.safeParse(id).success) return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
    const userClient = await createClient();
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Iniciá sesión para guardar el homenaje." }, { status: 401 });

    let body: unknown;
    try { body = await readJsonBodyLimited(request, 16384); }
    catch (error) { return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "La solicitud no contiene JSON válido." }, { status: 400, headers: { "Cache-Control": "no-store" } }); }
    const parsed = memorialWizardSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({
      error: "Revisá los datos del homenaje.",
      fields: parsed.error.flatten().fieldErrors
    }, { status: 400 });

    const admin = createAdminClient();
    const { data: memorial, error: memorialError } = await admin.from("memorials")
      .select("id,order_id,user_id,is_preview_draft,is_public,story_purpose,life_status")
      .eq("id", id).eq("user_id", user.id).maybeSingle();
    if (memorialError) return NextResponse.json({ error: "No se pudo verificar el homenaje." }, { status: 503 });
    if (!memorial || !memorial.order_id || !memorial.is_preview_draft || memorial.is_public) {
      return NextResponse.json({ error: "No se encontró un borrador pago propio editable." }, { status: 404 });
    }

    const { data: order, error: orderError } = await admin.from("orders")
      .select("id,status,amount_ars,plan_id,paid_at,mp_payment_id,mp_provider_status")
      .eq("id", memorial.order_id).eq("user_id", user.id).maybeSingle();
    if (orderError) return NextResponse.json({ error: "No se pudo verificar el pago." }, { status: 503 });
    if (!order || !isPaidOrder(order.status, order.paid_at, order.mp_payment_id, order.mp_provider_status)) {
      return NextResponse.json({ error: "El pago verificado es requisito para editar este homenaje." }, { status: 403 });
    }
    const { data: planRow, error: planError } = await admin.from("plans")
      .select("slug,price_ars").eq("id", order.plan_id).maybeSingle();
    if (planError) {
      return NextResponse.json({ error: "No se pudo verificar el plan para guardar el homenaje. Reintentá sin volver a pagar." }, { status: 503 });
    }
    const plan = planRow ? getCommercialPlan(planRow.slug) : null;
    if (!planRow || !plan || Number(planRow.price_ars) !== plan.priceArs || Number(order.amount_ars) !== plan.priceArs) {
      return NextResponse.json({ error: "El plan o el importe de la orden no coincide con el catálogo." }, { status: 409 });
    }

    const updatePayload = {
      ...parsed.data,
      story_purpose: parsed.data.story_purpose ?? memorial.story_purpose,
      life_status: parsed.data.life_status ?? memorial.life_status
    };
    const { data: updated, error: updateError } = await admin.from("memorials")
      .update(updatePayload).eq("id", memorial.id).eq("user_id", user.id)
      .eq("order_id", order.id).eq("is_preview_draft", true).eq("is_public", false)
      .select("id,slug,category,story_purpose,life_status,full_name,birth_date,death_date,epitaph,cemetery_name,grave_lat,grave_lng,grave_sector_notes")
      .maybeSingle();
    if (updateError?.code === "23505") return NextResponse.json({ error: "Ese enlace ya está ocupado. Elegí otro." }, { status: 409 });
    if (updateError) return NextResponse.json({ error: "No se pudieron guardar los cambios." }, { status: 503 });
    if (!updated) return NextResponse.json({ error: "El borrador dejó de estar disponible para edición." }, { status: 409 });
    return NextResponse.json({ memorial: updated }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "El servicio de edición no está disponible." }, { status: 503 });
  }
}
