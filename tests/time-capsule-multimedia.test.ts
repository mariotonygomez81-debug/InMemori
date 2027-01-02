import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";

test("time capsule multimedia migration provisions a private owner-scoped media table and bucket", () => {
  const migration = readFileSync("supabase/migrations/20270102010000_time_capsule_multimedia.sql", "utf8");
  assert.match(migration, /create table if not exists public\.time_capsule_media/);
  assert.match(migration, /references public\.time_capsules\(id\) on delete cascade/);
  assert.match(migration, /references public\.memorials\(id\) on delete cascade/);
  assert.match(migration, /enable row level security/);
  assert.match(migration, /revoke all on public\.time_capsule_media from public,anon,authenticated/);
  assert.match(migration, /'audio\/mpeg','audio\/mp4','audio\/wav','audio\/ogg'/);
  assert.match(migration, /'application\/pdf'/);
  assert.match(migration, /'time-capsule-media','time-capsule-media',false,104857600/);
  assert.match(migration, /No browser-role Storage policy is created/);
  assert.doesNotMatch(migration, /create policy time_capsule_media_no_client_access/);
});

test("capsule multimedia API checks ownership and locked state before upload or signed read", () => {
  const api = readFileSync("src/app/api/memorials/[id]/time-capsules/[capsuleId]/attachments/route.ts", "utf8");
  assert.match(api, /auth\.getUser\(\)/);
  assert.match(api, /eq\("user_id", user\.id\)/);
  assert.match(api, /eq\("owner_id", user\.id\)/);
  assert.match(api, /capsule\.release_status !== "locked"/);
  assert.match(api, /Date\.parse\(capsule\.unlock_date\) <= Date\.now\(\)/);
  assert.match(api, /createSignedUrl\(item\.storage_path, 60\)/);
  assert.match(api, /readRequestBytesLimited\(request, MAX_BYTES\)/);
  assert.match(api, /detected !== contentType/);
  assert.match(api, /createHash\("sha256"\)/);
  assert.match(api, /MAX_BYTES = 100 \* 1024 \* 1024/);
  assert.match(api, /"audio\/mpeg"/);
  assert.match(api, /"application\/pdf"/);
});

test("multimedia upload never exposes the private storage path in its response", () => {
  const api = readFileSync("src/app/api/memorials/[id]/time-capsules/[capsuleId]/attachments/route.ts", "utf8");
  assert.match(api, /return json\(\{ attachment: data \}, 201\)/);
  assert.match(api, /url: signed\.signedUrl, expires_in_seconds: 60/);
  assert.doesNotMatch(api, /return json\(\{[^}]*storage_path/);
});

test("capsule manager exposes multimedia upload and renders supported media types", () => {
  const manager = readFileSync("src/components/memorials/MemorialTimeCapsulesManager.tsx", "utf8");
  const media = readFileSync("src/components/memorials/TimeCapsuleMedia.tsx", "utf8");
  assert.match(manager, /import TimeCapsuleMedia from "\.\/TimeCapsuleMedia"/);
  assert.match(manager, /<TimeCapsuleMedia memorialId=\{memorialId\} capsuleId=\{capsule\.id\}/);
  assert.match(media, /type="file"/);
  assert.match(media, /<img /);
  assert.match(media, /<video controls/);
  assert.match(media, /<audio controls/);
  assert.match(media, /application\/pdf/);
  assert.match(media, /100 \* 1024 \* 1024/);
});

test("multimedia uploads enforce aggregate quotas and middleware body-size exception", () => {
  const api = readFileSync("src/app/api/memorials/[id]/time-capsules/[capsuleId]/attachments/route.ts", "utf8");
  const middleware = readFileSync("middleware.ts", "utf8");
  assert.match(api, /MAX_ATTACHMENTS = 20/);
  assert.match(api, /MAX_TOTAL_BYTES = 250 \* 1024 \* 1024/);
  assert.match(api, /ownerContext\(id, capsuleId, true\)/);
  assert.match(middleware, /isTimeCapsuleMediaUpload/);
  assert.match(middleware, /100 \* 1024 \* 1024 : isMemorialAudioUpload/);
});


test("owners can delete only their own locked-capsule media and Storage failure is retryable", () => {
  const api = readFileSync("src/app/api/memorials/[id]/time-capsules/[capsuleId]/attachments/route.ts", "utf8");
  const deletion = api.split("export async function DELETE")[1] ?? "";
  assert.ok(deletion.length > 0);
  assert.match(deletion, /ownerContext\(id, capsuleId\)/);
  assert.match(deletion, /eq\("owner_id", ctx\.user\.id\)/);
  assert.match(deletion, /storage\.from\("time-capsule-media"\)\.remove\(\[item\.storage_path\]\)/);
  assert.ok(deletion.indexOf('storage.from("time-capsule-media").remove([item.storage_path])') < deletion.indexOf('from("time_capsule_media").delete()'));
  assert.match(deletion, /if \(storageError\) return json\(\{ error:/);
  const media = readFileSync("src/components/memorials/TimeCapsuleMedia.tsx", "utf8");
  assert.match(media, /method: "DELETE"/);
  assert.match(media, /attachmentId: item\.id/);
  assert.match(media, /Eliminar/);
  assert.match(media, /setItems\(current => current\.filter/);
});


test("deleting a capsule removes its private Storage objects before cascading media metadata", () => {
  const api = readFileSync("src/app/api/memorials/[id]/time-capsules/route.ts", "utf8");
  const deletion = api.split("export async function DELETE")[1] ?? "";
  assert.ok(deletion.length > 0);
  const mediaLookup = deletion.indexOf('from("time_capsule_media")');
  const storageRemoval = deletion.indexOf('storage.from("time-capsule-media").remove(paths)');
  const capsuleDelete = deletion.indexOf('rpc("delete_time_capsule_secure"');
  assert.ok(mediaLookup >= 0 && storageRemoval > mediaLookup && capsuleDelete > storageRemoval);
  assert.match(deletion, /if\(storageError\) return json/);
});
