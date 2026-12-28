import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";

const migration = readFileSync("supabase/migrations/036_durable_preview_claim_transfer_journal.sql", "utf8").toLowerCase();
const route = readFileSync("src/app/api/preview-drafts/[id]/claim/route.ts", "utf8");

test("claim journal stores immutable destinations before permanent Storage uploads", () => {
  const begin = route.indexOf('rpc("begin_preview_claim_transfer"');
  const upload = route.indexOf('.storage.from("memorial-uploads").upload(destination, blob');
  assert.ok(begin >= 0 && upload > begin);
  assert.match(migration, /destination_storage_path text not null unique/);
  assert.match(migration, /unique\(transfer_id,photo_id\)/);
});

test("claim finalization requires every journal item to be acknowledged", () => {
  assert.match(migration, /preview_claim_transfer_incomplete/);
  assert.ok(route.indexOf('rpc("ack_preview_claim_item_upload"') < route.indexOf('rpc("finalize_preview_claim_transfer"'));
});

test("ambiguous transfers are quarantined and never blindly deleted", () => {
  assert.match(migration, /status='quarantined'/);
  assert.ok(route.includes('rpc("quarantine_preview_claim_transfer"'));
  assert.equal(route.includes('.storage.from("memorial-uploads").remove'), false);
});

test("claim attempts use monotonic generations and expiring lease fencing", () => {
  assert.match(migration, /claim_lease_generation=claim_lease_generation\+1/);
  assert.match(migration, /d.claim_lease_generation is distinct from p_generation/);
  assert.match(migration, /d.claim_lease_expires_at<=clock_timestamp\(\)/);
});

test("idempotent committed claim responses remain bound to the same user, token and generation", () => {
  const claim = migration.split("create or replace function public.finalize_preview_claim_transfer", 2)[1];
  assert.match(claim, /d\.claimed_user_id is distinct from auth\.uid\(\)/);
  assert.match(claim, /t\.claim_token is distinct from p_claim_token/);
  assert.match(claim, /t\.generation is distinct from p_generation/);
});

test("returns the durable memorial ID when finalize response is lost but journal reconciliation confirms commit", () => {
  assert.match(route, /if \(claimError \|\| !claimedId\) \{/);
  assert.match(route, /transferState\?\.status !== "committed" \|\| transferState\.user_id !== user\.id \|\| transferState\.memorial_id !== memorialId/);
  assert.match(route, /NextResponse\.json\(\{ memorial_id: memorialId, already_claimed: false \}\)/);
  assert.doesNotMatch(route, /NextResponse\.json\(\{ memorial_id: claimedId, already_claimed: false \}\)/);
});


test("authenticated registration and email confirmation can retry a transient preview claim", () => {
  const authForm = readFileSync("src/components/auth/AuthForm.tsx", "utf8");
  const confirmationPage = readFileSync("src/app/preview-claim/PreviewClaimClient.tsx", "utf8");
  assert.match(authForm, /pendingPreviewClaimId/);
  assert.match(authForm, /async function retryPreviewClaim\(\)/);
  assert.match(authForm, /Reintentar guardar mi vista previa/);
  assert.match(confirmationPage, /retryAttempt/);
  assert.match(confirmationPage, /Reintentar vinculación/);
  assert.match(confirmationPage, /finally\(\(\) => \{ if \(active\) setLoading\(false\); \}\)/);
});

test("preview claim persists only acknowledged photos and keeps retries bound to one memorial", () => {
  assert.match(migration, /memorial_id uuid not null unique/);
  assert.match(migration, /insert into public\.media_items\(memorial_id,owner_id,media_type,storage_path,sort_order\)/);
  assert.match(migration, /where i\.transfer_id=p_transfer_id and i\.status=\x27uploaded\x27/);
  assert.match(route, /upsert: false/);
  assert.match(route, /already_claimed: true/);
  assert.match(migration, /if t\.status=\x27committed\x27 then/);
  assert.match(migration, /return t\.memorial_id/);
});

test("quarantined claim retries resume the same memorial and reconcile exact destination bytes", () => {
  const migration = readFileSync("supabase/migrations/049_resume_quarantined_preview_claim_transfers.sql", "utf8").toLowerCase();
  assert.match(migration, /old\.status='quarantined'/);
  assert.match(migration, /new\.generation<=old\.generation/);
  assert.match(migration, /new\.status<>'preparing'/);
  assert.match(migration, /i\.status in \('reserved','ambiguous'\)/);
  assert.match(migration, /p\.storage_path<>i\.source_storage_path/);
  assert.match(migration, /p\.mime_type<>i\.mime_type/);
  assert.match(migration, /p\.byte_size<>i\.byte_size/);
  assert.match(migration, /p\.sort_order<>i\.sort_order/);
  assert.match(route, /rpc\("resume_preview_claim_transfer"/);
  assert.match(route, /select\("id,storage_path,mime_type,byte_size,sort_order,upload_status"\)/);
  assert.match(route, /memorialId = resumed\.memorial_id/);
  assert.match(route, /if \(item\.status === "uploaded"\) continue/);
  assert.match(route, /samePhotoBytes\(storedBytes, submittedBytes\)/);
  assert.match(route, /upsert: false/);
  assert.match(route, /item\.destination_storage_path !== destination/);
});
