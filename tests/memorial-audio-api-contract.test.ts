import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const route = readFileSync(join(process.cwd(), "src/app/api/memorials/[id]/audio/route.ts"), "utf8");
const handlers = readFileSync(join(process.cwd(), "src/app/api/memorials/[id]/audio/handlers.ts"), "utf8");
const middleware = readFileSync(join(process.cwd(), "middleware.ts"), "utf8");
const migration = readFileSync(join(process.cwd(), "supabase/migrations/042_private_memorial_audio_tracks.sql"), "utf8");
const feature = readFileSync(join(process.cwd(), "src/lib/memorial-audio-feature.ts"), "utf8");

test("private audio API exposes only GET, POST and DELETE on the memorial-scoped route", () => {
  for (const method of ["GET", "POST", "DELETE"]) assert.match(route, new RegExp(`export async function ${method}\\(`));
  assert.doesNotMatch(route, /export async function (PUT|PATCH)\(/);
  assert.match(handlers, /uuidSchema\.safeParse\(params\.id\)/);
});

test("all methods require a cookie-authenticated user and strict memorial ownership/payment/plan checks", () => {
  assert.match(handlers, /userClient\.auth\.getUser\(\)/);
  assert.match(handlers, /\.eq\("user_id", user\.id\)/);
  assert.match(handlers, /memorial\.is_preview_draft !== true/);
  assert.match(handlers, /memorial\.is_public !== false/);
  assert.match(handlers, /isPaidOrder\(/);
  assert.match(handlers, /planIncludesVideo\(plan\.slug\)/);
  assert.match(handlers, /Number\(planRow\.max_photos\) !== plan\.maxPhotos/);
  assert.ok(handlers.includes("deps.isCrossSiteMutation(request)"));
});

test("POST strictly bounds one multipart file and validates actual bytes before reservation", () => {
  assert.match(handlers, /MAX_MULTIPART_BODY_BYTES = MEMORIAL_AUDIO_MAX_BYTES \+ MAX_MULTIPART_OVERHEAD_BYTES/);
  assert.match(handlers, /readRequestBytesLimited\(request, MAX_MULTIPART_BODY_BYTES\)/);
  assert.match(handlers, /entries\.length !== 1/);
  assert.match(handlers, /validateMemorialAudioFile\(/);
  assert.ok(handlers.indexOf("validateMemorialAudioFile(") < handlers.indexOf('rpc("reserve_memorial_audio_track"'));
});

test("POST reserves before private Storage upload and never overwrites objects", () => {
  const reserve = handlers.indexOf('rpc("reserve_memorial_audio_track"');
  const upload = handlers.indexOf(".storage.from(BUCKET).upload(");
  const finalize = handlers.indexOf('rpc("finalize_memorial_audio_track"');
  assert.ok(reserve >= 0 && upload > reserve && finalize > upload);
  assert.match(handlers, /upsert: false/);
  assert.match(handlers, /p_content_sha256: validation\.sha256/);
  assert.match(migration, /create or replace function public\.reserve_memorial_audio_track/);
  assert.match(migration, /create or replace function public\.finalize_memorial_audio_track/);
});

test("ambiguous upload/finalization never deletes Storage inline and preserves pending reconciliation", () => {
  assert.match(handlers, /stale-pending/);
  assert.match(handlers, /Do not release or delete an ambiguous object/);
  assert.doesNotMatch(handlers, /\.storage\.from\([^)]*\)\.remove\(/);
  assert.doesNotMatch(handlers, /release_memorial_audio_storage_cleanup/);
  assert.match(migration, /where status='pending' and created_at<=clock_timestamp\(\)-interval '15 minutes'/);
  assert.match(migration, /create or replace function public\.claim_memorial_audio_storage_cleanup/);
});

test("GET and POST responses never expose private object paths or content hashes", () => {
  assert.match(handlers, /select\("id,mime_type,byte_size,is_selected,created_at,ready_at"\)/);
  assert.doesNotMatch(handlers, /select\([^\n]*(storage_path|content_sha256)/);
  assert.doesNotMatch(handlers, /return json\([^\n]*(storage_path|content_sha256)/);
  assert.match(handlers, /private, no-store/);
});

test("DELETE delegates retirement to the ownership-checked RPC and returns no queue/path details", () => {
  assert.match(handlers, /rpc\("request_delete_memorial_audio_track"/);
  assert.match(handlers, /p_track_id: trackIds\[0\]/);
  assert.match(handlers, /p_owner_id: context\.userId/);
  assert.match(handlers, /status: "deleting"/);
  assert.doesNotMatch(route, /\.storage\.from\([^)]*\)\.remove\(/);
  assert.match(migration, /MEMORIAL_AUDIO_TRACK_IN_USE/);
});

test("middleware raises the declared body ceiling only for the exact audio POST route", () => {
  assert.ok(middleware.includes('const isMemorialAudioUpload = /^\\/api\\/memorials\\/[^/]+\\/audio$/.test(pathname) && request.method === "POST";'));
  assert.match(middleware, /50 \* 1024 \* 1024 \+ 256 \* 1024/);
  assert.match(middleware, /: 10 \* 1024 \* 1024/);
});


test("private audio routes fail closed until both explicit operational gates are enabled", () => {
  assert.match(handlers, /isFeatureEnabled: isMemorialAudioFeatureEnabled/);
  assert.match(handlers, /gestión de pistas propias todavía no está habilitada/);
});

test("production route wrappers use the factory with the unchanged closed infrastructure latch", () => {
  assert.match(handlers, /export function createMemorialAudioHandlers\\(deps: MemorialAudioHandlerDeps\\)/);
  assert.match(handlers, /export const productionHandlers = createMemorialAudioHandlers\\(productionDeps\\)/);
  assert.match(handlers, /isFeatureEnabled: isMemorialAudioFeatureEnabled/);
  assert.match(feature, /MEMORIAL_AUDIO_INFRASTRUCTURE_RELEASED = false/);
  assert.match(route, /import \\{ productionHandlers \\} from "\.\\/handlers"/);
  assert.match(route, /export async function (GET|POST|DELETE)\\(/);
  assert.doesNotMatch(route, /export function createMemorialAudioHandlers/);
  assert.doesNotMatch(route, /export type MemorialAudioHandlerDeps/);
});
