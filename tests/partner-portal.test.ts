import test from "node:test";
import assert from "node:assert/strict";
import { partnerCounterIntakeSchema, summarizePartnerOrders } from "../src/lib/partners";

test("counter intake requires a customer reference and explicit consent for contact data", () => {
  const base = { plan: "homenaje", idempotencyKey: "4c46f3b9-1d80-4d34-9f2a-4e9f5b2e0f88" };
  assert.equal(partnerCounterIntakeSchema.safeParse({ ...base, customerName: "Ana" }).success, true);
  assert.equal(partnerCounterIntakeSchema.safeParse({ ...base, customerContact: "ana@example.test" }).success, false);
  assert.equal(partnerCounterIntakeSchema.safeParse({ ...base, customerContact: "ana@example.test", contactConsent: true }).success, true);
  assert.equal(partnerCounterIntakeSchema.safeParse({ ...base, amountArs: 1, customerName: "Ana" }).success, false);
  assert.equal(partnerCounterIntakeSchema.safeParse({ ...base, commissionRate: 0.9, customerName: "Ana" }).success, false);
  assert.equal(partnerCounterIntakeSchema.safeParse({ ...base, customerName: "Ana", customerNote: "x".repeat(501) }).success, false);
});

test("partner metrics count sales and accrued commissions only after paid state", () => {
  const result = summarizePartnerOrders([
    { status: "draft", amount_ars: 35000, commission_ars: 0 },
    { status: "pending_payment", amount_ars: 50000, commission_ars: 0 },
    { status: "paid", amount_ars: 70000, commission_ars: 14000 },
    { status: "shipped", amount_ars: 35000, commission_ars: 7000 }
  ]);
  assert.deepEqual(result, {
    orderCount: 4, paidOrderCount: 2, paidSalesArs: 105000, accruedCommissionArs: 21000,
    settledCommissionArs: 0, pendingCommissionArs: 21000
  });
  assert.deepEqual(summarizePartnerOrders([
    { status: "paid", amount_ars: 50000, commission_ars: 10000 },
    { status: "shipped", amount_ars: 50000, commission_ars: 10000 }
  ], 12000), {
    orderCount: 2, paidOrderCount: 2, paidSalesArs: 100000,
    accruedCommissionArs: 20000, settledCommissionArs: 12000, pendingCommissionArs: 8000
  });
});
