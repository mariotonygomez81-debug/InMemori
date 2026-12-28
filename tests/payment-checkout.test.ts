import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { createReferralCookieValue, readReferralCookieValue, REFERRAL_TTL_SECONDS } from "../src/lib/referrals";
import { checkoutRequestSchema, getCheckoutPricing } from "../src/lib/payments/checkout";
import { clearCheckoutIdempotencyKey, getCheckoutIdempotencyKey } from "../src/lib/payments/checkout-session";
import { readFileSync } from "node:fs";
import {
  paymentPayloadDigest, validateMercadoPagoPayment, verifyMercadoPagoWebhookSignature,
  type MercadoPagoPayment
} from "../src/lib/payments/mercadopago";

const secret = "mercadopago-test-secret";
const now = 1_800_000_000;
const payment = {
  id: "123456789", status: "approved", transaction_amount: 50000,
  currency_id: "ARS", external_reference: "4c46f3b9-1d80-4d34-9f2a-4e9f5b2e0f88"
} satisfies MercadoPagoPayment;
const order = {
  id: payment.external_reference!, amount_ars: 50000,
  status: "pending_payment", mp_payment_id: null
};

function signedHeader(paymentId = payment.id, requestId = "request-abc", timestamp = String(now)) {
  const manifest = `id:${paymentId.toLowerCase()};request-id:${requestId};ts:${timestamp};`;
  const signature = createHmac("sha256", secret).update(manifest).digest("hex");
  return `ts=${timestamp},v1=${signature}`;
}

test("checkout accepts only a plan and idempotency key; client amounts are rejected", () => {
  const valid = { plan: "homenaje", idempotencyKey: "4c46f3b9-1d80-4d34-9f2a-4e9f5b2e0f88", expectedPriceArs: 62000 };
  assert.equal(checkoutRequestSchema.safeParse(valid).success, true);
  assert.equal(checkoutRequestSchema.safeParse({ ...valid, amountArs: 1 }).success, false);
  assert.equal(checkoutRequestSchema.safeParse(({ plan: valid.plan, idempotencyKey: valid.idempotencyKey }) as unknown).success, false);
  assert.equal(checkoutRequestSchema.safeParse({ ...valid, plan: "homenaje;amount=1" }).success, false);
  assert.equal(getCheckoutPricing("homenaje", 62000)?.amountArs, 62000);
  assert.equal(getCheckoutPricing("homenaje", 0), null);
  assert.equal(getCheckoutPricing("unknown", 62000), null);
});

test("invalid or expired referral signatures are never accepted for checkout attribution", () => {
  const referralSecret = "server-side-referral-test-secret";
  const capturedAt = now - 20;
  const referral = createReferralCookieValue({
    code: "PARTNER_01", partnerId: "4c46f3b9-1d80-4d34-9f2a-4e9f5b2e0f88", capturedAt
  }, referralSecret);
  assert.notEqual(readReferralCookieValue(referral, referralSecret, now), null);
  assert.equal(readReferralCookieValue(referral, "wrong-secret", now), null);
  assert.equal(readReferralCookieValue(referral, referralSecret, now + REFERRAL_TTL_SECONDS + 1), null);
  assert.equal(readReferralCookieValue(referral + "tampered", referralSecret, now), null);
});

test("webhook signature accepts exact Mercado Pago manifest", () => {
  assert.equal(verifyMercadoPagoWebhookSignature({
    signatureHeader: signedHeader(), requestId: "request-abc",
    paymentId: payment.id, secret, nowSeconds: now
  }), true);
});

test("webhook signature rejects missing, modified, wrong-secret and stale signatures", () => {
  const valid = signedHeader();
  assert.equal(verifyMercadoPagoWebhookSignature({
    signatureHeader: valid, requestId: "request-abc", paymentId: payment.id,
    secret: "wrong", nowSeconds: now
  }), false);
  assert.equal(verifyMercadoPagoWebhookSignature({
    signatureHeader: valid, requestId: "modified", paymentId: payment.id,
    secret, nowSeconds: now
  }), false);
  assert.equal(verifyMercadoPagoWebhookSignature({
    signatureHeader: valid, requestId: "request-abc", paymentId: "999",
    secret, nowSeconds: now
  }), false);
  assert.equal(verifyMercadoPagoWebhookSignature({
    signatureHeader: valid, requestId: "request-abc", paymentId: payment.id,
    secret, nowSeconds: now + 301
  }), false);
  assert.equal(verifyMercadoPagoWebhookSignature({
    signatureHeader: null, requestId: "request-abc", paymentId: payment.id,
    secret, nowSeconds: now
  }), false);
});

test("provider payment must match exact order reference, ARS currency and server amount", () => {
  assert.deepEqual(validateMercadoPagoPayment(payment, order), {
    ok: true, orderId: order.id, paymentId: "123456789",
    status: "approved", amountArs: 50000, currency: "ARS"
  });
  assert.deepEqual(validateMercadoPagoPayment(
    { ...payment, transaction_amount: 1 }, order
  ), { ok: false, reason: "AMOUNT_MISMATCH" });
  assert.deepEqual(validateMercadoPagoPayment(
    { ...payment, currency_id: "USD" }, order
  ), { ok: false, reason: "CURRENCY_MISMATCH" });
  assert.deepEqual(validateMercadoPagoPayment(
    { ...payment, external_reference: "other-order" }, order
  ), { ok: false, reason: "EXTERNAL_REFERENCE_MISMATCH" });
});

test("non-approved provider states are validated but never treated as paid", () => {
  const result = validateMercadoPagoPayment({ ...payment, status: "pending" }, order);
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.status, "pending");
  assert.deepEqual(validateMercadoPagoPayment(
    { ...payment, status: "unknown" }, order
  ), { ok: false, reason: "UNSUPPORTED_PROVIDER_STATUS" });
});

test("post-payment statuses remain verifiable for the same payment ID across fulfillment states", () => {
  for (const status of ["paid", "queued_render", "ready_to_print", "printed", "shipped"]) {
    const result = validateMercadoPagoPayment(payment, { ...order, status, mp_payment_id: "123456789" });
    assert.equal(result.ok, true);
  }
  assert.deepEqual(validateMercadoPagoPayment(payment, { ...order, status: "shipped", mp_payment_id: "other-payment" }), {
    ok: false, reason: "ORDER_ALREADY_PAID"
  });
});

test("paid orders accept only the same payment id for idempotent delivery", () => {
  const paidOrder = { ...order, status: "paid", mp_payment_id: "123456789" };
  assert.equal(validateMercadoPagoPayment(payment, paidOrder).ok, true);
  assert.deepEqual(validateMercadoPagoPayment(
    { ...payment, id: "different-payment" }, paidOrder
  ), { ok: false, reason: "ORDER_ALREADY_PAID" });
  assert.deepEqual(validateMercadoPagoPayment(payment, { ...order, status: "draft" }), {
    ok: false, reason: "ORDER_NOT_PAYABLE"
  });
});

test("provider payload digest is stable and changes when verified fields change", () => {
  assert.equal(paymentPayloadDigest(payment), paymentPayloadDigest({ ...payment }));
  assert.notEqual(paymentPayloadDigest(payment), paymentPayloadDigest({ ...payment, status: "pending" }));
});


test("checkout reuses a persisted idempotency key after the page is recreated", () => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); }
  };
  const first = getCheckoutIdempotencyKey("homenaje", storage, () => "4c46f3b9-1d80-4d34-9f2a-4e9f5b2e0f88");
  const afterReload = getCheckoutIdempotencyKey("homenaje", storage, () => {
    throw new Error("must reuse the saved key");
  });
  assert.equal(first, afterReload);
  assert.equal(values.size, 1);
});

test("checkout replaces malformed saved keys and scopes keys by plan", () => {
  const values = new Map<string, string>([["inmemori:checkout:idempotency:homenaje", "invalid"]]);
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); }
  };
  const key = getCheckoutIdempotencyKey("homenaje", storage, () => "4c46f3b9-1d80-4d34-9f2a-4e9f5b2e0f88");
  const otherPlan = getCheckoutIdempotencyKey("legado", storage, () => "5c46f3b9-1d80-4d34-9f2a-4e9f5b2e0f88");
  assert.equal(key, "4c46f3b9-1d80-4d34-9f2a-4e9f5b2e0f88");
  assert.notEqual(key, otherPlan);
});

test("checkout retains the key after preference creation and clears it only for an already-paid order", () => {
  const component = readFileSync("src/components/checkout/CheckoutStart.tsx", "utf8");
  assert.match(component, /getCheckoutIdempotencyKey\(plan, window\.sessionStorage/);
  assert.match(component, /response\.status === 409[\s\S]*ya fue pagada[\s\S]*clearCheckoutIdempotencyKey/);
  assert.equal(component.match(/clearCheckoutIdempotencyKey\(plan, window\.sessionStorage, memorialId\)/g)?.length, 1);
  const paidOrderCleanup = component.indexOf("clearCheckoutIdempotencyKey(plan, window.sessionStorage, memorialId)");
  assert.ok(component.indexOf("response.status === 409") < paidOrderCleanup);
  assert.ok(paidOrderCleanup < component.indexOf("window.location.assign(result.checkout_url)"));
  assert.match(component, /window\.location\.assign\(result\.checkout_url\)/);
  assert.doesNotMatch(component, /setIdempotencyKey\(null\);\s*window\.location\.assign/);
});

test("Mercado Pago webhook distinguishes a transient order lookup failure from a missing order", () => {
  const webhook = readFileSync("src/app/api/webhooks/mercadopago/route.ts", "utf8");
  assert.match(webhook, /const payloadDigest = paymentPayloadDigest\(payment\)/);
  assert.match(webhook, /payment:\$\{paymentId\}:status:\$\{payment\.status\}:\$\{payloadDigest\}/);
  const lookup = webhook.indexOf('.select("id,amount_ars,status,mp_payment_id,memorial_id")');
  const transientFailure = webhook.indexOf("if (orderError)", lookup);
  const missingOrder = webhook.indexOf("if (!order)", transientFailure);
  assert.ok(lookup >= 0);
  assert.ok(transientFailure > lookup);
  assert.ok(missingOrder > transientFailure);
  assert.match(webhook.slice(transientFailure, missingOrder), /status:\s*503/);
  assert.match(webhook.slice(missingOrder, webhook.indexOf("const validation", missingOrder)), /status:\s*404/);
});

test("checkout does not treat transient order or partner lookup errors as missing data", () => {
  const checkout = readFileSync("src/app/api/checkout/route.ts", "utf8");
  const existingLookup = checkout.indexOf('.eq("user_id", user.id).eq("checkout_idempotency_key", parsed.data.idempotencyKey).maybeSingle()');
  const existingError = checkout.indexOf("if (existingError)", existingLookup);
  const orderInsert = checkout.indexOf('.from("orders").insert', existingLookup);
  assert.ok(existingLookup >= 0);
  assert.ok(existingError > existingLookup && existingError < orderInsert);
  assert.match(checkout.slice(existingError, orderInsert), /status:\s*503/);
  const partnerLookup = checkout.indexOf('.eq("user_id", referral.partnerId).eq("active", true).maybeSingle()');
  const partnerError = checkout.indexOf("if (partnerError)", partnerLookup);
  const partnerAttribution = checkout.indexOf("partnerId = partner.user_id", partnerLookup);
  assert.ok(partnerLookup >= 0);
  assert.ok(partnerError > partnerLookup && partnerError < partnerAttribution);
  assert.match(checkout.slice(partnerError, partnerAttribution), /status:\s*503/);
  assert.match(checkout, /from\("plans"\)[\s\S]*select\("id,slug,price_ars"\)/);
  assert.match(checkout, /El precio cambió desde que se creó esta orden/);
  assert.match(checkout, /catalogPrice !== parsed.data.expectedPriceArs/);
  assert.match(readFileSync("src/components/checkout/CheckoutStart.tsx", "utf8"), /expectedPriceArs: priceArs/);
  assert.match(readFileSync("src/components/checkout/CheckoutStart.tsx", "utf8"), /includes\("precio cambió"\)/);
});
