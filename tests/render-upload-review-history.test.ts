import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
const read=(path:string)=>readFileSync(join(process.cwd(),path),"utf8");

test("review history RPC is superadmin-only, append-only, keyset-paginated and excludes private storage fields",()=>{
 const sql=read("supabase/migrations/053_render_storage_upload_review_history.sql");
 assert.match(sql,/list_render_storage_upload_review_events/);
 assert.match(sql,/access_level='superadmin'/);
 assert.match(sql,/revoked_at is null/);
 assert.match(sql,/\(e\.created_at,e\.id\)<\(p_after_created_at,p_after_event_id\)/);
 assert.match(sql,/order by e\.created_at desc,e\.id desc/);
 assert.match(sql,/original_sha256/);assert.match(sql,/observed_sha256/);
 assert.match(sql,/actor_id/);assert.match(sql,/previous_status/);assert.match(sql,/next_status/);
 assert.match(sql,/reason_code/);assert.match(sql,/review_version/);
 assert.doesNotMatch(sql,/storage_path|origin_claim_token/);
 assert.match(sql,/grant execute on function public\.list_render_storage_upload_review_events/);
});
test("review history API rechecks superadmin server-side and uses bounded no-store keyset reads",()=>{
 const api=read("src/app/api/admin/render-upload-review-history/route.ts");
 assert.match(api,/access_level!=="superadmin"/);assert.match(api,/list_render_storage_upload_review_events/);
 assert.match(api,/afterCreatedAt/);assert.match(api,/afterEventId/);assert.match(api,/no-store/);
 assert.doesNotMatch(api,/storage_path|origin_claim_token|storage\.from\(|\.remove\(/);
});
test("review history UI displays immutable event details without Storage paths or tokens",()=>{
 const ui=read("src/components/admin/RenderUploadReviewHistory.tsx");
 for(const field of ["actor_id","action","previous_status","next_status","reason_code","review_version","created_at","original_sha256","original_byte_size","observed_sha256","observed_byte_size"])assert.ok(ui.includes(field),field);
 assert.match(ui,/afterCreatedAt/);assert.match(ui,/afterEventId/);
 assert.doesNotMatch(ui,/storage_path|origin_claim_token|storage\.from\(|\.upload\(|\.remove\(/);
});
