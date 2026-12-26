import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
const read=(path:string)=>readFileSync(join(process.cwd(),path),"utf8");

test("render MP4 review API is global-scope admin-only, server-authorized and CSRF protected",()=>{
  const api=read("src/app/api/admin/render-upload-reviews/route.ts");
  assert.equal((api.match(/context\.access\.scope !== "global"/g)||[]).length,2);
  assert.match(api,/getAdminContext\(\)/);
  assert.match(api,/isCrossSiteMutation\(request\)/);
  assert.match(api,/readJsonBodyLimited\(request, 4096\)/);
  assert.match(api,/list_render_storage_upload_reviews/);
  assert.match(api,/resolve_render_storage_upload_review/);
  assert.match(api,/expectedVersion/);
  assert.match(api,/requestId/);
  assert.match(api,/Cache-Control/);
  assert.doesNotMatch(api,/storage_path|origin_claim_token|service_role/i);
});

test("manual review migration records immutable evidence and append-only human decisions",()=>{
  const sql=read("supabase/migrations/052_render_storage_upload_manual_review.sql");
  assert.match(sql,/reconciliation_last_outcome/);
  assert.match(sql,/create table public\.render_storage_upload_review_events/);
  assert.match(sql,/before update or delete on public\.render_storage_upload_review_events/);
  assert.match(sql,/RENDER_UPLOAD_REVIEW_AUDIT_APPEND_ONLY/);
  assert.ok(sql.includes("v_next_version:=v_intent.review_version+1"));
  assert.match(sql,/unique\(review_id,request_id\)/);
  assert.match(sql,/for update/);
  assert.match(sql,/RENDER_UPLOAD_REVIEW_STALE_VERSION/);
  assert.match(sql,/RENDER_UPLOAD_REVIEW_SUPERADMIN_REQUIRED/);
  assert.match(sql,/RENDER_UPLOAD_REVIEW_ABSENCE_UNPROVEN/);
  assert.ok(sql.includes("grant execute on function public.list_render_storage_upload_reviews(uuid,text,integer,timestamptz,uuid) to service_role"));
  assert.ok(sql.includes("grant execute on function public.resolve_render_storage_upload_review(uuid,uuid,integer,uuid,text,text) to service_role"));
  assert.doesNotMatch(sql,/storage\.objects|\.remove\(|\.delete\(/i);
});

test("manual review queue exposes evidence but never Storage paths or claim tokens",()=>{
  const sql=read("supabase/migrations/052_render_storage_upload_manual_review.sql");
  const list=sql.slice(sql.indexOf("create or replace function public.list_render_storage_upload_reviews"),sql.indexOf("create or replace function public.resolve_render_storage_upload_review"));
  assert.match(list,/original_sha256|i\.sha256/);
  assert.match(list,/observed_sha256/);
  assert.match(list,/original_byte_size|i\.byte_size/);
  assert.match(list,/review_status=p_status/);
  assert.match(list,/created_at desc,i\.review_id desc/);
  const returnedShape=list.slice(list.indexOf("returns table"),list.indexOf("language plpgsql"));
  const returnedColumns=list.slice(list.indexOf("select i.review_id"),list.indexOf("from public.render_storage_upload_intents"));
  assert.doesNotMatch(returnedShape+returnedColumns,/storage_path|origin_claim_token|memorial_id/);
});

test("manual review UI is mounted only for global-scope administrators and offers human-only dispositions",()=>{
  const consoleUi=read("src/components/admin/AdminConsole.tsx");
  const panel=read("src/components/admin/RenderUploadReviewPanel.tsx");
  assert.ok(consoleUi.includes('["render-review","Revisión MP4"]'));
  assert.ok(consoleUi.includes('tab==="render-review"&&accessScope==="global"'));
  assert.match(consoleUi,/RenderUploadReviewPanel/);
  assert.match(panel,/Revisión de MP4 privados/);
  assert.match(panel,/acknowledge_preserve_evidence/);
  assert.match(panel,/confirm_absent/);
  assert.match(panel,/escalate/);
  assert.match(panel,/expectedVersion/);
  assert.match(panel,/crypto\.randomUUID\(\)/);
  assert.match(panel,/pendingRequests=useRef/);
  assert.match(panel,/Cargar más revisiones/);
  assert.doesNotMatch(panel,/storage_path|origin_claim_token|storage\.from\(|\.upload\(|\.remove\(/);
});

test("PostgreSQL integration suite covers authorization, keyset pages, concurrent reviewers, idempotency and immutable audit",()=>{
  const pg=read("workers/tests/test_postgres_queue_integration.py");
  for(const name of [
    "test_render_review_queue_is_global_admin_only_and_hides_storage_paths_and_tokens",
    "test_render_review_queue_keyset_pagination_has_no_duplicate_items",
    "test_render_review_resolution_is_idempotent_and_preserves_evidence",
    "test_render_review_confirm_absent_requires_five_absent_observations",
    "test_two_reviewers_cannot_resolve_the_same_version_concurrently",
    "test_render_review_events_are_append_only",
    "test_render_review_resolution_rejects_revoked_global_admin",
    "test_render_review_lease_fencing_and_optimistic_version_reject_stale_reviewer",
    "test_render_review_never_lists_or_resolves_a_now_referenced_output_path"
  ]) assert.ok(pg.includes(name),name);
  assert.match(pg,/range\(43, 49\)/);
  assert.match(pg,/range\(50, 55\)/);
  assert.match(pg,/prefixes/);
});
