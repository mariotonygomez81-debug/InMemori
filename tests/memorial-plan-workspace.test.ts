import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";

const page = readFileSync("src/app/dashboard/create/[orderId]/page.tsx", "utf8");
const workspace = readFileSync("src/components/memorials/MemorialPlanWorkspace.tsx", "utf8");

test("paid memorial assistant presents existing capabilities as navigable stages", () => {
  for (const stage of ["identidad", "recuerdos", "publicacion", "familia", "condolencias", "finalizar"]) {
    assert.match(page, new RegExp(`id: "${stage}"`));
  }
  assert.match(page, /MemorialPlanWorkspace stages=\{stages\}/);
  assert.match(workspace, /aria-label="Etapas de tu homenaje"/);
  assert.match(workspace, /Etapa \{activeIndex \+ 1\} de \{stages\.length\}/);
  assert.match(workspace, /Siguiente etapa/);
  assert.match(workspace, /Etapa anterior/);
});

test("plan-specific stages remain conditional and all panels stay mounted between navigation", () => {
  assert.match(page, /plan\?\.slug === "homenaje" \|\| plan\?\.slug === "legado"/);
  assert.match(page, /plan\?\.slug === "legado"/);
  assert.match(page, /!published/);
  assert.match(workspace, /hidden=\{index !== activeIndex\}/);
  assert.doesNotMatch(workspace, /\{index === activeIndex && stage\.content\}/);
});

test("the workspace does not weaken paid-order or owner authorization", () => {
  assert.match(page, /if \(authError \|\| !user\) redirect\("\/login"\)/);
  assert.match(page, /\.eq\("user_id", user\.id\)/);
  assert.match(page, /if \(!isPaidOrder\(order\.status, order\.paid_at, order\.mp_payment_id, order\.mp_provider_status\)\) redirect\("\/dashboard"\)/);
  assert.match(page, /MemorialPublicationPanel memorialId=\{memorial\.id\}/);
});
