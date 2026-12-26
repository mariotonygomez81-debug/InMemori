import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isPaymentRetryAvailable, isVerifiedPaidOrder, orderPaymentStatusLabel, type OrderPaymentSnapshot } from "../src/lib/payments/order-status";

const paid: OrderPaymentSnapshot = {
  id: "4c46f3b9-1d80-4d34-9f2a-4e9f5b2e0f88",
  status: "paid",
  amount_ars: 50000,
  paid_at: "2026-12-21T20:00:00.000Z",
  mp_payment_id: "123456789",
  mp_provider_status: "approved"
};

test("only a completed order with provider approval and payment evidence is confirmed", () => {
  assert.equal(isVerifiedPaidOrder(paid), true);
  assert.equal(isVerifiedPaidOrder({ ...paid, status: "pending_payment" }), false);
  assert.equal(isVerifiedPaidOrder({ ...paid, paid_at: null }), false);
  assert.equal(isVerifiedPaidOrder({ ...paid, mp_payment_id: null }), false);
  assert.equal(isVerifiedPaidOrder({ ...paid, mp_provider_status: "pending" }), false);
});

test("all completed fulfillment states retain the verified payment requirement", () => {
  for (const status of ["paid", "queued_render", "ready_to_print", "printed", "shipped"]) {
    assert.equal(isVerifiedPaidOrder({ ...paid, status }), true);
  }
  assert.equal(orderPaymentStatusLabel({ ...paid, status: "pending_payment" }), "Pago en verificación");
  assert.equal(orderPaymentStatusLabel({ ...paid, status: "paid", mp_provider_status: "pending" }), "Estado en revisión");
  assert.equal(orderPaymentStatusLabel({ ...paid, status: "shipped" }), "Pedido enviado");
  assert.equal(isVerifiedPaidOrder({ ...paid, mp_provider_status: "refunded" }), false);
  assert.equal(orderPaymentStatusLabel({ ...paid, mp_provider_status: "refunded" }), "Pago reembolsado por Mercado Pago · revisión manual");
  assert.equal(orderPaymentStatusLabel({ ...paid, mp_provider_status: "partially_refunded" }), "Pago parcialmente reembolsado · revisión manual");
  assert.equal(orderPaymentStatusLabel({ ...paid, mp_provider_status: "charged_back" }), "Contracargo reportado por Mercado Pago · revisión manual");
  const rejected = { ...paid, status: "pending_payment", paid_at: null, mp_payment_id: null, mp_provider_status: "rejected" };
  const cancelled = { ...rejected, mp_provider_status: "cancelled" };
  assert.equal(isPaymentRetryAvailable(rejected), true);
  assert.equal(isPaymentRetryAvailable(cancelled), true);
  assert.equal(orderPaymentStatusLabel(rejected), "Pago rechazado · podés reintentar");
  assert.equal(orderPaymentStatusLabel(cancelled), "Pago cancelado · podés reintentar");
  assert.equal(isPaymentRetryAvailable({ ...rejected, mp_payment_id: "123" }), false);
  assert.equal(isPaymentRetryAvailable({ ...rejected, mp_provider_status: "in_process" }), false);
  assert.equal(orderPaymentStatusLabel({ ...rejected, mp_provider_status: "in_mediation" }), "Pago en revisión por Mercado Pago");
});

test("status endpoint is authenticated, owner-scoped and does not cache order details", () => {
  const route = readFileSync("src/app/api/orders/[orderId]/status/route.ts", "utf8");
  assert.match(route, /supabase\.auth\.getUser\(\)/);
  assert.match(route, /\.eq\("user_id", user\.id\)/);
  assert.match(route, /isVerifiedPaidOrder\(order\)/);
  assert.match(route, /private, no-store/);
  assert.match(route, /status:\s*401/);
  assert.match(route, /status:\s*404/);
  assert.match(route, /status:\s*503/);
});

test("checkout return polls verified server state, supports manual refresh and links to the paid wizard", () => {
  const page = readFileSync("src/app/checkout/return/page.tsx", "utf8");
  const component = readFileSync("src/components/checkout/CheckoutReturnStatus.tsx", "utf8");
  assert.match(page, /\.eq\("user_id", user\.id\)/);
  assert.match(page, /CheckoutReturnStatus/);
  assert.match(component, /\/api\/orders\/\$\{orderId\}\/status/);
  assert.match(component, /setTimeout\(poll, 5000\)/);
  assert.match(component, /Actualizar estado del pago/);
  assert.match(component, /Continuar con mi homenaje/);
  assert.match(component, /\/dashboard\/create\/\$\{orderId\}/);
  assert.match(component, /No vuelvas a pagar mientras el proveedor todavía esté procesando el intento/);
});

test("dashboard order refresh uses the authenticated owner-scoped endpoint and confirms payment only from the server snapshot", () => {
  const dashboard = readFileSync("src/app/dashboard/page.tsx", "utf8");
  const item = readFileSync("src/components/dashboard/OrderStatusItem.tsx", "utf8");
  const route = readFileSync("src/app/api/orders/[orderId]/status/route.ts", "utf8");
  assert.match(dashboard, /OrderCollection/);
  const orderCollection = readFileSync("src/components/dashboard/OrderCollection.tsx", "utf8");
  assert.match(orderCollection, /<OrderStatusItem/);
  assert.match(item, /\/api\/orders\/\$\{order\.id\}\/status/);
  assert.match(item, /cache: "no-store"/);
  assert.match(item, /isOrderSnapshot\(snapshot, order\.id\)/);
  assert.match(item, /snapshot\.verified_paid !== confirmed/);
  assert.match(item, /setOrder\(snapshot\)/);
  assert.match(item, /Actualizar estado/);
  assert.match(item, /disabled=\{checking\}/);
  assert.match(route, /\.eq\("user_id", user\.id\)/);
  assert.match(route, /isVerifiedPaidOrder\(order\)/);
  assert.match(route, /private, no-store/);
});


test("Hito 160 retries only owner-scoped terminal failures with a provider-idempotent preference", () => {
  const route = readFileSync("src/app/api/checkout/retry/route.ts", "utf8");
  const returnComponent = readFileSync("src/components/checkout/CheckoutReturnStatus.tsx", "utf8");
  const dashboardItem = readFileSync("src/components/dashboard/OrderStatusItem.tsx", "utf8");
  assert.match(route, /userClient\.auth\.getUser\(\)/);
  assert.match(route, /\.eq\("id", parsed\.data\.orderId\)\.eq\("user_id", user\.id\)/);
  assert.match(route, /\["rejected", "cancelled"\]/);
  assert.match(route, /order\.mp_payment_id \|\| !order\.mp_preference_id/);
  assert.match(route, /createHash\("sha256"\)\.update\(`inmemori-order-\$\{order\.id\}-retry-\$\{previousPreferenceId\}`\)\.digest\("hex"\)/);
  assert.match(route, /\.eq\("mp_preference_id", previousPreferenceId\)/);
  assert.match(route, /mp_provider_status: null/);
  assert.match(route, /if \(updateError \|\| !updated\)/);
  assert.match(route, /current\?\.mp_preference_id !== preference\.id/);
  assert.match(route, /private, no-store/);
  assert.match(returnComponent, /\/api\/checkout\/retry/);
  assert.match(returnComponent, /Volver a intentar el pago/);
  assert.match(dashboardItem, /\/api\/checkout\/retry/);
  assert.match(dashboardItem, /Reintentar pago/);
});

test("Hito 160 exposes provider rejection and cancellation to the owner and admin reconciliation filters", () => {
  const admin = readFileSync("src/components/admin/AdminConsole.tsx", "utf8");
  const status = readFileSync("src/lib/payments/order-status.ts", "utf8");
  assert.match(status, /Pago rechazado · podés reintentar/);
  assert.match(status, /Pago cancelado · podés reintentar/);
  assert.match(admin, /payment_rejected/);
  assert.match(admin, /payment_cancelled/);
  assert.match(admin, /payment_exception/);
  assert.match(admin, /Reembolsado · revisión/);
  assert.match(admin, /Reembolso parcial · revisión/);
  assert.match(admin, /Contracargo · revisión/);
  assert.match(admin, /order\.mp_provider_status==="rejected"\?"Rechazado"/);
});
