import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
assert.ok(url && anonKey && serviceKey, "Local Supabase URL and keys are required");
const hostname = new URL(url).hostname;
assert.ok(["127.0.0.1", "localhost"].includes(hostname), "Refusing to run Storage E2E against a hosted project");
assert.ok(!process.env.SUPABASE_ACCESS_TOKEN, "A hosted Supabase access token must not be present in this isolated workflow");

const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const anon = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
const bucketName = "time-capsule-media";
const runId = randomUUID();
const email = `storage-e2e+${runId}@example.test`;
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p0cAAAAASUVORK5CYII=", "base64");
const objectPaths = [];
let userId;
let memorialId;
let orderId;

function ok(result, label) {
  assert.ifError(result.error ? new Error(`${label}: ${result.error.message}`) : null);
  return result.data;
}
async function makeCapsule(title) {
  const created = ok(await admin.rpc("create_time_capsule_secure", {
    p_memorial_id: memorialId,
    p_owner_id: userId,
    p_title: title,
    p_message: "",
    p_unlock_date: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString()
  }), "create_time_capsule_secure");
  return created.id;
}
function pathFor(capsuleId) {
  const path = `${userId}/${memorialId}/${capsuleId}/${randomUUID()}`;
  objectPaths.push(path);
  return path;
}
async function upload(path, bytes = png) {
  ok(await admin.storage.from(bucketName).upload(path, bytes, {
    contentType: "image/png", upsert: false, cacheControl: "60"
  }), "Storage binary upload");
}
async function addMetadata(capsuleId, path, mimeType = "image/png") {
  return admin.from("time_capsule_media").insert({
    id: path.split("/").at(-1),
    capsule_id: capsuleId,
    memorial_id: memorialId,
    owner_id: userId,
    storage_path: path,
    mime_type: mimeType,
    byte_size: png.length,
    sha256: createHash("sha256").update(png).digest("hex")
  });
}
async function claimPath(path) {
  const rows = ok(await admin.rpc("claim_time_capsule_media_storage_cleanup", { p_limit: 100 }), "claim cleanup");
  const row = rows.find(item => item.storage_path === path);
  assert.ok(row, `Expected cleanup lease for ${path}`);
  return row;
}
async function removeAndAcknowledge(row) {
  ok(await admin.storage.from(bucketName).remove([row.storage_path]), "Storage remove");
  const folder = row.storage_path.split("/").slice(0, 3).join("/");
  const filename = row.storage_path.split("/").at(-1);
  const listed = ok(await admin.storage.from(bucketName).list(folder, { limit: 100, search: filename }), "Storage absence confirmation");
  assert.equal(listed.some(item => item.name === filename), false, "Object must be absent before tombstone acknowledgment");
  assert.equal(ok(await admin.rpc("complete_time_capsule_media_storage_cleanup", {
    p_cleanup_id: row.cleanup_id, p_storage_path: row.storage_path, p_lease_token: row.lease_token
  }), "complete cleanup"), true);
}

async function main() {
  const createdUser = ok(await admin.auth.admin.createUser({
    email, password: `E2e-${runId}-Aa1!`, email_confirm: true
  }), "create local fixture user");
  userId = createdUser.user.id;

  const plan = ok(await admin.from("plans").select("id,price_ars,features").eq("slug", "legado").single(), "read Legado plan");
  assert.equal(plan.features?.time_capsule, true, "Legado fixture must enable time capsules");
  orderId = randomUUID();
  ok(await admin.from("orders").insert({
    id: orderId, user_id: userId, plan_id: plan.id, status: "paid",
    amount_ars: plan.price_ars, commission_ars: 0,
    mp_payment_id: `local-storage-e2e-${runId}`,
    mp_provider_status: "approved", paid_at: new Date().toISOString()
  }), "insert paid local fixture order");

  memorialId = randomUUID();
  const slug = `storage-e2e-${runId}`;
  ok(await admin.from("memorials").insert({
    id: memorialId, user_id: userId, order_id: orderId, slug,
    category: "person", full_name: "Storage E2E Fixture",
    is_public: true, is_preview_draft: false, published_at: new Date().toISOString()
  }), "insert local fixture memorial");
  ok(await admin.from("memorial_publications").insert({
    memorial_id: memorialId, owner_id: userId, consent_version: "inmemori-publication-v1"
  }), "insert explicit publication consent");

  // Actual binary upload, private access denial, and a short-lived signed URL.
  const publicCapsule = await makeCapsule("Storage E2E public capsule");
  ok(await admin.rpc("set_time_capsule_public_consent", {
    p_capsule_id: publicCapsule, p_memorial_id: memorialId, p_owner_id: userId, p_enabled: true
  }), "grant capsule public consent");
  const publicPath = pathFor(publicCapsule);
  await upload(publicPath);
  ok(await addMetadata(publicCapsule, publicPath), "insert public capsule media metadata");
  ok(await admin.from("time_capsules").update({
    created_at: new Date(Date.now() - 120_000).toISOString(),
    unlock_date: new Date(Date.now() - 60_000).toISOString()
  }).eq("id", publicCapsule), "make capsule due while preserving unlock-after-created constraint");
  const released = ok(await admin.rpc("release_due_time_capsules", { p_limit: 100 }), "release due capsules");
  assert.ok(released.released_count >= 1, "consented due capsule should release");

  const publicCapsules = ok(await anon.from("public_memorial_time_capsules").select("slug,title").eq("slug", slug), "read public capsule projection");
  assert.ok(publicCapsules.some(item => item.title === "Storage E2E public capsule"), "public capsule projection should be visible after consent and release");
  const publicMedia = ok(await admin.from("public_memorial_time_capsule_media")
    .select("public_ref,mime_type,byte_size,storage_path").eq("slug", slug), "read server-only public media projection");
  assert.equal(publicMedia.length, 1, "published consented media should enter the server-only projection");
  assert.equal(publicMedia[0].storage_path, publicPath, "server projection must reference the exact private object");
  const privateProjection = await anon.from("public_memorial_time_capsule_media").select("*").eq("slug", slug);
  assert.ok(privateProjection.error, "anonymous role must not read private media paths");
  const anonymousDownload = await anon.storage.from(bucketName).download(publicPath);
  assert.ok(anonymousDownload.error, "anonymous user must not download private bucket object");
  const anonymousList = await anon.storage.from(bucketName).list(`${userId}/${memorialId}`);
  assert.ok(anonymousList.error || (anonymousList.data ?? []).length === 0,
    "anonymous user must not enumerate private bucket objects");

  const signed = ok(await admin.storage.from(bucketName).createSignedUrl(publicPath, 30), "create private signed URL");
  const signedResponse = await fetch(signed.signedUrl);
  assert.equal(signedResponse.status, 200, "signed URL should read the binary object");
  assert.deepEqual(Buffer.from(await signedResponse.arrayBuffer()), png, "signed URL must return exact uploaded bytes");

  // Public revocation removes the public projection immediately; an already-issued
  // signed URL remains valid until expiry unless the underlying object is deleted.
  ok(await admin.from("memorial_publications").update({ revoked_at: new Date().toISOString() }).eq("memorial_id", memorialId), "revoke memorial publication");
  const capsuleAfterRevoke = ok(await admin.from("time_capsules").select("release_status,public_release_enabled").eq("id", publicCapsule).single(), "read revoked capsule state");
  assert.equal(capsuleAfterRevoke.release_status, "withdrawn");
  assert.equal(capsuleAfterRevoke.public_release_enabled, false);
  const hiddenAfterRevoke = ok(await anon.from("public_memorial_time_capsules").select("slug").eq("slug", slug), "check revoked public projection");
  assert.equal(hiddenAfterRevoke.length, 0, "revocation must remove the public capsule projection");
  const hiddenMediaAfterRevoke = ok(await admin.from("public_memorial_time_capsule_media").select("storage_path").eq("slug", slug), "check revoked media projection");
  assert.equal(hiddenMediaAfterRevoke.length, 0, "revocation must remove media from the public signing allowlist");
  assert.equal((await fetch(signed.signedUrl)).status, 200, "existing signed URL is not individually revocable by publication withdrawal");
  ok(await admin.storage.from(bucketName).remove([publicPath]), "delete revoked public object");
  assert.notEqual((await fetch(signed.signedUrl)).status, 200, "deleting the object invalidates its already-issued signed URL");

  // Expiry is enforced by Storage, independently of publication state.
  const expiryCapsule = await makeCapsule("Storage E2E signed URL expiry");
  const expiryPath = pathFor(expiryCapsule);
  await upload(expiryPath);
  const expiring = ok(await admin.storage.from(bucketName).createSignedUrl(expiryPath, 2), "create two-second signed URL");
  await new Promise(resolve => setTimeout(resolve, 2600));
  assert.notEqual((await fetch(expiring.signedUrl)).status, 200, "expired signed URL must be rejected");
  ok(await admin.storage.from(bucketName).remove([expiryPath]), "remove expiry fixture object");

  // Individual deletion: durable tombstone first, metadata removal second, object removal last.
  const individualCapsule = await makeCapsule("Storage E2E individual deletion");
  const individualPath = pathFor(individualCapsule);
  await upload(individualPath);
  ok(await addMetadata(individualCapsule, individualPath), "insert individual media metadata");
  ok(await admin.rpc("enqueue_time_capsule_media_storage_cleanup", {
    p_owner_id: userId, p_memorial_id: memorialId, p_capsule_id: individualCapsule,
    p_storage_path: individualPath, p_reason: "attachment_delete"
  }), "enqueue individual deletion");
  ok(await admin.from("time_capsule_media").delete().eq("storage_path", individualPath), "delete individual metadata");
  await removeAndAcknowledge(await claimPath(individualPath));
  assert.ok((await admin.storage.from(bucketName).download(individualPath)).error, "individual deletion must remove the real object");

  // Full capsule deletion removes every object and its metadata without losing tombstones.
  const fullCapsule = await makeCapsule("Storage E2E complete deletion");
  const fullPaths = [pathFor(fullCapsule), pathFor(fullCapsule)];
  for (const path of fullPaths) {
    await upload(path);
    ok(await addMetadata(fullCapsule, path), "insert full-delete media metadata");
    ok(await admin.rpc("enqueue_time_capsule_media_storage_cleanup", {
      p_owner_id: userId, p_memorial_id: memorialId, p_capsule_id: fullCapsule,
      p_storage_path: path, p_reason: "capsule_delete"
    }), "enqueue full capsule deletion");
  }
  ok(await admin.from("time_capsule_media").delete().eq("capsule_id", fullCapsule), "remove all capsule media metadata");
  ok(await admin.rpc("delete_time_capsule_secure", {
    p_capsule_id: fullCapsule, p_memorial_id: memorialId, p_owner_id: userId
  }), "delete full capsule");
  const fullClaims = ok(await admin.rpc("claim_time_capsule_media_storage_cleanup", { p_limit: 100 }), "claim all full-delete tombstones");
  for (const path of fullPaths) {
    const row = fullClaims.find(item => item.storage_path === path);
    assert.ok(row, `Expected full-capsule cleanup lease for ${path}`);
    await removeAndAcknowledge(row);
  }
  assert.equal((await admin.from("time_capsules").select("id").eq("id", fullCapsule).maybeSingle()).data, null, "capsule must be deleted");

  // Failure after successful upload: force a metadata constraint failure, then prove
  // crash/lease-expiry/token-fencing recovery against the real Storage object.
  const recoveryCapsule = await makeCapsule("Storage E2E upload recovery");
  const recoveryPath = pathFor(recoveryCapsule);
  ok(await admin.rpc("enqueue_time_capsule_media_storage_cleanup", {
    p_owner_id: userId, p_memorial_id: memorialId, p_capsule_id: recoveryCapsule,
    p_storage_path: recoveryPath, p_reason: "upload_intent"
  }), "enqueue upload intent before upload");
  await upload(recoveryPath);
  const rejectedMetadata = await addMetadata(recoveryCapsule, recoveryPath, "text/plain");
  assert.ok(rejectedMetadata.error, "invalid metadata must fail after successful binary upload");
  ok(await admin.from("time_capsule_media_storage_cleanup").update({ next_attempt_at: new Date(Date.now() - 1000).toISOString() }).eq("storage_path", recoveryPath), "make upload-intent cleanup due");
  const firstLease = await claimPath(recoveryPath);
  ok(await admin.from("time_capsule_media_storage_cleanup").update({ lease_until: new Date(Date.now() - 1000).toISOString() }).eq("id", firstLease.cleanup_id), "simulate worker crash and lease expiry");
  const secondLease = await claimPath(recoveryPath);
  assert.notEqual(secondLease.lease_token, firstLease.lease_token, "reclaimed lease must use a new fencing token");
  assert.equal(ok(await admin.rpc("complete_time_capsule_media_storage_cleanup", {
    p_cleanup_id: firstLease.cleanup_id, p_storage_path: recoveryPath, p_lease_token: firstLease.lease_token
  }), "reject stale lease acknowledgment"), false, "stale worker must not acknowledge cleanup");
  ok(await admin.rpc("release_time_capsule_media_storage_cleanup", {
    p_cleanup_id: secondLease.cleanup_id, p_lease_token: secondLease.lease_token,
    p_error_code: "STORAGE_UNAVAILABLE"
  }), "release failed Storage attempt");
  ok(await admin.from("time_capsule_media_storage_cleanup").update({ next_attempt_at: new Date(Date.now() - 1000).toISOString() }).eq("storage_path", recoveryPath), "make retry due");
  const retryLease = await claimPath(recoveryPath);
  await removeAndAcknowledge(retryLease);
  assert.ok((await admin.storage.from(bucketName).download(recoveryPath)).error, "recovered orphan object must be absent");

  // Storage rejects unsupported MIME uploads rather than silently storing them.
  const invalidPath = pathFor(recoveryCapsule);
  const invalidUpload = await admin.storage.from(bucketName).upload(invalidPath, Buffer.from("not an image"), {
    contentType: "text/plain", upsert: false
  });
  assert.ok(invalidUpload.error, "bucket must reject unsupported MIME types");

  console.log(JSON.stringify({
    result: "time_capsule_storage_http_e2e_ok",
    checks: [
      "binary_upload_and_exact_signed_download",
      "anonymous_private_download_and_listing_denied",
      "signed_url_expiry_enforced",
      "individual_delete_and_absence_confirmation",
      "complete_capsule_delete_and_all_objects_removed",
      "upload_metadata_failure_recovery_after_worker_crash",
      "lease_expiry_retry_and_stale_token_rejected",
      "public_release_requires_consent_and_due_time",
      "publication_revocation_withdraws_public_projection",
      "signed_url_invalidation_by_object_deletion",
      "unsupported_mime_upload_rejected"
    ]
  }));
}

try {
  await main();
} finally {
  if (userId) {
    for (const path of objectPaths) {
      try { await admin.storage.from(bucketName).remove([path]); } catch {}
    }
    try { await admin.from("time_capsule_media").delete().eq("owner_id", userId); } catch {}
    try { await admin.from("time_capsule_media_storage_cleanup").delete().eq("owner_id", userId); } catch {}
    try { await admin.from("time_capsules").delete().eq("owner_id", userId); } catch {}
    try { await admin.from("memorial_publications").delete().eq("owner_id", userId); } catch {}
    if (memorialId) try { await admin.from("memorials").delete().eq("id", memorialId); } catch {}
    if (orderId) try { await admin.from("orders").delete().eq("id", orderId); } catch {}
    try { await admin.auth.admin.deleteUser(userId); } catch {}
  }
}
