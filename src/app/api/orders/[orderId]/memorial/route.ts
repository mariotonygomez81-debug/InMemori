import { requestBodyErrorResponse, readJsonBodyLimited } from "@/lib/security/request-body-limit";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isPaidOrder, memorialWizardSchema } from "@/lib/memorial-wizard";
import { getCommercialPlan } from "@/lib/commercial";

const idSchema = z.string().uuid();
type RouteContext = { params: Promise<{ orderId: string }> };

export async function POST(request: Request, { params }: RouteContext) { const { orderId } = await params; 
  try {
    if (!idSchema.safeParse(orderId).success) {
      return NextResponse.json({ error: "Identificador de orden inválido." }, { status: 400 });
    }
    const userClient = await createClient();
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Iniciá sesión para crear el homenaje." }, { status: 401 });

    let body: unknown;
    try { body = await readJsonBodyLimited(request, 16384); }
    catch (error) { return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "La solicitud no contiene JSON válido." }, { status: 400, headers: { "Cache-Control": "no-store" } }); }
    const parsed = memorialWizardSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({
      error: "Revisá los datos del homenaje.",
      fields: parsed.error.flatten().fieldErrors
    }, { status: 400 });

    const { data: order, error: orderError } = await userClient.from("orders")
      .select("id,status,amount_ars,plan_id,paid_at,mp_payment_id,mp_provider_status")
      .eq("id", orderId).eq("user_id", user.id).maybeSingle();
    if (orderError) return NextResponse.json({ error: "No se pudo verificar la orden." }, { status: 503 });
    if (!order) return NextResponse.json({ error: "La orden no existe o no pertenece a tu cuenta." }, { status: 404 });
    if (!isPaidOrder(order.status, order.paid_at, order.mp_payment_id, order.mp_provider_status)) {
      return NextResponse.json({ error: "El asistente se habilita cuando el pago está verificado." }, { status: 403 });
    }

    const admin = createAdminClient();
    const { data: planRow, error: planError } = await admin.from("plans")
      .select("slug,price_ars").eq("id", order.plan_id).maybeSingle();
    if (planError) {
      return NextResponse.json({ error: "No se pudo verificar el plan de la orden. Reintentá sin volver a pagar." }, { status: 503 });
    }
    const plan = planRow ? getCommercialPlan(planRow.slug) : null;
    if (!planRow || !plan || Number(planRow.price_ars) !== plan.priceArs || Number(order.amount_ars) !== plan.priceArs) {
      return NextResponse.json({ error: "El plan o el importe de la orden no coincide con el catálogo." }, { status: 409 });
    }
    const input = parsed.data;
    const { data: memorialId, error: createError } = await admin.rpc("create_paid_order_memorial", {
      p_order_id: orderId,
      p_user_id: user.id,
      p_slug: input.slug,
      p_category: input.category,
      p_full_name: input.full_name,
      p_birth_date: input.birth_date,
      p_death_date: input.death_date,
      p_epitaph: input.epitaph,
      p_cemetery_name: input.cemetery_name,
      p_grave_lat: input.grave_lat,
      p_grave_lng: input.grave_lng,
      p_grave_sector_notes: input.grave_sector_notes
    });
    if (createError || typeof memorialId !== "string") {
      const message = createError?.message ?? "";
      if (message.includes("duplicate key") || message.includes("memorials_slug_key")) {
        return NextResponse.json({ error: "Ese enlace ya está ocupado. Elegí otro." }, { status: 409 });
      }
      if (message.includes("ORDER_PAYMENT_NOT_VERIFIED")) return NextResponse.json({ error: "El pago todavía no está verificado." }, { status: 403 });
      if (message.includes("ORDER_NOT_OWNED")) return NextResponse.json({ error: "La orden no pertenece a tu cuenta." }, { status: 404 });
      if (message.includes("INVALID_MEMORIAL_WIZARD_INPUT")) return NextResponse.json({ error: "Los datos del homenaje no son válidos." }, { status: 400 });
      return NextResponse.json({ error: "No se pudo reservar el homenaje para esta orden." }, { status: 503 });
    }

    // The RPC is idempotent and may return a memorial created by an earlier request
    // whose HTTP response was lost. Persist the latest submitted wizard fields before
    // acknowledging success, instead of silently discarding edits from a retry.
    const { data: savedMemorial, error: saveError } = await admin.from("memorials")
      .update({
        slug: input.slug,
        category: input.category,
        story_purpose: input.story_purpose ?? "memorial",
        life_status: input.life_status ?? "not_specified",
        full_name: input.full_name,
        birth_date: input.birth_date,
        death_date: input.death_date,
        epitaph: input.epitaph,
        cemetery_name: input.cemetery_name,
        grave_lat: input.grave_lat,
        grave_lng: input.grave_lng,
        grave_sector_notes: input.grave_sector_notes
      })
      .eq("id", memorialId)
      .eq("order_id", orderId)
      .eq("user_id", user.id)
      .eq("is_preview_draft", true)
      .eq("is_public", false)
      .select("id")
      .maybeSingle();

    if (saveError?.code === "23505") {
      return NextResponse.json({ error: "Ese enlace ya está ocupado. Elegí otro." }, { status: 409 });
    }
    if (saveError) return NextResponse.json({ error: "No se pudieron guardar los datos del homenaje." }, { status: 503 });
    if (!savedMemorial) return NextResponse.json({ error: "El borrador dejó de estar disponible para esta orden." }, { status: 409 });

    return NextResponse.json({ memorialId: savedMemorial.id }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "El servicio de creación de homenajes no está disponible." }, { status: 503 });
  }
}
