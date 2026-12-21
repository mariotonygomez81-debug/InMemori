import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

const dashboard = readFileSync(join(process.cwd(), "src/app/dashboard/page.tsx"), "utf8");

test("member workspace exposes responsive navigation to every existing dashboard flow", () => {
  for (const section of ["resumen", "ordenes", "crear", "homenajes", "cuenta"]) {
    assert.ok(dashboard.includes(`id="${section}"`));
    assert.ok(dashboard.includes(`href: "#${section}"`));
  }
  assert.match(dashboard, /aria-label="Navegación de Mi espacio"/);
  assert.match(dashboard, /overflow-x-auto/);
  assert.match(dashboard, /lg:grid-cols-\[220px_minmax\(0,1fr\)\]/);
});

test("dashboard keeps existing authenticated and payment-gated actions", () => {
  assert.match(dashboard, /if \(authError \|\| !user\) redirect\("\/login"\)/);
  assert.match(dashboard, /get_current_admin_access/);
  assert.match(dashboard, /mp_provider_status === "approved"/);
  assert.match(dashboard, /CreateMemorialForm/);
  assert.match(dashboard, /AccountProfileForm/);
  assert.match(dashboard, /MemorialFamilyManager/);
  assert.match(dashboard, /MemorialTimeCapsulesManager/);
  assert.match(dashboard, /MemorialCondolencesManager/);
});


test("published memorial cards provide a direct public-profile action without exposing private profiles", () => {
  assert.match(dashboard, /memorial\.is_public && !memorial\.is_preview_draft/);
  assert.match(dashboard, /href=\{`\/m\/\$\{memorial\.slug\}`\}/);
  assert.match(dashboard, /Abrir homenaje público/);
  assert.match(dashboard, /memorial\.is_preview_draft && <div/);
});


test("paid private and published memorial cards provide a direct owner-management route", () => {
  assert.match(dashboard, /const verifiedPaidOrderIds = new Set\(\(orders \?\? \[\]\)\.filter\(isVerifiedPaid\)\.map\(order => order\.id\)\)/);
  assert.match(dashboard, /memorial\.order_id && verifiedPaidOrderIds\.has\(memorial\.order_id\) && !memorial\.is_preview_draft/);
  assert.match(dashboard, /href=\{`\/dashboard\/create\/\$\{memorial\.order_id\}`\}/);
  assert.match(dashboard, /Administrar homenaje/);
});
