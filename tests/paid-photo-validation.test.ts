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
  assert.match(route, /if \(authError\)[\s\S]*?status: 503/);
  assert.match(route, /if \(error\) return \{ response: NextResponse\.json\(\{ error: "No se pudo verificar el homenaje\." \}, \{ status: 503 \}\) \};/);
  assert.match(route, /if \(!memorial \|\| !memorial\.order_id[\s\S]*?status: 404/);
  assert.match(gallery, /if \(!isGalleryState\(result\)\)/);
  assert.match(gallery, /typeof item\.url === "string" && item\.url\.length > 0/);
});


test("paid photo POST distinguishes transient session and ownership reads from missing access", () => {
  const route = readFileSync("src/app/api/memorials/[id]/photos/route.ts", "utf8");
  const postStart = route.indexOf("export async function POST(");
  const authError = route.indexOf("if (authError)", postStart);
  const unauthenticated = route.indexOf("if (!user)", authError);
  const ownedLookup = route.indexOf('.select("id,order_id,is_preview_draft,is_public")', unauthenticated);
  const ownedError = route.indexOf("if (ownedError)", ownedLookup);
  const notFound = route.indexOf("if (!ownedMemorial ||", ownedError);
  const freePreview = route.indexOf("if (!ownedMemorial.order_id)", notFound);
  assert.ok(postStart >= 0 && authError > postStart);
  assert.ok(authError < unauthenticated && unauthenticated < ownedLookup);
  assert.match(route.slice(authError, unauthenticated), /status: 503/);
  assert.match(route.slice(unauthenticated, ownedLookup), /status: 401/);
  assert.ok(ownedError > ownedLookup && ownedError < notFound);
  assert.match(route.slice(ownedError, notFound), /status: 503/);
  assert.ok(notFound > ownedError && notFound < freePreview);
  assert.match(route.slice(notFound, freePreview), /status: 404/);
});

test("paid photo gallery read failures return a retryable 503 without caching", () => {
  const route = readFileSync("src/app/api/memorials/[id]/photos/route.ts", "utf8");
  assert.match(route, /if \(error\) return NextResponse\.json\(\{ error: "No se pudo recuperar la galería\. Intentá nuevamente\." \}, \{ status: 503, headers: \{ "Cache-Control": "private, no-store, max-age=0, must-revalidate", "Vary": "Cookie" \} \}\);/);
});

test("paid photo gallery rejected reads also return a private no-store 503", () => {
  const route = readFileSync("src/app/api/memorials/[id]/photos/route.ts", "utf8");
  const getStart = route.indexOf("export async function GET(");
  const getEnd = route.indexOf("async function postFreePreviewPhoto", getStart);
  const getRoute = route.slice(getStart, getEnd);
  assert.match(getRoute, /catch \{ return NextResponse\.json\(\{ error: "La galería no está disponible\." \}, \{ status: 503, headers: \{ "Cache-Control": "private, no-store, max-age=0, must-revalidate", "Vary": "Cookie" \} \}\); \}/);
});

test("paid photo gallery access errors also carry private no-store headers", () => {
  const route = readFileSync("src/app/api/memorials/[id]/photos/route.ts", "utf8");
  const getStart = route.indexOf("export async function GET(");
  const getEnd = route.indexOf("async function postFreePreviewPhoto", getStart);
  const getRoute = route.slice(getStart, getEnd);
  assert.match(getRoute, /const privateHeaders = \{ "Cache-Control": "private, no-store, max-age=0, must-revalidate", "Vary": "Cookie" \}/);
  assert.match(getRoute, /if \("response" in ctx && ctx\.response\) \{/);
  assert.match(getRoute, /if \(!uuidSchema\.safeParse\(params\.id\)\.success\) return NextResponse\.json\(\{ error: "Identificador inválido\." \}, \{ status: 400, headers: privateHeaders \}\)/);
  assert.match(getRoute, /if \("response" in ctx && ctx\.response\) \{[\s\S]*?ctx\.response\.headers\.set\(name, value\)[\s\S]*?return ctx\.response/);
});


test("confirmed paid photo mutations remain successful when the follow-up gallery refresh fails", () => {
  const gallery = readFileSync("src/components/memorials/PaidMemorialPhotoGallery.tsx", "utf8");
  const helperStart = gallery.indexOf("async function refreshAfterConfirmedMutation");
  const helperEnd = gallery.indexOf("\n  async function uploadFile", helperStart);
  assert.ok(helperStart >= 0 && helperEnd > helperStart);
  const helper = gallery.slice(helperStart, helperEnd);
  assert.match(helper, /setMessage\(successMessage\)/);
  assert.match(helper, /try \{[\s\S]*await refresh\(\);[\s\S]*catch \(e\)/);
  assert.match(helper, /setError\(refreshErrorMessage \+ " " \+ detail\)/);

  const uploadStart = gallery.indexOf("async function uploadFile");
  const uploadEnd = gallery.indexOf("\n  async function upload(", uploadStart);
  const upload = gallery.slice(uploadStart, uploadEnd);
  assert.match(upload, /if \(!response\.ok\) throw new Error/);
  assert.match(upload, /await refreshAfterConfirmedMutation\(/);
  assert.doesNotMatch(upload, /await refresh\(\)/);

  const reorderStart = gallery.indexOf("async function reorder");
  const reorderEnd = gallery.indexOf("\n  async function remove", reorderStart);
  const reorder = gallery.slice(reorderStart, reorderEnd);
  assert.match(reorder, /if \(!response\.ok\) throw new Error/);
  assert.match(reorder, /await refreshAfterConfirmedMutation\(/);
  assert.doesNotMatch(reorder, /await refresh\(\)/);

  const removeStart = gallery.indexOf("async function remove");
  const removeEnd = gallery.indexOf("\n\n  return <section", removeStart);
  const remove = gallery.slice(removeStart, removeEnd);
  assert.match(remove, /if \(!response\.ok\) throw new Error/);
  assert.match(remove, /await refreshAfterConfirmedMutation\(/);
  assert.doesNotMatch(remove, /await refresh\(\)/);
});


test("published owner can read private originals while every photo mutation remains draft-only", () => {
  const route = readFileSync("src/app/api/memorials/[id]/photos/route.ts", "utf8");
  const page = readFileSync("src/app/dashboard/create/[orderId]/page.tsx", "utf8");
  const gallery = readFileSync("src/components/memorials/PaidMemorialPhotoGallery.tsx", "utf8");
  assert.match(route, /async function getOwnerContext\(memorialId: string, allowPublishedRead = false\)/);
  assert.match(route, /const isPrivateDraft = memorial\?\.is_preview_draft === true && memorial\.is_public === false/);
  assert.match(route, /const isPublished = memorial\?\.is_preview_draft === false && memorial\.is_public === true/);
  assert.match(route, /allowPublishedRead && isPublished/);
  const getStart = route.indexOf("export async function GET(");
  const getEnd = route.indexOf("async function postFreePreviewPhoto", getStart);
  assert.match(route.slice(getStart, getEnd), /getOwnerContext\(params\.id, true\)/);
  assert.match(route.slice(getStart, getEnd), /published: ctx\.isPublished/);
  for (const operation of ["export async function POST(", "export async function PATCH(", "export async function DELETE("]) {
    const start = route.indexOf(operation);
    const next = route.indexOf("\nexport async function ", start + operation.length);
    const body = route.slice(start, next > start ? next : undefined);
    assert.match(body, /getOwnerContext\(params\.id\)/);
    assert.doesNotMatch(body, /getOwnerContext\(params\.id, true\)/);
  }
  assert.match(page, /PaidMemorialPhotoGallery memorialId=\{memorial\.id\} published=\{published\}/);
  assert.match(gallery, /const readOnly = published \|\| gallery\?\.published === true/);
  assert.match(gallery, /Tus originales siguen privados y podés descargarlos/);
  assert.match(gallery, /Ir a Publicación/);
  assert.match(gallery, /!readOnly && <label/);
  assert.match(gallery, /!readOnly && <button/);
  assert.match(gallery, /!readOnly && restoredPreview/);
});
