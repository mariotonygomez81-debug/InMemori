import test from "node:test";
import assert from "node:assert/strict";
import { partnerCommissionSettlementSchema, summarizeCommissionSelection } from "../src/lib/partner-commissions";

const valid = {
  partnerId: "11111111-1111-4111-8111-111111111111",
  orderIds: ["22222222-2222-4222-8222-222222222222"],
  reference: "TRF-2026-001",
  notes: "Pago confirmado"
};

test("commission settlement input is bounded, strict and rejects duplicate order IDs", () => {
  assert.equal(partnerCommissionSettlementSchema.safeParse(valid).success, true);
  assert.equal(partnerCommissionSettlementSchema.safeParse({ ...valid, orderIds: [valid.orderIds[0], valid.orderIds[0]] }).success, false);
  assert.equal(partnerCommissionSettlementSchema.safeParse({ ...valid, reference: "  " }).success, false);
  assert.equal(partnerCommissionSettlementSchema.safeParse({ ...valid, notes: "x".repeat(501) }).success, false);
  assert.equal(partnerCommissionSettlementSchema.safeParse({ ...valid, forgedTotal: 1 }).success, false);
  assert.equal(partnerCommissionSettlementSchema.safeParse({ ...valid, orderIds: Array.from({ length: 201 }, (_, i) => `22222222-2222-4222-8222-${String(i).padStart(12, "0")}`) }).success, false);
});

test("commission selection totals use only selected eligible orders", () => {
  assert.deepEqual(summarizeCommissionSelection([
    { id: "a", amount_ars: 50000, commission_ars: 10000 },
    { id: "b", amount_ars: 70000, commission_ars: 14000 }
  ]), { orderCount: 2, totalArs: 24000, salesArs: 120000 });
});
