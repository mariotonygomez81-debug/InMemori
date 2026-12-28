import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const sql = readFileSync(join(process.cwd(), "supabase/migrations/042_private_memorial_audio_tracks.sql"), "utf8").toLowerCase();

test("private audio catalog enforces immutable identity, bounded formats and private bucket", () => {
  for (const term of [
    "create table public.memorial_audio_tracks",
    "byte_size between 1 and 52428800",
    "content_sha256 ~ '^[0-9a-f]{64}$'",
    "storage_path text not null unique",
    "attempt_id uuid not null unique",
    "create unique index memorial_audio_one_selected_per_memorial_uidx",
    "create unique index memorial_audio_one_pending_per_memorial_uidx",
    "memorial_audio_track_identity_immutable",
    "memorial_audio_track_tombstone_immutable",
    "values('memorial-audio','memorial-audio',false,52428800",
    "as restrictive for all to anon,authenticated",
  ]) assert.ok(sql.includes(term), term);
  assert.match(sql, /storage_path ~ \('\^'\|\|owner_id::text\|\|'.*attempt_id::text/);
});

test("reservation derives a fresh opaque path server-side and verifies paid video eligibility", () => {
  const start = sql.indexOf("create or replace function public.reserve_memorial_audio_track");
  const end = sql.indexOf("create or replace function public.finalize_memorial_audio_track", start);
  const body = sql.slice(start, end);
  for (const term of [
    "auth.role(),'')<>'service_role'",
    "is_preview_draft=true and is_public=false",
    "o.mp_provider_status is distinct from 'approved'",
    "p.slug not in ('homenaje','legado')",
    "p.includes_ai_video is distinct from true",
    "attempt_uuid:=gen_random_uuid()",
    "attempt_uuid::text||'.'||ext",
    "p_byte_size is null or p_byte_size not between 1 and 52428800",
  ]) assert.ok(body.includes(term), term);
  assert.doesNotMatch(body, /p_storage_path|p_storage_url|p_bucket/);
});

test("cleanup retains tombstones and reconciles late Storage writes under fenced leases", () => {
  const claim = sql.slice(sql.indexOf("create or replace function public.claim_memorial_audio_storage_cleanup"), sql.indexOf("create or replace function public.complete_memorial_audio_storage_cleanup"));
  const complete = sql.slice(sql.indexOf("create or replace function public.complete_memorial_audio_storage_cleanup"), sql.indexOf("create or replace function public.release_memorial_audio_storage_cleanup"));
  assert.match(claim, /for update of q skip locked/);
  assert.match(claim, /lease_token=gen_random_uuid\(\)/);
  assert.match(claim, /not exists\(select 1 from public.render_jobs/);
  assert.match(complete, /next_attempt_at=clock_timestamp\(\)\+interval '15 minutes'/);
  assert.match(complete, /last_delete_confirmed_at=clock_timestamp\(\)/);
  assert.match(sql, /create trigger memorial_audio_cleanup_journal_guard/);
  assert.match(sql, /memorial_audio_cleanup_identity_immutable/);
  assert.doesNotMatch(complete, /delete from public\.memorial_audio_(tracks|storage_cleanup)/);
});

test("retirement cannot race an active render and tombstones cannot be deleted", () => {
  const retire = sql.slice(sql.indexOf("create or replace function public.request_delete_memorial_audio_track"), sql.indexOf("create or replace function public.claim_memorial_audio_storage_cleanup"));
  assert.match(retire, /music_track_id=p_track_id and status in \('pending','processing'\)/);
  assert.match(retire, /set is_selected=false,status='deleting'/);
  assert.match(sql, /if tg_op='delete' then raise exception 'memorial_audio_track_tombstone_required'/);
});

test("render enqueue accepts legacy options and binds custom track by UUID, owner and memorial", () => {
  const enqueue = sql.slice(sql.indexOf("create or replace function public.enqueue_memorial_render_with_audio"));
  assert.match(enqueue, /'none','default_instrumental','memorial_track'/);
  assert.match(enqueue, /music_track_id/);
  assert.match(enqueue, /id=track_id and memorial_id=p_memorial_id and owner_id=p_user_id/);
  assert.match(enqueue, /status='ready' and is_selected/);
  assert.match(enqueue, /music_track_id=track_id/);
  assert.match(sql, /create trigger render_job_memorial_audio_track_guard/);
  assert.match(sql, /render_audio_track_memorial_mismatch/);
  assert.match(sql, /render_audio_track_owner_mismatch/);
  assert.match(enqueue, /grant execute on function public\.enqueue_memorial_render_with_audio\(uuid,uuid,jsonb\) to service_role/);
  assert.doesNotMatch(enqueue, /grant execute .* to authenticated/);
});
