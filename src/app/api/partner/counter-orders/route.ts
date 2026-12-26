import { requestBodyErrorResponse, readJsonBodyLimited } from "@/lib/security/request-body-limit";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCommercialPlan } from "@/lib/commercial";
import { partnerCounterIntakeSchema } from "@/lib/partners";

export async function POST(request: Request) {
  try {
    const userClient = await createClient();
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Autenticación requerida." }, { status: 401 });
    const { data: partnerAccount, error: partnerError } = await userClient.from("partner_accounts")
      .select("user_id,commission_rate").eq("user_id", user.id).eq("active", true).maybeSingle();
    if (partnerError) return NextResponse.json({ error: "No se pudo validar la relación comercial." }, { status: 503 });
    if (!partnerAccount) return NextResponse.json({ error: "Solo los aliados habilitados pueden cargar pedidos de mostrador." }, { status: 403 });
    const commissionRate = Number(partnerAccount.commission_rate);
    if (!Number.isFinite(commissionRate) || commissionRate < 0 || commissionRate > 1) {
      return NextResponse.json({ error: "La tasa de comisión del aliado no es válida." }, { status: 409 });
    }

    let body: unknown;
    try { body = await readJsonBodyLimited(request, 32768); } catch (error) { return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "Solicitud inválida." }, { status: 400, headers: { "Cache-Control": "no-store" } }); }
    const parsed = partnerCounterIntakeSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Datos del pedido inválidos o falta consentimiento de contacto." }, { status: 400 });
    const plan = getCommercialPlan(parsed.data.plan);
    if (!plan) return NextResponse.json({ error: "Plan no disponible." }, { status: 400 });

    const admin = createAdminClient();
    const { data: dbPlan, error: planError } = await admin.from("plans")
      .select("id,price_ars").eq("slug", plan.slug).maybeSingle();
    if (planError || !dbPlan) return NextResponse.json({ error: "No se pudo validar el catálogo." }, { status: 503 });
    const catalogPrice = Number(dbPlan.price_ars);
    if (!Number.isSafeInteger(catalogPrice) || catalogPrice < 1 || catalogPrice > 100000000) {
      return NextResponse.json({ error: "El precio del plan no está disponible." }, { status: 503 });
    }

    if (catalogPrice !== parsed.data.expectedPriceArs) {
      return NextResponse.json({ error: "El precio cambió desde que abriste el formulario. Actualizamos el catálogo; revisá el nuevo importe antes de registrar el pedido." }, { status: 409 });
    }

    const payload = {
      partner_id: user.id, plan_id: dbPlan.id, amount_ars: catalogPrice, commission_rate_snapshot: commissionRate,
      customer_name: parsed.data.customerName?.trim() || null,
      customer_contact: parsed.data.customerContact?.trim() || null,
      contact_consent: parsed.data.contactConsent,
      customer_note: parsed.data.customerNote?.trim() || null,
      idempotency_key: parsed.data.idempotencyKey
    };
    const { data: inserted, error: insertError } = await admin.from("partner_counter_intakes")
      .insert(payload).select("id,status,amount_ars,created_at").single();
    if (insertError) {
      const { data: existing } = await admin.from("partner_counter_intakes")
        .select("id,status,amount_ars,plan_id,customer_name,customer_contact,contact_consent,customer_note,created_at")
        .eq("partner_id", user.id).eq("idempotency_key", parsed.data.idempotencyKey).maybeSingle();
      if (!existing) return NextResponse.json({ error: "No se pudo guardar el pedido de mostrador." }, { status: 503 });
      if (existing.plan_id !== dbPlan.id || Number(existing.amount_ars) !== catalogPrice ||
          existing.customer_name !== payload.customer_name ||
          existing.customer_contact !== payload.customer_contact ||
          existing.contact_consent !== payload.contact_consent ||
          existing.customer_note !== payload.customer_note) {
        return NextResponse.json({ error: "La clave de idempotencia ya fue utilizada para otro contenido." }, { status: 409 });
      }
      return NextResponse.json({ intake: existing, reused: true });
    }
    return NextResponse.json({ intake: inserted, reused: false }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "No se pudo registrar el pedido de mostrador." }, { status: 503 });
  }
}
