import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";

const migration = readFileSync("supabase/migrations/20270102040000_time_capsule_media_storage_cleanup.sql", "utf8");
const upload = readFileSync("src/app/api/memorials/[id]/time-capsules/[capsuleId]/attachments/route.ts", "utf8");
const capsuleApi = readFileSync("src/app/api/memorials/[id]/time-capsules/route.ts", "utf8");
const worker = readFileSync("workers/time_capsule_media_storage_cleanup.py", "utf8");
const workflow = readFileSync(".github/workflows/time-capsule-media-postgres.yml", "utf8");
const queueWorker = readFileSync("workers/queue_worker.py", "utf8");

test("cleanup tombstones are durable, private, bounded and token-fenced", () => {
  assert.match(migration, /create table if not exists public\.time_capsule_media_storage_cleanup/);
  assert.match(migration, /enable row level security/);
  assert.match(migration, /revoke all on public\.time_capsule_media_storage_cleanup from public,anon,authenticated/);
  assert.match(migration, /for update skip locked/);
  assert.match(migration, /lease_until=clock_timestamp\(\)\+interval '5 minutes'/);
  assert.match(migration, /where id=p_cleanup_id and storage_path=p_storage_path and lease_token=p_lease_token/);
  assert.match(migration, /where id=p_cleanup_id and lease_token=p_lease_token/);
  assert.match(migration, /next_attempt_at=clock_timestamp\(\)\+make_interval/);
  assert.match(migration, /clock_timestamp\(\)\+interval '30 minutes'/);
});

test("upload intent is persisted before Storage and reconciled if metadata commits", () => {
  const intent = upload.indexOf('rpc("enqueue_time_capsule_media_storage_cleanup"');
  const storage = upload.indexOf('.upload(path, result.bytes');
  const metadata = upload.indexOf('.from("time_capsule_media").insert');
  const confirm = upload.indexOf('rpc("confirm_time_capsule_media_upload"');
  assert.ok(intent >= 0 && storage > intent && metadata > storage && confirm > metadata);
  assert.match(migration, /delete from public\.time_capsule_media_storage_cleanup c[\s\S]*?using public\.time_capsule_media m/);
  assert.match(migration, /c\.reason='upload_intent' and m\.storage_path=c\.storage_path/);
});

test("individual and whole-capsule deletion persist tombstones before metadata cascade", () => {
  const deletion = upload.split("export async function DELETE")[1] ?? "";
  assert.match(deletion, /enqueue_time_capsule_media_storage_cleanup/);
  assert.ok(deletion.indexOf("enqueue_time_capsule_media_storage_cleanup") < deletion.indexOf('from("time_capsule_media").delete()'));
  const wholeDelete = capsuleApi.split("export async function DELETE")[1] ?? "";
  assert.match(wholeDelete, /p_reason:"capsule_delete"/);
  assert.ok(wholeDelete.indexOf("enqueue_time_capsule_media_storage_cleanup") < wholeDelete.indexOf('rpc("delete_time_capsule_secure"'));
  assert.doesNotMatch(wholeDelete, /storage\.from\("time-capsule-media"\)\.remove/);
});

test("worker confirms exact object absence before token-fenced completion and retries failures", () => {
  assert.match(worker, /bucket\.remove\(\[path\]\)/);
  assert.match(worker, /bucket\.list\(folder, \{"limit": 1000, "search": filename\}\)/);
  assert.match(worker, /complete_time_capsule_media_storage_cleanup/);
  assert.match(worker, /release_time_capsule_media_storage_cleanup/);
  assert.match(worker, /Lease expiry is the fallback recovery path/);
  assert.match(worker, /_PATH\.fullmatch\(path\)/);
});

test("disposable PostgreSQL workflow applies cleanup migration and runs worker recovery tests", () => {
  assert.match(workflow, /20270102040000_time_capsule_media_storage_cleanup\.sql/);
  assert.match(workflow, /python -m unittest discover -s tests\/workers/);
  const integration = readFileSync("tests/postgres/time-capsule-media-integration.sql", "utf8");
  assert.match(integration, /STALE_CLEANUP_TOKEN_WAS_ACCEPTED/);
  assert.match(integration, /CURRENT_CLEANUP_TOKEN_NOT_ACCEPTED/);
  assert.match(integration, /COMMITTED_UPLOAD_INTENT_WAS_NOT_RECONCILED/);
});
