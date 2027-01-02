import { isCrossSiteMutation } from "@/lib/security/csrf";
import { requestBodyErrorResponse, readJsonBodyLimited } from "@/lib/security/request-body-limit";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getRuntimeEnv } from "@/lib/runtime-env";
import { createMercadoPagoPreference } from "@/lib/payments/mercadopago";

const bodySchema = z.object({ orderId: z.string().uuid() }).strict();

export async function POST(request: Request) {
  if (isCrossSiteMutation(request)) return NextResponse.json({ error: "Solicitud no autorizada." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  try {
    let body: unknown;
    try {
      body = await readJsonBodyLimited(request, 4096);
    } catch (error) {
      return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
    }
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Orden inválida." }, { status: 400 });

    const userClient = await createClient();
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Iniciá sesión para recuperar el pago." }, { status: 401 });

    const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN;
    const appUrl = getRuntimeEnv("NEXT_PUBLIC_APP_URL");
    if (!accessToken || !appUrl) return NextResponse.json({ error: "Checkout no configurado en este entorno." }, { status: 503 });

    const admin = createAdminClient();
    const { data: order, error } = await admin.from("orders")
      .select("id,user_id,status,amount_ars,mp_provider_status,mp_preference_id,mp_payment_id,memorial_id,plans(name,slug)")
      .eq("id", parsed.data.orderId).eq("user_id", user.id).maybeSingle();
    if (error) return NextResponse.json({ error: "No se pudo consultar tu orden." }, { status: 503 });
    if (!order) return NextResponse.json({ error: "No encontramos una orden de tu cuenta." }, { status: 404 });
    if (order.status !== "pending_payment" || !["rejected", "cancelled"].includes(order.mp_provider_status ?? "") ||
        order.mp_payment_id || !order.mp_preference_id) {
      return NextResponse.json({ error: "Esta orden todavía no admite un nuevo intento de pago. Actualizá su estado antes de continuar." }, { status: 409 });
    }

    const plan = Array.isArray(order.plans) ? order.plans[0] : order.plans;
    if (!plan?.name || !plan.slug || !Number.isSafeInteger(Number(order.amount_ars)) || Number(order.amount_ars) <= 0) {
      return NextResponse.json({ error: "No se pudo reconciliar el plan y el importe de esta orden." }, { status: 409 });
    }

    // The previous preference ID makes concurrent retries converge on one provider idempotency key.
    const previousPreferenceId = order.mp_preference_id;
    const preference = await createMercadoPagoPreference({
      orderId: order.id,
      planName: plan.name,
      amountArs: Number(order.amount_ars),
      userEmail: user.email,
      appUrl,
      accessToken,
      idempotencyKey: createHash("sha256").update(`inmemori-order-${order.id}-retry-${previousPreferenceId}`).digest("hex")
    });

    const { data: updated, error: updateError } = await admin.from("orders")
      .update({
        mp_preference_id: preference.id,
        mp_init_point: preference.initPoint,
        mp_provider_status: null
      })
      .eq("id", order.id)
      .eq("user_id", user.id)
      .eq("mp_preference_id", previousPreferenceId)
      .is("mp_payment_id", null)
      .select("id")
      .maybeSingle();

    if (updateError || !updated) {
      const { data: current, error: currentError } = await admin.from("orders")
        .select("mp_preference_id,mp_init_point,mp_provider_status,mp_payment_id")
        .eq("id", order.id).eq("user_id", user.id).maybeSingle();
      if (currentError) {
        return NextResponse.json({ error: "No se pudo confirmar el nuevo intento. Podés reintentar sin duplicar el cobro." }, { status: 503 });
      }
      if (current?.mp_preference_id !== preference.id ||
          current?.mp_init_point !== preference.initPoint || current?.mp_payment_id) {
        return NextResponse.json({
          error: updateError
            ? "No se pudo guardar el nuevo intento. Podés volver a intentarlo."
            : "La orden cambió durante la recuperación. Actualizá el estado antes de volver a intentar."
        }, { status: updateError ? 503 : 409 });
      }
    }

    return NextResponse.json({ order_id: order.id, checkout_url: preference.initPoint, recovered: true }, {
      status: 200, headers: { "Cache-Control": "private, no-store", Vary: "Cookie" }
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return NextResponse.json({
      error: message === "MERCADOPAGO_PREFERENCE_FAILED"
        ? "Mercado Pago no pudo preparar el nuevo intento. Podés volver a intentarlo."
        : "No se pudo recuperar el pago en este momento."
    }, { status: 503, headers: { "Cache-Control": "private, no-store", Vary: "Cookie" } });
  }
}
