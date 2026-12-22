import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("public memorial gallery opens an accessible lightbox and supports keyboard navigation", () => {
  const page = readFileSync("src/app/m/[slug]/page.tsx", "utf8");
  const gallery = readFileSync("src/components/memorials/PublicMemorialGallery.tsx", "utf8");
  assert.match(page, /<PublicMemorialGallery photos=\{photos\} memorialName=\{memorial\.full_name\} isPet=\{memorial\.category === "pet"\} \/>/);
  assert.match(gallery, /role="dialog" aria-modal="true"/);
  assert.match(gallery, /aria-label="Cerrar galería"/);
  assert.match(gallery, /aria-label="Fotografía anterior"/);
  assert.match(gallery, /aria-label="Fotografía siguiente"/);
  assert.match(gallery, /event\.key === "Escape"/);
  assert.match(gallery, /event\.key === "ArrowLeft"/);
  assert.match(gallery, /event\.key === "ArrowRight"/);
  assert.match(gallery, /aria-live="polite"/);
  assert.match(gallery, /setActiveIndex\(index\)/);
  assert.match(gallery, /% photos\.length/);
  assert.doesNotMatch(page, /photos\.map\(\(photo,index\) => <figure/);
});


test("public story page renders purpose labels and only consented life status", () => {
 const page=readFileSync("src/app/m/[slug]/page.tsx","utf8"); const migration=readFileSync("supabase/migrations/057_public_story_purpose_projection.sql","utf8"); const consent=readFileSync("supabase/migrations/058_explicit_life_status_publication_consent.sql","utf8");
 assert.match(page,/publicPurposeLabel\(memorial\.story_purpose\)/); assert.match(page,/memorial\.story_purpose === "memorial"/); assert.match(page,/memorial\.story_purpose === "legacy"/); assert.match(page,/memorial\.life_status &&/); assert.match(migration,/m\.story_purpose/); assert.match(migration,/security_invoker=true, security_barrier=true/); assert.match(migration,/m\.is_public=true and m\.is_preview_draft=false/); assert.match(consent,/p\.show_life_status and p\.life_status_consent_version/);
});
