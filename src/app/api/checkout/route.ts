import { isCrossSiteMutation } from "@/lib/security/csrf";
import { requestBodyErrorResponse, readJsonBodyLimited } from "@/lib/security/request-body-limit";
import { NextResponse } from "next/server";
import { getRuntimeEnv } from "@/lib/runtime-env";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCheckoutPricing, checkoutRequestSchema } from "@/lib/payments/checkout";
import { readReferralCookieValue, REFERRAL_COOKIE_NAME } from "@/lib/referrals";
import { createMercadoPagoPreference } from "@/lib/payments/mercadopago";

export async function POST(request: Request) {
  if (isCrossSiteMutation(request)) return NextResponse.json({ error: "Solicitud no autorizada." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  try {
    let body: unknown;
    try { body = await readJsonBodyLimited(request, 32768); } catch (error) { return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "Solicitud inválida." }, { status: 400, headers: { "Cache-Control": "no-store" } }); }
    const parsed = checkoutRequestSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Plan o clave de idempotencia inválidos." }, { status: 400 });

    const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN;
    const appUrl = getRuntimeEnv("NEXT_PUBLIC_APP_URL");
    if (!accessToken || !appUrl) return NextResponse.json({ error: "Checkout no configurado en este entorno." }, { status: 503 });

    const userClient = await createClient();
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Iniciá sesión para continuar con el pago." }, { status: 401 });

    const admin = createAdminClient();
    const { data: dbPlan, error: planError } = await admin.from("plans")
      .select("id,slug,price_ars").eq("slug", parsed.data.plan).maybeSingle();
    if (planError) return NextResponse.json({ error: "No se pudo consultar el catálogo de planes." }, { status: 503 });
    if (!dbPlan) return NextResponse.json({ error: "El plan seleccionado no existe." }, { status: 400 });
    const catalogPrice = Number(dbPlan.price_ars);
    if (catalogPrice !== parsed.data.expectedPriceArs) {
      return NextResponse.json({ error: "El precio cambió desde que abriste esta página. Actualizamos el catálogo; revisá el nuevo importe antes de continuar." }, { status: 409 });
    }
    const pricing = getCheckoutPricing(parsed.data.plan, catalogPrice);
    if (!pricing) return NextResponse.json({ error: "El precio del plan no está disponible para contratar." }, { status: 503 });
    const { plan } = pricing;
    let amountArs = pricing.amountArs;
    let selectedMemorial: { id: string; order_id: string | null } | null = null;
    if (parsed.data.memorialId) {
      const { data: draft, error: draftError } = await admin.from("memorials")
        .select("id,order_id,is_preview_draft,is_public,archived_at")
        .eq("id", parsed.data.memorialId).eq("user_id", user.id).maybeSingle();
      if (draftError) return NextResponse.json({ error: "No se pudo verificar el borrador que querés contratar." }, { status: 503 });
      if (!draft || !draft.is_preview_draft || draft.is_public || draft.archived_at) {
        return NextResponse.json({ error: "Solo podés contratar un borrador privado, activo y de tu titularidad." }, { status: 409 });
      }
      selectedMemorial = { id: draft.id, order_id: draft.order_id };
    }
    const { data: existing, error: existingError } = await admin.from("orders")
      .select("id,plan_id,status,mp_preference_id,mp_init_point,amount_ars,memorial_id")
      .eq("user_id", user.id).eq("checkout_idempotency_key", parsed.data.idempotencyKey).maybeSingle();
    if (existingError) {
      return NextResponse.json({ error: "No se pudo recuperar la orden existente. Reintentá con la misma clave de checkout." }, { status: 503 });
    }
    let order = existing;
    if (order && order.plan_id !== dbPlan.id) {
      return NextResponse.json({ error: "La clave de idempotencia ya fue utilizada para otro plan." }, { status: 409 });
    }
    if (order && Number(order.amount_ars) !== amountArs) {
      return NextResponse.json({ error: "El precio cambió desde que se creó esta orden. Iniciá nuevamente el checkout para confirmar el precio vigente." }, { status: 409 });
    }

    if (!order) {
      const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
      const referralCookie = (await cookies()).get(REFERRAL_COOKIE_NAME)?.value;
      const referral = secret && referralCookie ? readReferralCookieValue(referralCookie, secret) : null;
      let partnerId: string | null = null;
      let commissionRate: number | null = null;
      if (referral) {
        const { data: partner, error: partnerError } = await admin.from("partner_accounts")
          .select("user_id,partner_code,commission_rate")
          .eq("user_id", referral.partnerId).eq("active", true).maybeSingle();
        if (partnerError) {
          return NextResponse.json({ error: "No se pudo verificar la atribución del referido. Reintentá el checkout para conservarla." }, { status: 503 });
        }
        if (partner && String(partner.partner_code).toUpperCase() === referral.code) {
          partnerId = partner.user_id;
          commissionRate = Number(partner.commission_rate);
          if (!Number.isFinite(commissionRate) || commissionRate < 0 || commissionRate > 1) {
            partnerId = null; commissionRate = null;
          }
        }
      }
      const { data: inserted, error: insertError } = await admin.from("orders").insert({
        user_id: user.id, plan_id: dbPlan.id, partner_id: partnerId,
        commission_rate_snapshot: commissionRate,
        checkout_idempotency_key: parsed.data.idempotencyKey,
        status: "draft", amount_ars: amountArs, commission_ars: 0, memorial_id: selectedMemorial?.id ?? null
      }).select("id,plan_id,status,mp_preference_id,mp_init_point,amount_ars,memorial_id").single();
      if (insertError || !inserted) {
        const { data: raced } = await admin.from("orders")
          .select("id,plan_id,status,mp_preference_id,mp_init_point,amount_ars,memorial_id")
          .eq("user_id", user.id).eq("checkout_idempotency_key", parsed.data.idempotencyKey).maybeSingle();
        if (!raced) return NextResponse.json({ error: "No se pudo reservar la orden." }, { status: 503 });
        if (raced.plan_id !== dbPlan.id || Number(raced.amount_ars) !== amountArs) {
          return NextResponse.json({ error: "La clave de idempotencia ya fue utilizada para otro plan." }, { status: 409 });
        }
        order = raced;
      } else {
        order = inserted;
      }
    }

    if (selectedMemorial) {
      if (selectedMemorial.order_id && selectedMemorial.order_id !== order.id) {
        return NextResponse.json({ error: "Este borrador ya está asociado a otra orden." }, { status: 409 });
      }
      if (order.memorial_id && order.memorial_id !== selectedMemorial.id) {
        return NextResponse.json({ error: "Esta clave de checkout ya está asociada a otra historia." }, { status: 409 });
      }
      if (!order.memorial_id) {
        const { data: linked, error: linkError } = await admin.from("orders").update({ memorial_id: selectedMemorial.id })
          .eq("id", order.id).eq("user_id", user.id).is("memorial_id", null)
          .select("id").maybeSingle();
        if (linkError) return NextResponse.json({ error: "No se pudo asociar el borrador a la orden. Reintentá con la misma clave." }, { status: 503 });
        if (!linked) {
          const { data: refreshedOrder, error: refreshError } = await admin.from("orders").select("memorial_id").eq("id", order.id).eq("user_id", user.id).maybeSingle();
          if (refreshError || refreshedOrder?.memorial_id !== selectedMemorial.id) return NextResponse.json({ error: "La orden cambió mientras asociábamos el borrador. Reintentá." }, { status: 409 });
        }
      }
    }
    if (order.status === "paid" || order.status === "queued_render" || order.status === "ready_to_print" || order.status === "printed" || order.status === "shipped") {
      return NextResponse.json({ error: "Esta orden ya fue pagada y no admite otro checkout." }, { status: 409 });
    }
    if (order.mp_preference_id && order.mp_init_point) {
      return NextResponse.json({ order_id: order.id, checkout_url: order.mp_init_point, reused: true });
    }

    const preference = await createMercadoPagoPreference({
      orderId: order.id, planName: plan.name, amountArs,
      userEmail: user.email, appUrl, accessToken,
      idempotencyKey: `inmemori-order-${order.id}`
    });
    const { error: updateError } = await admin.from("orders").update({
      mp_preference_id: preference.id, mp_init_point: preference.initPoint,
      status: "pending_payment"
    }).eq("id", order.id);
    if (updateError) return NextResponse.json({ error: "La preferencia se creó, pero no se pudo guardar. Reintentá con la misma clave para reconciliarla." }, { status: 503 });
    return NextResponse.json({ order_id: order.id, checkout_url: preference.initPoint, reused: false }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "CHECKOUT_FAILED";
    return NextResponse.json({
      error: message === "MERCADOPAGO_PREFERENCE_FAILED" ? "Mercado Pago no pudo crear la preferencia. Podés reintentar sin duplicar la orden." : "No se pudo iniciar el checkout."
    }, { status: 503 });
  }
}
