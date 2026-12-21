import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

test("admin YouTube retry is server-only, authorized, state-limited and audited", () => {
  const sql = read("supabase/migrations/046_admin_youtube_upload_retry.sql");
  assert.match(sql, /create or replace function public\.admin_retry_youtube_upload/);
  assert.match(sql, /access_level = 'admin' and scope = 'operations'/);
  const unified = read("supabase/migrations/054_unified_account_types_and_partner_relationships.sql");
  assert.match(unified,/access_level = 'admin' and scope = 'global'/);
  assert.match(unified,/pg_get_functiondef/);
  assert.match(sql, /youtube_upload_status <> 'error'/);
  assert.match(sql, /generated_video_storage_path is null/);
  assert.match(sql, /youtube_upload_status = 'retry'/);
  assert.match(sql, /youtube_upload_attempts = 0/);
  assert.match(sql, /youtube_video_id is not null/);
  assert.match(sql, /youtube\.upload\.retry_requested/);
  assert.match(sql, /to service_role/);
  assert.match(sql, /from public, anon, authenticated/);
});

test("admin YouTube API exposes only safe metadata and uses an audited retry RPC", () => {
  const api = read("src/app/api/admin/videos/route.ts");
  assert.match(api, /getAdminContext\(\)/);
  assert.match(api, /generated_video_storage_path/);
  assert.match(api, /safeError/);
  assert.match(api, /admin_retry_youtube_upload/);
  assert.match(api, /readJsonBodyLimited/);
  assert.doesNotMatch(api, /SUPABASE_SERVICE_ROLE_KEY|YOUTUBE_REFRESH_TOKEN|storage\.from/);
});

test("admin YouTube panel shows private status, errors and retry without rendering again", () => {
  const panel = read("src/components/admin/YoutubeVideoManagementPanel.tsx");
  const consoleUi = read("src/components/admin/AdminConsole.tsx");
  assert.match(panel, /Videos privados de YouTube/);
  assert.match(panel, /Requiere intervención/);
  assert.match(panel, /Reintentar subida/);
  assert.match(panel, /no se genera un render nuevo/);
  assert.match(panel, /solo para el propietario del canal/);
  assert.match(consoleUi, /Videos YouTube/);
  assert.match(consoleUi, /YoutubeVideoManagementPanel/);
});

test("YouTube worker keeps resumable private upload and marker reconciliation", () => {
  const worker = read("workers/youtube_upload_worker.py");
  assert.match(worker, /resumable=True/);
  assert.match(worker, /privacyStatus[\s\S]*private/);
  assert.match(worker, /find_existing_video/);
  assert.match(worker, /complete_youtube_upload/);
  assert.doesNotMatch(worker, /videos\(\)\.update/);
});
