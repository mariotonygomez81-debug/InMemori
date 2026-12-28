import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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

test("commission dashboard uses bounded server-side pages and excludes settled orders without a capped ID list", () => {
  const api = readFileSync("src/app/api/admin/commissions/route.ts", "utf8");
  const ui = readFileSync("src/components/admin/PartnerCommissionSettlementPanel.tsx", "utf8");
  const migration = readFileSync("supabase/migrations/069_paginate_partner_commission_dashboard.sql", "utf8");
  assert.match(api, /admin_list_partner_commission_dashboard/);
  assert.match(api, /partnerOffset/);
  assert.match(api, /orderOffset/);
  assert.match(api, /settlementOffset/);
  assert.match(api, /section === "orders"/);
  assert.match(api, /Cache-Control.*no-store/);
  assert.match(api.slice(api.indexOf("export async function POST")), /headers: privateHeaders/);
  assert.doesNotMatch(api, /\.limit\(1000\)|\.limit\(2000\)|\.limit\(10000\)/);
  assert.match(ui, /Cargar más aliados/);
  assert.match(ui, /Cargar más comisiones/);
  assert.match(ui, /Cargar más liquidaciones/);
  assert.match(ui, /appendUnique/);
  assert.match(migration, /not exists\s*\([\s\S]*partner_commission_settlement_items/i);
  assert.match(migration, /admin_list_partner_commission_dashboard/);
  assert.match(migration, /grant execute[\s\S]*service_role/i);
});

test("partner account management is global-admin-only, audited and separate from account roles", () => {
  const api = readFileSync("src/app/api/admin/commissions/route.ts", "utf8");
  const ui = readFileSync("src/components/admin/PartnerCommissionSettlementPanel.tsx", "utf8");
  const admin = readFileSync("src/components/admin/AdminConsole.tsx", "utf8");
  const migration = readFileSync("supabase/migrations/071_admin_partner_account_management.sql", "utf8");
  assert.ok(api.includes('section === "accounts"'));
  assert.ok(api.includes('context.access.scope !== "global"'));
  assert.ok(api.includes("admin_manage_partner_account"));
  assert.ok(api.includes('commissionRate: z.number().min(0).max(1).multipleOf(0.0001)'));
  assert.ok(ui.includes("Administrar relaciones comerciales"));
  assert.ok(ui.includes("canManagePartners"));
  assert.ok(ui.includes("Esto no cambia el tipo de cuenta ni concede permisos administrativos."));
  assert.ok(admin.includes('canManagePartners={accessScope==="global"}'));
  assert.ok(migration.includes("g.access_level='admin' and g.scope='global'"));
  assert.ok(migration.includes("v_profile_role <> 'user'"));
  assert.ok(migration.includes("admin_audit_events"));
  assert.ok(migration.includes("from public,anon,authenticated"));
  assert.ok(migration.includes("to service_role"));
  assert.ok(migration.includes("partner_accounts pa where pa.user_id=p_partner_id"));
  assert.ok(migration.includes("'active',active"));
});
