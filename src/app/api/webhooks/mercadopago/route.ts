import { requestBodyErrorResponse, readJsonBodyLimited } from "@/lib/security/request-body-limit";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  getMercadoPagoPayment, paymentPayloadDigest, validateMercadoPagoPayment,
  verifyMercadoPagoWebhookSignature
} from "@/lib/payments/mercadopago";

const notificationSchema = z.object({
  type: z.string().optional(),
  action: z.string().optional(),
  data: z.object({ id: z.union([z.string(), z.number()]) })
}).passthrough();

const uuidSchema = z.string().uuid();

export async function POST(request: Request) {
  const url = new URL(request.url);
  const paymentId = url.searchParams.get("data.id");
  const signature = request.headers.get("x-signature");
  const requestId = request.headers.get("x-request-id");
  const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET;
  const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN;
  if (!secret || !accessToken) return NextResponse.json({ error: "Webhook no configurado." }, { status: 503 });
  if (!paymentId || !/^\d+$/.test(paymentId) || !verifyMercadoPagoWebhookSignature({
    signatureHeader: signature, requestId, paymentId, secret
  })) {
    return NextResponse.json({ error: "Firma o identificador de notificación inválido." }, { status: 401 });
  }

  let body: unknown;
  try { body = await readJsonBodyLimited(request, 65536); } catch (error) { return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "Notificación JSON inválida." }, { status: 400, headers: { "Cache-Control": "no-store" } }); }
  const parsed = notificationSchema.safeParse(body);
  if (!parsed.success || String(parsed.data.data.id) !== paymentId ||
      (parsed.data.type && parsed.data.type !== "payment")) {
    return NextResponse.json({ error: "Notificación no reconocida." }, { status: 400 });
  }

  try {
    // Never trust the webhook body for payment status, amount or order identity.
    const payment = await getMercadoPagoPayment(paymentId, accessToken);
    if (!uuidSchema.safeParse(payment.external_reference).success) {
      return NextResponse.json({ error: "Referencia externa de pago inválida." }, { status: 422 });
    }
    const admin = createAdminClient();
    const { data: order, error: orderError } = await admin.from("orders")
      .select("id,amount_ars,status,mp_payment_id,memorial_id").eq("id", payment.external_reference).maybeSingle();
    if (orderError) {
      return NextResponse.json({ error: "No se pudo consultar la orden; Mercado Pago puede reintentar." }, { status: 503 });
    }
    if (!order) {
      const { data: purchase, error: purchaseError } = await admin.from("time_capsule_delivery_purchases")
        .select("id,amount_ars,status,mp_payment_id,owner_id,capsule_id,memorial_id,mp_preference_id")
        .eq("id", payment.external_reference).maybeSingle();
      if (purchaseError) return NextResponse.json({ error: "No se pudo consultar la compra de cápsula; Mercado Pago puede reintentar." }, { status: 503 });
      if (!purchase) return NextResponse.json({ error: "Compra no encontrada." }, { status: 404 });
      const validation = validateMercadoPagoPayment(payment, {
        id: purchase.id, amount_ars: Number(purchase.amount_ars), status: purchase.status,
        mp_payment_id: purchase.mp_payment_id
      });
      if (!validation.ok) return NextResponse.json({ error: validation.reason }, { status: 409 });
      const payloadDigest = paymentPayloadDigest(payment);
      const { data: applied, error: applyError } = await admin.rpc("apply_verified_time_capsule_delivery_payment", {
        p_purchase_id: purchase.id,
        p_provider_payment_id: paymentId,
        p_provider_status: payment.status,
        p_amount_ars: validation.amountArs,
        p_currency: validation.currency,
        p_payload_sha256: payloadDigest
      });
      if (applyError || !applied) return NextResponse.json({ error: "No se pudo aplicar el pago verificado de la cápsula; Mercado Pago puede reintentar." }, { status: 503 });
      return NextResponse.json({ received: true, purchase_status: applied.status, purchase_id: purchase.id });
    }

    const validation = validateMercadoPagoPayment(payment, order);
    if (!validation.ok) return NextResponse.json({ error: validation.reason }, { status: 409 });

    const payloadDigest = paymentPayloadDigest(payment);
    const providerEventId = `payment:${paymentId}:status:${payment.status}:${payloadDigest}`;
    const { data: result, error: rpcError } = await admin.rpc("apply_verified_mercadopago_payment", {
      p_provider_event_id: providerEventId,
      p_provider_payment_id: paymentId,
      p_order_id: order.id,
      p_provider_status: payment.status,
      p_amount_ars: validation.amountArs,
      p_currency: validation.currency,
      p_payload_sha256: payloadDigest
    });
    if (rpcError || !result) return NextResponse.json({ error: "No se pudo aplicar el evento verificado; Mercado Pago puede reintentarlo." }, { status: 503 });
    if (payment.status === "approved" && order.memorial_id) {
      const { data: linked, error: memorialLinkError } = await admin.rpc("link_paid_order_memorial", {
        p_order_id: order.id
      });
      if (memorialLinkError || linked !== true) {
        return NextResponse.json({ error: "El pago fue verificado, pero no se pudo vincular el borrador. Mercado Pago puede reintentar la notificación." }, { status: 503 });
      }
    }
    return NextResponse.json({ received: true, result });
  } catch {
    return NextResponse.json({ error: "No se pudo consultar o procesar el pago; se espera reintento del proveedor." }, { status: 503 });
  }
}
