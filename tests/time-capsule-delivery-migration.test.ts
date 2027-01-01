import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";

const migration = readFileSync("supabase/migrations/20270101030000_paid_time_capsule_delivery.sql", "utf8");

test("paid capsule delivery catalog snapshots price and retention instead of hardcoding a client price", () => {
  assert.match(migration, /time_capsule_delivery_catalog/);
  assert.match(migration, /price_ars integer not null check \(price_ars > 0\)/);
  assert.match(migration, /retention_days integer not null/);
  assert.match(migration, /time_capsule_delivery_purchases/);
  assert.match(migration, /amount_ars integer not null/);
  assert.match(migration, /checkout_idempotency_key uuid not null/);
});

test("recipient destinations are stored as ciphertext with consent and fingerprint metadata", () => {
  assert.match(migration, /destination_ciphertext bytea not null/);
  assert.match(migration, /destination_fingerprint text not null/);
  assert.match(migration, /consent_confirmed_at timestamptz not null/);
  assert.doesNotMatch(migration, /destination_email text|phone_number text|instagram_handle text|facebook_url text/i);
});

test("attachments are private, bounded by catalog policy, and integrity-addressable", () => {
  assert.match(migration, /time-capsule-private','time-capsule-private',false/);
  assert.match(migration, /storage_path text not null unique/);
  assert.match(migration, /byte_size bigint not null/);
  assert.match(migration, /sha256 text not null/);
});

test("delivery jobs have durable scheduling, idempotency, lease recovery and distinct sent/delivered states", () => {
  assert.match(migration, /scheduled_at timestamptz not null/);
  assert.match(migration, /timezone text not null/);
  assert.match(migration, /idempotency_key text not null unique/);
  assert.match(migration, /for update of j skip locked/);
  assert.match(migration, /lease_until/);
  assert.match(migration, /'sent','delivered','failed'/);
  assert.match(migration, /complete_time_capsule_delivery_job/);
});

test("all private delivery tables are closed to client roles and worker RPCs are service-role only", () => {
  for (const table of [
    "time_capsule_delivery_catalog", "time_capsule_delivery_purchases",
    "time_capsule_delivery_recipients", "time_capsule_delivery_attachments",
    "time_capsule_delivery_jobs", "time_capsule_delivery_storage_cleanup"
  ]) {
    assert.match(migration, new RegExp("alter table public\\." + table + " enable row level security"));
    assert.match(migration, new RegExp("revoke all on public\\." + table + " from public, anon, authenticated"));
  }
  assert.match(migration, /grant execute on function public\.claim_due_time_capsule_delivery_jobs\(integer\) to service_role/);
  assert.match(migration, /grant execute on function public\.complete_time_capsule_delivery_job\(uuid,uuid,text,text,text,integer\) to service_role/);
});

const privateMedia = readFileSync("supabase/migrations/20270101050000_time_capsule_private_recipient_media.sql", "utf8");

test("private delivery worker rejects null and out-of-range batch limits", () => {
  assert.match(privateMedia, /if p_limit is null or p_limit < 1 or p_limit > 100 then raise exception 'TIME_CAPSULE_DELIVERY_BATCH_INVALID'/);
});

const retention = readFileSync("supabase/migrations/20270101060000_time_capsule_delivery_retention_cleanup.sql", "utf8");

test("expired capsule retention revokes pending delivery and leases private object deletion", () => {
  assert.match(retention, /claim_expired_time_capsule_attachment_cleanup/);
  assert.match(retention, /retention_expires_at<=pg_catalog\.now\(\)/);
  assert.match(retention, /if p_limit is null or p_limit < 1 or p_limit > 500 then raise exception 'TIME_CAPSULE_CLEANUP_BATCH_INVALID'/);
  assert.match(retention, /status='cancelled'/);
  assert.match(retention, /delete from public\.time_capsule_delivery_recipients/);
  assert.match(retention, /for update skip locked/);
  assert.match(retention, /lease_token=pg_catalog\.gen_random_uuid\(\)/);
  assert.match(retention, /complete_expired_time_capsule_attachment_cleanup/);
  assert.match(retention, /release_expired_time_capsule_attachment_cleanup/);
  assert.match(retention, /grant execute on function public\.claim_expired_time_capsule_attachment_cleanup\(integer\) to service_role/);
  assert.match(retention, /revoke all on function public\.claim_expired_time_capsule_attachment_cleanup\(integer\) from public,anon,authenticated/);
});
