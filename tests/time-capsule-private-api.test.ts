import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";

const encryption=readFileSync("src/lib/time-capsule-private.ts","utf8");
const recipients=readFileSync("src/app/api/time-capsules/[purchaseId]/recipients/route.ts","utf8");
const attachments=readFileSync("src/app/api/time-capsules/[purchaseId]/attachments/route.ts","utf8");
const migration=readFileSync("supabase/migrations/20270101050000_time_capsule_private_recipient_media.sql","utf8");

test("recipient destinations use authenticated encryption and keyed fingerprints",()=>{
  assert.match(encryption,/createCipheriv\("aes-256-gcm"/);
  assert.match(encryption,/setAAD/);
  assert.match(encryption,/getAuthTag/);
  assert.match(encryption,/destination-fingerprint/);
  assert.match(recipients,/destination_ciphertext:encrypted\.ciphertext/);
  assert.match(recipients,/destination_fingerprint:encrypted\.fingerprint/);
  assert.match(recipients,/consent_confirmed_at:new Date\(\)\.toISOString\(\)/);
  assert.match(recipients,/channel_ready:false/);
});

test("recipient API is owner scoped, requires paid unexpired purchase and exposes no plaintext destination",()=>{
  assert.match(recipients,/auth\.getUser\(\)/);
  assert.match(recipients,/\.eq\("owner_id",user\.id\)/);
  assert.match(recipients,/purchase\.status!=="paid"/);
  assert.match(recipients,/retention_expires_at/);
  const recipientGet=recipients.split("export async function GET")[1]?.split("export async function POST")[0]??"";
  assert.ok(recipientGet.length>0);
  assert.doesNotMatch(recipientGet,/destination_ciphertext\s*:/);
});

test("attachments are private, bounded, sniffed and hashed before metadata is persisted",()=>{
  assert.match(attachments,/HARD_UPLOAD_LIMIT=100\*1024\*1024/);
  assert.match(attachments,/readRequestBytesLimited\(request,max\)/);
  assert.match(attachments,/sniffTimeCapsuleAttachment/);
  assert.match(attachments,/detected!==contentType/);
  assert.match(attachments,/timeCapsuleAttachmentDigest/);
  assert.match(attachments,/time-capsule-private/);
  assert.match(attachments,/createSignedUrl\(item\.storage_path,60\)/);
  assert.match(attachments,/purchase\.status!=="paid"/);
  assert.match(attachments,/reconcileFailedAttachmentRegistration/);
  assert.match(attachments,/time_capsule_delivery_storage_cleanup/);
  assert.match(attachments,/uploadedPath/);
});

test("delivery jobs stay blocked until an official adapter is explicitly enabled",()=>{
  assert.match(migration,/channel_ready boolean not null default false/);
  assert.match(migration,/r\.channel_ready=true/);
  assert.match(migration,/grant execute on function public\.claim_due_time_capsule_delivery_jobs/);
  assert.match(migration,/TIME_CAPSULE_PURCHASE_NOT_ACTIVE/);
  assert.match(migration,/TIME_CAPSULE_CHANNEL_NOT_VERIFIED/);
  assert.match(migration,/TIME_CAPSULE_ATTACHMENT_LIMIT_EXCEEDED/);
  assert.match(migration,/tg_op='UPDATE' and new\.status='cancelled'/);
  assert.match(migration,/new\.purchase_id=old\.purchase_id/);
  assert.match(migration,/new\.recipient_id=old\.recipient_id/);
});

test("attachment deletion persists a cleanup tombstone before metadata or Storage changes",()=>{
  const deletion=attachments.split("export async function DELETE")[1]??"";
  assert.ok(deletion.length>0);
  const queue=deletion.indexOf('from("time_capsule_delivery_storage_cleanup")');
  const metadataDelete=deletion.indexOf('from("time_capsule_delivery_attachments").delete()');
  const storageRemove=deletion.indexOf('storage.from("time-capsule-private").remove([item.storage_path])');
  assert.ok(queue>=0,"deletion creates a durable cleanup tombstone");
  assert.ok(metadataDelete>queue,"metadata deletion follows durable cleanup registration");
  assert.ok(storageRemove>metadataDelete,"Storage deletion follows metadata removal");
  assert.match(deletion,/cleanup_pending:true/);
  assert.match(deletion,/\.eq\("status","pending"\)/);
});
