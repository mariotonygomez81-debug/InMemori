import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
test("audio enqueue RPC validates and persists per-job options for service role only", () => {
 const sql=readFileSync(join(process.cwd(),"supabase/migrations/041_render_audio_options.sql"),"utf8").toLowerCase();
 for (const term of ["jsonb_object_keys(p_audio_options)","es-ar-elenaneural","es-ar-tomasneural","include_narration","music_track","enqueue_memorial_render(p_memorial_id, p_user_id)","to service_role"]) assert.ok(sql.includes(term),term);
 assert.match(sql,/where id = job_row\.id and status = 'pending'/);
 assert.doesNotMatch(sql,/grant execute .* to authenticated/);
});
