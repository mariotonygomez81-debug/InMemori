import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";

function readProjectFile(relativePath: string) {
  const path = fileURLToPath(new URL(relativePath, import.meta.url));
  return existsSync(path) ? readFileSync(path, "utf8") : "";
}

const route = readProjectFile("../src/app/api/admin/commissions/exceptions/route.ts");
const inbox = readProjectFile("../src/components/admin/PartnerCommissionExceptionInbox.tsx");
const panel = readProjectFile("../src/components/admin/PartnerCommissionSettlementPanel.tsx");

test("B2B exception API is admin-scoped, private and backed by server-only RPCs", () => {
  assert.match(route, /getAdminContext\(\)/);
  assert.match(route, /admin_list_partner_commission_exception_cases/);
  assert.match(route, /admin_review_partner_commission_exception_case/);
  assert.match(route, /private, no-store/);
  assert.match(route, /Vary["']?\s*:\s*["']Cookie/);
});

test("B2B exception review API validates bounded strict decisions and never accepts an actor id", () => {
  assert.match(route, /readJsonBodyLimited\(request, 16_384\)/);
  assert.match(route, /\.strict\(\)/);
  assert.match(route, /adjustment_recorded/);
  assert.match(route, /no_adjustment_required/);
  assert.match(route, /caseId/);
  assert.match(route, /adjustmentArs/);
  assert.doesNotMatch(route, /actorId\s*:/);
});

test("B2B exception inbox explains that adjustment records do not move money", () => {
  assert.match(inbox, /no transfiere/i);
  assert.match(inbox, /no recupera/i);
  assert.match(inbox, /ni descuenta/i);
  assert.match(inbox, /Cache-Control|no-store/);
  assert.match(inbox, /Cargar más|load more/i);
});

test("B2B exception inbox is mounted in the existing commission workspace", () => {
  assert.match(panel, /PartnerCommissionExceptionInbox/);
});
