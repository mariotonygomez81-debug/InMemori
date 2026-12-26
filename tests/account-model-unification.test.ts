import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read=(path:string)=>readFileSync(path,"utf8");

test("account model exposes only user and admin account types",()=>{
  const migration=read("supabase/migrations/054_unified_account_types_and_partner_relationships.sql");
  const admin=read("src/lib/admin/server.ts");
  const middleware=read("middleware.ts");
  assert.match(migration,/check \(role in \('user','admin'\)\)/);
  assert.match(migration,/access_level='admin'/);
  assert.match(migration,/guard_profile_account_type_change/);
  assert.match(migration,/profiles_account_type_guard/);
  assert.match(migration,/current_user <>/);
  assert.doesNotMatch(admin,/superadmin/);
  assert.doesNotMatch(middleware,/superadmin/);
});

test("B2B partner capability is a separate relationship, not an account role",()=>{
  const migration=read("supabase/migrations/054_unified_account_types_and_partner_relationships.sql");
  const portal=read("src/app/partner/page.tsx");
  const overview=read("src/app/api/partner/overview/route.ts");
  const intake=read("src/app/api/partner/counter-orders/route.ts");
  const checkout=read("src/app/api/checkout/route.ts");
  const referral=read("src/app/api/referrals/capture/route.ts");
  const commissions=read("src/app/api/admin/commissions/route.ts");
  const middleware=read("middleware.ts");
  assert.match(migration,/create table public\.partner_accounts/);
  assert.match(migration,/drop column if exists partner_code/);
  assert.match(migration,/drop column if exists commission_rate/);
  assert.match(migration,/public\.is_active_partner/);
  assert.match(portal,/from\("partner_accounts"\)/);
  assert.match(overview,/from\("partner_accounts"\)/);
  assert.match(intake,/from\("partner_accounts"\)/);
  assert.match(checkout,/from\("partner_accounts"\)/);
  assert.match(referral,/from\("partner_accounts"\)/);
  assert.match(commissions,/admin_list_partner_commission_dashboard/);
  assert.match(read("supabase/migrations/069_paginate_partner_commission_dashboard.sql"),/from public\.partner_accounts/);
  assert.match(middleware,/from\("partner_accounts"\)/);
  assert.doesNotMatch(portal,/role !== "partner"/);
  assert.doesNotMatch(overview,/role !== "partner"/);
  assert.doesNotMatch(intake,/role !== "partner"/);
});

test("administrative global scope preserves global tools without a second account type",()=>{
  const admin=read("src/lib/admin/server.ts");
  const api=read("src/app/api/admin/access/route.ts");
  const ui=read("src/components/admin/AdminConsole.tsx");
  assert.match(admin,/access_level !== "admin"/);
  assert.match(admin,/\["operations", "global"\]/);
  assert.match(api,/scope: z\.enum\(\["operations","global"\]\)/);
  assert.match(api,/context\.access\.scope !== "global"/);
  assert.match(ui,/accessScope==="global"/);
  assert.doesNotMatch(ui,/superadmin/i);
});
