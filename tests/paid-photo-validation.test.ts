import test from "node:test";
import assert from "node:assert/strict";
import { paidPhotoExtension, paidPhotoPlanLimit, validPaidPhotoHeader, PAID_PHOTO_MAX_BYTES } from "../src/lib/paid-photo-validation";
import { readFileSync } from "node:fs";

test("paid gallery plan quotas are exact and cannot be overridden by a client-supplied number", () => {
  assert.equal(paidPhotoPlanLimit("esencial",15),15);
  assert.equal(paidPhotoPlanLimit("homenaje",30),30);
  assert.equal(paidPhotoPlanLimit("legado",60),60);
  assert.equal(paidPhotoPlanLimit("esencial",60),null);
  assert.equal(paidPhotoPlanLimit("free",3),null);
});

test("only supported image MIME values map to safe extensions", () => {
  assert.equal(paidPhotoExtension("image/jpeg"),"jpg");
  assert.equal(paidPhotoExtension("image/png"),"png");
  assert.equal(paidPhotoExtension("image/webp"),"webp");
  assert.equal(paidPhotoExtension("image/svg+xml"),null);
  assert.equal(PAID_PHOTO_MAX_BYTES,5*1024*1024);
});

test("binary signatures reject mislabeled or malformed image uploads", () => {
  assert.equal(validPaidPhotoHeader("image/jpeg",new Uint8Array([0xff,0xd8,0xff,0x00])),true);
  assert.equal(validPaidPhotoHeader("image/png",new Uint8Array([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a])),true);
  assert.equal(validPaidPhotoHeader("image/webp",new Uint8Array([0x52,0x49,0x46,0x46,0,0,0,0,0x57,0x45,0x42,0x50])),true);
  assert.equal(validPaidPhotoHeader("image/jpeg",new Uint8Array([0x89,0x50,0x4e,0x47])),false);
  assert.equal(validPaidPhotoHeader("image/png",new Uint8Array([0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00])),false);
  assert.equal(validPaidPhotoHeader("image/gif",new Uint8Array(16)),false);
});

test("paid gallery preserves verified photos on transient refresh errors and clears them when access is gone", () => {
  const route = readFileSync("src/app/api/memorials/[id]/photos/route.ts", "utf8");
  const gallery = readFileSync("src/components/memorials/PaidMemorialPhotoGallery.tsx", "utf8");
  assert.match(route, /signedPhotos\.some\(item => item\.error \|\| typeof item\.signedUrl !== "string" \|\| !item\.signedUrl\)/);
  assert.match(route, /status: 503,[\s\S]*"Cache-Control": "private, no-store/);
  assert.doesNotMatch(route, /url: signedError \? null/);
  const refresh = gallery.slice(gallery.indexOf("const refresh = useCallback"), gallery.indexOf("}, [memorialId]);"));
  assert.doesNotMatch(refresh.slice(0, refresh.indexOf("const response")), /setGallery\(null\)/);
  assert.match(refresh, /\[401, 403, 404\]\.includes\(response\.status\)/);
  assert.match(route, /if \(error\) return \{ response: NextResponse\.json\(\{ error: "No se pudo verificar el homenaje\." \}, \{ status: 503 \}\) \};/);
  assert.match(route, /if \(error\) return \{ response: NextResponse\.json\(\{ error: "No se pudo verificar el homenaje\." \}, \{ status: 503 \} \) \}/);
  assert.match(route, /if \(!memorial \|\| !memorial\.order_id[\s\S]*?status: 404/);
  assert.match(gallery, /if \(!isGalleryState\(result\)\)/);
  assert.match(gallery, /typeof item\.url === "string" && item\.url\.length > 0/);
});
