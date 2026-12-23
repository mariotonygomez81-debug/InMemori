import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const migration = read("supabase/migrations/060_reversible_free_draft_archive.sql");
const route = read("src/app/api/memorials/[id]/archive/route.ts");
const collection = read("src/components/dashboard/StoryCollection.tsx");
const dashboard = read("src/app/dashboard/page.tsx");
const editorPage = read("src/app/dashboard/memorials/[id]/page.tsx");
const previewPage = read("src/app/dashboard/memorials/[id]/preview/page.tsx");
const editRoute = read("src/app/api/memorials/[id]/route.ts");
const matrix = read("docs/API_SECURITY_MATRIX_HITO_036.md");

test("Hito 153 archives only the owner's free private draft and restores it transactionally", () => {
 assert.match(migration,/add column if not exists archived_at timestamptz/i);
 assert.match(migration,/function public\.archive_free_memorial_draft/i);
 assert.match(migration,/function public\.restore_free_memorial_draft/i);
 assert.match(migration,/auth\.role\(\).*service_role/s);
 assert.match(migration,/is_preview_draft is distinct from true/i);
 assert.match(migration,/is_public is distinct from false/i);
 assert.match(migration,/order_id is not null/i);
 assert.match(migration,/for update/i);
 assert.match(migration,/guard_free_memorial_draft_archive_state/i);
 assert.match(migration,/published_at is not null/i);
 assert.match(migration,/revoke all on function public\.archive_free_memorial_draft/i);
 assert.match(migration,/grant execute on function public\.restore_free_memorial_draft.*service_role/i);
 assert.match(route,/auth\.getUser\(\)/);
 assert.match(route,/p_owner_id: user\.id/);
 assert.match(route,/readJsonBodyLimited\(request, 2048\)/);
 assert.match(route,/DRAFT_NOT_ARCHIVABLE/);
 assert.match(route,/DRAFT_NOT_RESTORABLE/);
});

test("Hito 153 exposes archive and restore only for free private drafts in the owner library", () => {
 assert.match(dashboard,/archived_at/);
 assert.match(collection,/archived_at: string \| null/);
 assert.match(collection,/filter === "archived"/);
 assert.match(collection,/Recuperar borrador/);
 assert.match(collection,/Archivar borrador/);
 assert.match(collection,/!story\.order_id/);
 assert.match(collection,/\/api\/memorials\/\$\{story\.id\}\/archive/);
 assert.match(collection,/router\.refresh\(\)/);
 assert.match(editorPage,/\.is\("archived_at", null\)/);
 assert.match(previewPage,/\.is\("archived_at", null\)/);
 assert.match(editRoute,/archived_at/);
 assert.match(matrix,/\/api\/memorials\/\[id\]\/archive/);
});
