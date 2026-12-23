import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isVerifiedPaidOrder, orderPaymentStatusLabel, type OrderPaymentSnapshot } from "../src/lib/payments/order-status";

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
  assert.match(component, /No necesitás volver a pagar/);
});

test("dashboard order refresh uses the authenticated owner-scoped endpoint and confirms payment only from the server snapshot", () => {
  const dashboard = readFileSync("src/app/dashboard/page.tsx", "utf8");
  const item = readFileSync("src/components/dashboard/OrderStatusItem.tsx", "utf8");
  const route = readFileSync("src/app/api/orders/[orderId]/status/route.ts", "utf8");
  assert.match(dashboard, /OrderStatusItem/);
  assert.match(item, /\/api\/orders\/\$\{order\.id\}\/status/);
  assert.match(item, /cache: "no-store"/);
  assert.match(item, /isOrderSnapshot\(payload\.order, order\.id\)/);
  assert.match(item, /payload\.order\.verified_paid !== confirmed/);
  assert.match(item, /setOrder\(payload\.order\)/);
  assert.match(item, /Actualizar estado/);
  assert.match(item, /disabled=\{checking\}/);
  assert.match(route, /\.eq\("user_id", user\.id\)/);
  assert.match(route, /isVerifiedPaidOrder\(order\)/);
  assert.match(route, /private, no-store/);
});
