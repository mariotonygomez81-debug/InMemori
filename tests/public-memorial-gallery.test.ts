import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("public memorial gallery opens an accessible lightbox and supports keyboard navigation", () => {
  const page = readFileSync("src/app/m/[slug]/page.tsx", "utf8");
  const gallery = readFileSync("src/components/memorials/PublicMemorialGallery.tsx", "utf8");
  assert.match(page, /<PublicMemorialGallery photos=\{photos\} memorialName=\{memorial\.full_name\} \/>/);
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
