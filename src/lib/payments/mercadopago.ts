import { createHmac, createHash, timingSafeEqual } from "node:crypto";

export type MercadoPagoPayment = {
  id: number | string;
  status: string;
  transaction_amount: number;
  currency_id: string;
  external_reference: string | null;
  date_approved?: string | null;
};

export type ExpectedOrder = { id: string; amount_ars: number; status: string; mp_payment_id?: string | null };

export function verifyMercadoPagoWebhookSignature(input: {
  signatureHeader: string | null;
  requestId: string | null;
  paymentId: string | null;
  secret: string;
  nowSeconds?: number;
  maxAgeSeconds?: number;
}): boolean {
  const { signatureHeader, requestId, paymentId, secret } = input;
  if (!signatureHeader || !requestId || !paymentId || !secret) return false;
  const fields = Object.fromEntries(signatureHeader.split(",").map(part => {
    const separator = part.trim().indexOf("=");
    return separator < 1 ? ["", ""] : [part.trim().slice(0, separator), part.trim().slice(separator + 1)];
  }));
  const timestamp = fields.ts;
  const supplied = fields.v1;
  if (!timestamp || !/^\d+$/.test(timestamp) || !supplied || !/^[a-f0-9]{64}$/i.test(supplied)) return false;
  const timestampSeconds = Number(timestamp);
  const nowSeconds = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  const maxAge = input.maxAgeSeconds ?? 300;
  if (!Number.isSafeInteger(timestampSeconds) || timestampSeconds > nowSeconds + 60 || nowSeconds - timestampSeconds > maxAge) return false;
  const manifest = `id:${paymentId.toLowerCase()};request-id:${requestId};ts:${timestamp};`;
  const expected = createHmac("sha256", secret).update(manifest).digest();
  const actual = Buffer.from(supplied, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function validateMercadoPagoPayment(payment: MercadoPagoPayment, order: ExpectedOrder): {
  ok: true; orderId: string; paymentId: string; status: string; amountArs: number; currency: "ARS";
} | { ok: false; reason: string } {
  if (String(payment.external_reference ?? "") !== order.id) return { ok: false, reason: "EXTERNAL_REFERENCE_MISMATCH" };
  if (payment.currency_id !== "ARS") return { ok: false, reason: "CURRENCY_MISMATCH" };
  if (!Number.isSafeInteger(order.amount_ars) || Number(payment.transaction_amount) !== order.amount_ars) {
    return { ok: false, reason: "AMOUNT_MISMATCH" };
  }
  if (!["approved","pending","in_process","authorized","rejected","cancelled","in_mediation","refunded","partially_refunded","charged_back"].includes(payment.status)) {
    return { ok: false, reason: "UNSUPPORTED_PROVIDER_STATUS" };
  }
  const paidOrderStatuses = new Set(["paid", "queued_render", "ready_to_print", "printed", "shipped"]);
  if (paidOrderStatuses.has(order.status)) {
    if (order.mp_payment_id && String(payment.id) === order.mp_payment_id) {
      return { ok: true, orderId: order.id, paymentId: String(payment.id), status: payment.status, amountArs: order.amount_ars, currency: "ARS" };
    }
    return { ok: false, reason: "ORDER_ALREADY_PAID" };
  }
  if (order.status !== "pending_payment") return { ok: false, reason: "ORDER_NOT_PAYABLE" };
  return {
    ok: true, orderId: order.id, paymentId: String(payment.id),
    status: payment.status, amountArs: order.amount_ars, currency: "ARS"
  };
}

export function paymentPayloadDigest(payment: MercadoPagoPayment): string {
  return createHash("sha256").update(JSON.stringify({
    id: String(payment.id), status: payment.status,
    transaction_amount: payment.transaction_amount, currency_id: payment.currency_id,
    external_reference: payment.external_reference,
    transaction_amount_refunded: (payment as MercadoPagoPayment & { transaction_amount_refunded?: number }).transaction_amount_refunded ?? null
  })).digest("hex");
}

export async function createMercadoPagoPreference(input: {
  orderId: string; planName: string; amountArs: number; userEmail: string | undefined; appUrl: string;
  accessToken: string; idempotencyKey: string;
}): Promise<{ id: string; initPoint: string }> {
  const appUrl = new URL(input.appUrl);
  if (appUrl.protocol !== "https:" && appUrl.hostname !== "localhost") throw new Error("APP_URL_MUST_USE_HTTPS");
  const response = await fetch("https://api.mercadopago.com/checkout/preferences", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${input.accessToken}`,
      "Content-Type": "application/json",
      "X-Idempotency-Key": input.idempotencyKey
    },
    body: JSON.stringify({
      items: [{
        id: input.orderId, title: `InMemori · Plan ${input.planName}`,
        quantity: 1, currency_id: "ARS", unit_price: input.amountArs
      }],
      external_reference: input.orderId,
      notification_url: new URL("/api/webhooks/mercadopago", appUrl).toString(),
      back_urls: {
        success: new URL(`/checkout/return?order=${input.orderId}&result=success`, appUrl).toString(),
        pending: new URL(`/checkout/return?order=${input.orderId}&result=pending`, appUrl).toString(),
        failure: new URL(`/checkout/return?order=${input.orderId}&result=failure`, appUrl).toString()
      },
      auto_return: "approved",
      statement_descriptor: "INMEMORI",
      payer: input.userEmail ? { email: input.userEmail } : undefined,
      metadata: { order_id: input.orderId }
    })
  });
  const result = await response.json().catch(() => null) as { id?: string | number; init_point?: string } | null;
  if (!response.ok || !result?.id || !result.init_point) throw new Error("MERCADOPAGO_PREFERENCE_FAILED");
  const initPoint = new URL(result.init_point);
  const trustedHost = initPoint.protocol === "https:" && (
    initPoint.hostname === "mercadopago.com.ar" || initPoint.hostname.endsWith(".mercadopago.com.ar") ||
    initPoint.hostname === "mercadopago.com" || initPoint.hostname.endsWith(".mercadopago.com")
  );
  if (!trustedHost) throw new Error("MERCADOPAGO_REDIRECT_HOST_INVALID");
  return { id: String(result.id), initPoint: initPoint.toString() };
}

export async function getMercadoPagoPayment(paymentId: string, accessToken: string): Promise<MercadoPagoPayment> {
  const response = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}`, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" }
  });
  const result = await response.json().catch(() => null) as MercadoPagoPayment | null;
  if (!response.ok || !result || String(result.id) !== paymentId) throw new Error("MERCADOPAGO_PAYMENT_LOOKUP_FAILED");
  return result;
}


export async function createMercadoPagoTimeCapsulePreference(input: {
  purchaseId: string; amountArs: number; userEmail: string | undefined; appUrl: string;
  accessToken: string; idempotencyKey: string;
}): Promise<{ id: string; initPoint: string }> {
  const appUrl = new URL(input.appUrl);
  if (appUrl.protocol !== "https:" && appUrl.hostname !== "localhost") throw new Error("APP_URL_MUST_USE_HTTPS");
  const response = await fetch("https://api.mercadopago.com/checkout/preferences", {
    method: "POST",
    headers: { Authorization: `Bearer ${input.accessToken}`, "Content-Type": "application/json", "X-Idempotency-Key": input.idempotencyKey },
    body: JSON.stringify({
      items: [{ id: input.purchaseId, title: "InMemori · Cápsula de tiempo privada", quantity: 1, currency_id: "ARS", unit_price: input.amountArs }],
      external_reference: input.purchaseId,
      notification_url: new URL("/api/webhooks/mercadopago", appUrl).toString(),
      statement_descriptor: "INMEMORI",
      payer: input.userEmail ? { email: input.userEmail } : undefined,
      metadata: { time_capsule_purchase_id: input.purchaseId }
    })
  });
  const result = await response.json().catch(() => null) as { id?: string | number; init_point?: string } | null;
  if (!response.ok || !result?.id || !result.init_point) throw new Error("MERCADOPAGO_PREFERENCE_FAILED");
  const initPoint = new URL(result.init_point);
  const trustedHost = initPoint.protocol === "https:" && (
    initPoint.hostname === "mercadopago.com.ar" || initPoint.hostname.endsWith(".mercadopago.com.ar") ||
    initPoint.hostname === "mercadopago.com" || initPoint.hostname.endsWith(".mercadopago.com")
  );
  if (!trustedHost) throw new Error("MERCADOPAGO_REDIRECT_HOST_INVALID");
  return { id: String(result.id), initPoint: initPoint.toString() };
}
