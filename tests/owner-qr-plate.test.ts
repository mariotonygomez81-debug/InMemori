import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const route = readFileSync(join(process.cwd(), "src/app/api/memorials/[id]/qr-plate/route.ts"), "utf8");
const panel = readFileSync(join(process.cwd(), "src/components/memorials/OwnerQrPlatePanel.tsx"), "utf8");
const dashboard = readFileSync(join(process.cwd(), "src/app/dashboard/page.tsx"), "utf8");
const storyCollection = readFileSync(join(process.cwd(), "src/components/dashboard/StoryCollection.tsx"), "utf8");
const ownerAuthorizationMigration = readFileSync(join(process.cwd(), "supabase/migrations/073_owner_qr_plate_authorization.sql"), "utf8");

test("owner QR plate API authenticates the session and scopes memorial and order to the same owner", () => {
  assert.match(route, /userClient\.auth\.getUser\(\)/);
  assert.match(route, /\.eq\("user_id", user\.id\)/);
  assert.match(route, /\.eq\("id", id\)\.eq\("user_id", user\.id\)\.maybeSingle\(\)/);
  assert.match(route, /memorialUserId: memorial\.user_id/);
  assert.match(route, /order: order \? \{ id: order\.id, userId: order\.user_id/);
});

test("owner QR plate downloads require verified payment and a plan with an entitled plaque", () => {
  assert.match(route, /qrPlateEligibility\(/);
  assert.match(route, /payment_unverified/);
  assert.match(route, /if \(eligibility\) return NextResponse\.json/);
  assert.match(route, /mp_provider_status/);
  assert.match(route, /plaques_count/);
});

test("owner QR plate endpoint returns only short-lived signed private downloads and no-store responses", () => {
  assert.match(route, /createSignedUrl\(String\(row\.stl_path\), 60\)/);
  assert.match(route, /createSignedUrl\(String\(row\.svg_path\), 60\)/);
  assert.match(route, /Cache-Control.*private, no-store/);
  assert.match(route, /row\.storage_bucket !== "memorial-plates"/);
  assert.match(route, /row\.stl_path !== expected\.stl \|\| row\.svg_path !== expected\.svg/);
  assert.doesNotMatch(route, /storage_path.*NextResponse\.json/);
});

test("owner UI is present only for verified paid, non-draft memorials and offers mobile-friendly STL/SVG actions", () => {
  assert.match(dashboard, /StoryCollection/);
  assert.match(storyCollection, /<OwnerQrPlatePanel memorialId=\{story\.id\} \/>/);
  assert.match(storyCollection, /verifiedPaidOrderIds\.includes\(story\.order_id\) && !story\.is_preview_draft/);
  assert.match(panel, /Descargar STL/);
  assert.match(panel, /Descargar SVG/);
  assert.match(panel, /min-h-10/);
  assert.match(panel, /cache: "no-store"/);
  assert.match(panel, /window\.setTimeout/);
  assert.match(panel, /window\.clearTimeout/);
});


test("database authorization permits only the paid memorial owner or an authorized platform administrator", () => {
  assert.match(ownerAuthorizationMigration, /new\.generated_by is distinct from memorial_owner/);
  assert.match(ownerAuthorizationMigration, /g\.access_level='admin' and g\.scope in \('operations','global'\)/);
  assert.match(ownerAuthorizationMigration, /provider_status is distinct from 'approved'/);
  assert.match(ownerAuthorizationMigration, /memorial_order is distinct from new\.order_id/);
});
