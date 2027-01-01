import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";

const checkout = readFileSync("src/app/api/time-capsules/delivery-checkout/route.ts", "utf8");
const webhook = readFileSync("src/app/api/webhooks/mercadopago/route.ts", "utf8");
const migration = readFileSync("supabase/migrations/20270101040000_time_capsule_delivery_checkout.sql", "utf8");

test("paid delivery checkout is authenticated, owner-scoped, catalog-priced and idempotent", () => {
  assert.match(checkout, /auth\.getUser\(\)/);
  assert.match(checkout, /reserve_time_capsule_delivery_purchase/);
  assert.match(checkout, /idempotencyKey: z\.string\(\)\.uuid\(\)/);
  assert.match(checkout, /createMercadoPagoTimeCapsulePreference/);
  assert.match(migration, /where id=true and enabled=true for share/);
  assert.match(migration, /unique_violation/);
  assert.match(migration, /TIME_CAPSULE_IDEMPOTENCY_CONFLICT/);
});

test("verified Mercado Pago webhook applies the independent purchase without trusting webhook body", () => {
  assert.match(webhook, /verifyMercadoPagoWebhookSignature/);
  assert.match(webhook, /getMercadoPagoPayment\(paymentId, accessToken\)/);
  assert.match(webhook, /time_capsule_delivery_purchases/);
  assert.match(webhook, /apply_verified_time_capsule_delivery_payment/);
  assert.match(webhook, /paymentPayloadDigest\(payment\)/);
  assert.match(migration, /p_provider_status='approved' then 'paid'/);
  assert.match(migration, /p_provider_status in \('refunded','charged_back','partially_refunded'\)/);
  assert.match(migration, /p_provider_status='approved'\s+then pg_catalog\.now\(\)\+retention_days\*interval '1 day'/);
});

test("payment is not activated from browser return or unverified provider payload", () => {
  assert.match(checkout, /purchase\.status === "paid"/);
  assert.doesNotMatch(checkout, /(?:parsed\.data|body)\.status/);
  assert.doesNotMatch(checkout, /\.update\(\{[^}]*status:\s*["']paid["']/s);
  assert.match(migration, /if coalesce\(auth\.role\(\),'\'\) <> 'service_role' then raise exception 'SERVICE_ROLE_REQUIRED'/);
  assert.match(migration, /p_provider_status='approved' then 'paid'/);
});
