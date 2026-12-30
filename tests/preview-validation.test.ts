import { movePreviewPhoto } from "../src/lib/preview-photo-selection";
import { validatePreviewPhotoSelection } from "../src/lib/preview-photo-selection";
import { createPreviewDraftRequest, uploadPreviewPhotoRequest } from "../src/lib/preview-requests";
import test from "node:test";
import assert from "node:assert/strict";
import { anonymousPreviewSchema, isPreviewClaimLeaseActive, validImageHeader } from "../src/lib/preview-validation";
import { safeAuthNextPath } from "../src/lib/auth-safe-next-path";
import { countUploadedPreviewPhotos, pendingPreviewPhotos, samePhotoBytes } from "../src/lib/preview-upload-progress";

import { readFileSync } from "node:fs";

test("accepts a minimal person or pet preview", () => {
  assert.equal(anonymousPreviewSchema.safeParse({ category: "person", full_name: "Ana" }).success, true);
  assert.equal(anonymousPreviewSchema.safeParse({ category: "pet", full_name: "Luna" }).success, true);
});

test("rejects invalid category, empty name and reversed dates", () => {
  assert.equal(anonymousPreviewSchema.safeParse({ category: "historical", full_name: "A" }).success, false);
  assert.equal(anonymousPreviewSchema.safeParse({ category: "person", full_name: "Ana", birth_date: "2020-01-02", death_date: "2020-01-01" }).success, false);
});

test("enforces epitaph and biography bounds and rejects unknown fields", () => {
  assert.equal(anonymousPreviewSchema.safeParse({ category: "person", full_name: "Ana", epitaph: "x".repeat(181) }).success, false);
  assert.equal(anonymousPreviewSchema.safeParse({ category: "person", full_name: "Ana", biography_raw: "x".repeat(10001) }).success, false);
  assert.equal(anonymousPreviewSchema.safeParse({ category: "person", full_name: "Ana", user_id: "forged" }).success, false);
});

test("accepts explicit purpose and vital status for life-first anonymous previews", () => {
  const living = anonymousPreviewSchema.safeParse({ category: "person", full_name: "Ana", story_purpose: "personal_story", life_status: "alive" });
  assert.equal(living.success, true);
  const pet = anonymousPreviewSchema.safeParse({ category: "pet", full_name: "Luna", story_purpose: "pet_profile", life_status: "alive" });
  assert.equal(pet.success, true);
  const legacyDefaults = anonymousPreviewSchema.safeParse({ category: "person", full_name: "Ana" });
  assert.equal(legacyDefaults.success, true);
  if (legacyDefaults.success) {
    assert.equal(legacyDefaults.data.story_purpose, "memorial");
    assert.equal(legacyDefaults.data.life_status, "not_specified");
  }
  assert.equal(anonymousPreviewSchema.safeParse({ category: "person", full_name: "Ana", story_purpose: "unknown" }).success, false);
  assert.equal(anonymousPreviewSchema.safeParse({ category: "person", full_name: "Ana", life_status: "unknown" }).success, false);
  assert.equal(anonymousPreviewSchema.safeParse({ category: "person", full_name: "Ana", life_status: "alive", death_date: "2020-01-01" }).success, false);
});

test("carries story purpose and vital status through anonymous preview creation, recovery and claim", () => {
  const form = readFileSync("src/components/memorials/FreePreviewForm.tsx", "utf8");
  const preview = readFileSync("src/components/memorials/AnonymousPreview.tsx", "utf8");
  const createRoute = readFileSync("src/app/api/preview-drafts/route.ts", "utf8");
  const readRoute = readFileSync("src/app/api/preview-drafts/[id]/route.ts", "utf8");
  const draftHelper = readFileSync("src/lib/preview-drafts.ts", "utf8");
  const migration = readFileSync("supabase/migrations/072_anonymous_preview_story_lifecycle.sql", "utf8");
  assert.ok(form.includes("story_purpose: storyPurpose, life_status: lifeStatus"));
  assert.ok(form.includes("setStoryPurpose(result.draft.story_purpose"));
  assert.ok(form.includes("setLifeStatus(result.draft.life_status"));
  assert.ok(createRoute.includes("story_purpose: parsed.data.story_purpose"));
  assert.ok(createRoute.includes("life_status: parsed.data.life_status"));
  assert.ok(readRoute.includes("story_purpose: draft.story_purpose, life_status: draft.life_status"));
  assert.ok(draftHelper.includes("category,story_purpose,life_status,full_name"));
  assert.ok(preview.includes("purposeLabels[draft.story_purpose]"));
  assert.ok(preview.includes('draft.life_status === "deceased"'));
  assert.ok(migration.includes("d.story_purpose,d.life_status"));
  assert.ok(migration.includes("story_purpose,life_status"));
});

test("checks real JPEG, PNG and WebP signatures, not only MIME labels", () => {
  assert.equal(validImageHeader("image/jpeg", new Uint8Array([0xff, 0xd8, 0xff, 0x00])), true);
  assert.equal(validImageHeader("image/png", new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), true);
  assert.equal(validImageHeader("image/webp", new Uint8Array([0x52,0x49,0x46,0x46,0,0,0,0,0x57,0x45,0x42,0x50])), true);
  assert.equal(validImageHeader("image/jpeg", new Uint8Array([0x89,0x50,0x4e,0x47])), false);
  assert.equal(validImageHeader("image/gif", new Uint8Array([0x47,0x49,0x46])), false);
});

test("preserves a valid preview claim after email confirmation", () => {
  const id = "a1b2c3d4-e5f6-4789-8abc-0123456789ab";
  assert.equal(safeAuthNextPath("/preview-claim?id=" + id), "/preview-claim?id=" + id);
  assert.equal(safeAuthNextPath("/preview-claim?id=A1B2C3D4-E5F6-4789-8ABC-0123456789AB"), "/preview-claim?id=A1B2C3D4-E5F6-4789-8ABC-0123456789AB");
});

test("rejects malformed preview claim identifiers and extra query parameters", () => {
  assert.equal(safeAuthNextPath("/preview-claim?id=not-a-uuid"), "/dashboard");
  assert.equal(safeAuthNextPath("/preview-claim?id=a1b2c3d4-e5f6-4789-8abc-0123456789ab&next=/admin"), "/dashboard");
  assert.equal(safeAuthNextPath("/preview-claim?id="), "/dashboard");
});

test("keeps only existing safe continuation routes and blocks external redirects", () => {
  assert.equal(safeAuthNextPath("/dashboard"), "/dashboard");
  assert.equal(safeAuthNextPath("/admin"), "/admin");
  assert.equal(safeAuthNextPath("/checkout/homenaje"), "/checkout/homenaje");
  assert.equal(safeAuthNextPath("/partner/claim?token=" + "a".repeat(64)), "/partner/claim?token=" + "a".repeat(64));
  assert.equal(safeAuthNextPath("//attacker.example/path"), "/dashboard");
  assert.equal(safeAuthNextPath("/\\\\attacker.example/path"), "/dashboard");
  assert.equal(safeAuthNextPath("https://attacker.example"), "/dashboard");
});

test("resumes anonymous preview uploads without re-sending acknowledged photos", () => {
  const selected = ["first.jpg", "second.jpg", "third.jpg"];
  assert.deepEqual(pendingPreviewPhotos(selected, 1), ["second.jpg", "third.jpg"]);
  assert.deepEqual(pendingPreviewPhotos(selected, 2), ["third.jpg"]);
  assert.deepEqual(pendingPreviewPhotos(selected, 3), []);
  assert.deepEqual(pendingPreviewPhotos(selected, -2), selected);
  assert.deepEqual(pendingPreviewPhotos(selected, Number.NaN), selected);
});

test("counts only preview photos whose private signed URLs are available", () => {
  assert.equal(countUploadedPreviewPhotos([
    { url: "https://storage.example/one" },
    { url: null },
    { url: "https://storage.example/three" }
  ]), 2);
});

test("compares resumed photo bytes exactly before acknowledging an existing Storage object", () => {
  assert.equal(samePhotoBytes(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 3])), true);
  assert.equal(samePhotoBytes(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 4])), false);
  assert.equal(samePhotoBytes(new Uint8Array([1, 2]), new Uint8Array([1, 2, 3])), false);
  assert.equal(samePhotoBytes(new Uint8Array(), new Uint8Array()), true);
});

test("anonymous preview never renders the previous private draft while the route ID changes", () => {
  const component = readFileSync("src/components/memorials/AnonymousPreview.tsx", "utf8");
  const effectStart = component.indexOf("useEffect(() => {");
  const effectEnd = component.indexOf("\n  }, [id, retryAttempt]);", effectStart);
  assert.ok(effectStart >= 0 && effectEnd > effectStart);
  const effect = component.slice(effectStart, effectEnd);
  assert.match(effect, /setDraft\(null\)/);
  assert.ok(effect.includes('setRecoveryLink("")'));
  assert.match(component, /if \(!draft \|\| draft\.id !== id\) return <main/);
  assert.match(component, /setCopyMessage\("?"?\)/);
});

test("anonymous preview offers a same-draft retry after a temporary read failure", () => {
  const component = readFileSync("src/components/memorials/AnonymousPreview.tsx", "utf8");
  assert.ok(component.includes('fetch("/api/preview-drafts/" + id, { cache: "no-store" })'));
  assert.match(component, /retryAttempt/);
  assert.match(component, /setRetryAttempt\(attempt => attempt \+ 1\)/);
  assert.match(component, /Reintentar vista previa/);
  assert.match(component, /disabled=\{loading\}/);
  assert.ok(component.includes('setError("")'));
  assert.doesNotMatch(component, /fetch\("\/api\/preview-drafts"/);
});

test("free preview keeps the saved draft locked after a failed recovery and retries the same ID", () => {
  const component = readFileSync("src/components/memorials/FreePreviewForm.tsx", "utf8");
  assert.match(component, /const \[recoveryAttempt, setRecoveryAttempt\] = useState\(0\)/);
  assert.match(component, /fetch\(\`\/api\/preview-drafts\/\$\{savedId\}\`, \{ cache: "no-store" \}\)/);
  assert.match(component, /setRecoveryFailed\(true\)/);
  assert.match(component, /\}, \[recoveryAttempt\]\)/);
  assert.match(component, /setRecoveryAttempt\(attempt => attempt \+ 1\)/);
  assert.match(component, /Reintentar recuperación del borrador guardado/);
  assert.ok(component.includes("disabled={busy || recovering || recoveryFailed || Boolean(photoError) || name.trim().length < 2}"));
  const lockedFields = component.split("disabled={draftStarted || recovering || recoveryFailed}").length - 1;
  assert.equal(lockedFields, 7);
  assert.match(component, /value=\{storyPurpose\}/);
  assert.match(component, /value=\{lifeStatus\}/);
  const catchStart = component.indexOf(".catch(cause => {");
  const finallyStart = component.indexOf(".finally", catchStart);
  const recoveryCatch = component.slice(catchStart, finallyStart);
  assert.ok(recoveryCatch.includes("setRecoveryFailed(true)"));
  assert.equal(recoveryCatch.includes("removeItem(DRAFT_STORAGE_KEY)"), false);
});

test("expired or unavailable preview drafts clear the stale local pointer and allow a new draft", () => {
  const component = readFileSync("src/components/memorials/FreePreviewForm.tsx", "utf8");
  const notFound = component.indexOf("if (!response.ok && response.status === 404)");
  const stalePointerClear = component.indexOf("window.localStorage.removeItem(DRAFT_STORAGE_KEY)", notFound);
  const unlock = component.indexOf("setRecoveryFailed(false)", stalePointerClear);
  const transientFailure = component.indexOf("if (!response.ok) throw new Error", unlock);
  assert.ok(notFound >= 0);
  assert.ok(stalePointerClear > notFound);
  assert.ok(unlock > stalePointerClear);
  assert.ok(transientFailure > unlock);
  assert.match(component, /setDraftId\(null\)/);
  assert.match(component, /setUploadedPhotoCount\(0\)/);
  assert.match(component, /setPendingPhotoCount\(0\)/);
  assert.match(component, /El borrador anterior venció o ya no está disponible/);
});

test("preview API counts every photo that is not ready for display or claim", () => {
  const route = readFileSync("src/app/api/preview-drafts/[id]/route.ts", "utf8");
  assert.match(route, /photo\.upload_status !== "ready"/);
  assert.match(route, /pending_photo_count: pendingPhotoCount/);
  assert.doesNotMatch(route, /photo\.upload_status === "pending"/);
});

test("public preview blocks account claiming while any photo is incomplete", () => {
  const component = readFileSync("src/components/memorials/AnonymousPreview.tsx", "utf8");
  assert.match(component, /pending_photo_count\?: number/);
  assert.match(component, /const hasIncompletePhotos = \(draft\.pending_photo_count \?\? 0\) > 0/);
  assert.match(component, /role="status"/);
  assert.match(component, /Todavía hay fotografías sin confirmar/);
  assert.match(component, /Volver y completar fotografías/);
  const incompleteBranch = component.indexOf("{hasIncompletePhotos ?");
  const claimLink = component.indexOf("Crear cuenta y guardar");
  assert.ok(incompleteBranch >= 0 && claimLink > incompleteBranch);
  assert.ok(component.indexOf("Volver y completar fotografías") < claimLink);
});


test("free preview survives browser sessions without persisting the bearer recovery token", () => {
  const component = readFileSync("src/components/memorials/FreePreviewForm.tsx", "utf8");
  const createRoute = readFileSync("src/app/api/preview-drafts/route.ts", "utf8");
  assert.ok(component.includes("window.localStorage.getItem(DRAFT_STORAGE_KEY)"));
  assert.ok(component.includes("window.localStorage.setItem(DRAFT_STORAGE_KEY, activeDraftId)"));
  assert.equal(component.includes("sessionStorage"), false);
  assert.ok(createRoute.includes("recovery_token: token"));
  assert.ok(component.includes("#recover="));
  assert.equal(component.includes("localStorage.setItem(DRAFT_STORAGE_KEY, recoveryToken)"), false);
});

test("portable preview recovery exchanges the fragment token for a scoped HttpOnly cookie", () => {
  const route = readFileSync("src/app/api/preview-drafts/[id]/recover/route.ts", "utf8");
  const component = readFileSync("src/components/memorials/AnonymousPreview.tsx", "utf8");
  assert.ok(route.includes("hashPreviewToken"));
  assert.ok(route.includes("timingSafeEqual"));
  assert.ok(route.includes("httpOnly: true"));
  assert.ok(route.includes("previewCookieName(id)"));
  assert.ok(route.includes("expires_at") && route.includes("claimed_at"));
  assert.ok(component.includes("window.location.hash.slice(1)"));
  assert.ok(component.includes("/recover"));
  assert.ok(component.includes("Copiar enlace seguro"));
  assert.ok(component.includes("Cualquiera que tenga el enlace"));
});


test("resuming an existing local draft issues a fresh portable recovery link before leaving the form", () => {
  const component = readFileSync("src/components/memorials/FreePreviewForm.tsx", "utf8");
  const route = readFileSync("src/app/api/preview-drafts/[id]/recovery-link/route.ts", "utf8");
  assert.match(component, /if \(!recoveryToken\)/);
  assert.match(component, /\/api\/preview-drafts\/\$\{activeDraftId\}\/recovery-link/);
  assert.match(component, /#recover=/);
  assert.match(route, /getOwnedPreviewDraft\(id\)/);
  assert.match(route, /newPreviewToken\(\)/);
  assert.match(route, /hashPreviewToken\(token\)/);
  assert.match(route, /\.eq\("token_hash", draft\.token_hash\)/);
  assert.match(route, /\.is\("claimed_at", null\)/);
  assert.match(route, /\.is\("cleanup_lease_token", null\)/);
  assert.match(route, /claim_lease_token\.is\.null,claim_lease_expires_at\.lte\.\$\{claimLeaseCutoff\}/);
  assert.match(route, /httpOnly: true/);
  assert.match(route, /Cache-Control.*no-store/);
});


test("free preview form fences duplicate submissions before React rerenders", () => {
  const component = readFileSync("src/components/memorials/FreePreviewForm.tsx", "utf8");
  assert.match(component, /const submitInFlight = useRef\(false\)/);
  const start = component.indexOf("async function submit(event: FormEvent<HTMLFormElement>)");
  const end = component.indexOf("\n  const draftStarted", start);
  assert.ok(start >= 0 && end > start);
  const submit = component.slice(start, end);
  assert.ok(submit.indexOf("if (submitInFlight.current) return;") < submit.indexOf("submitInFlight.current = true;"));
  const finallyStart = submit.indexOf("} finally {");
  assert.ok(finallyStart > submit.indexOf("submitInFlight.current = true;"));
  assert.ok(submit.indexOf("submitInFlight.current = false;", finallyStart) > finallyStart);
});


test("free preview validation failures do not acquire the submit in-flight guard", () => {
  const component = readFileSync("src/components/memorials/FreePreviewForm.tsx", "utf8");
  const start = component.indexOf("async function submit(event: FormEvent<HTMLFormElement>)");
  const end = component.indexOf("\n  const draftStarted", start);
  assert.ok(start >= 0 && end > start);
  const submit = component.slice(start, end);
  const guard = submit.indexOf("submitInFlight.current = true;");
  const validations = [
    'const selectionError = validatePreviewPhotoSelection(Array.from(photos ?? []))',
    'if (!draftId && birth && death && birth > death)',
    'if (draftId && uploadedPhotoCount > (photos?.length ?? 0))',
    'if (draftId && pendingPhotoCount > 0 && (photos?.length ?? 0) <= uploadedPhotoCount)'
  ];
  for (const validation of validations) {
    const position = submit.indexOf(validation);
    assert.ok(position >= 0, "missing validation: " + validation);
    assert.ok(position < guard, "validation must run before acquiring the in-flight guard: " + validation);
  }
  assert.ok(submit.indexOf("if (submitInFlight.current) return;") < guard);
  const tryStart = submit.indexOf("    try {", guard);
  const finallyStart = submit.indexOf("} finally {", tryStart);
  assert.ok(tryStart > guard);
  assert.ok(finallyStart > tryStart);
  assert.ok(submit.indexOf("submitInFlight.current = false;", finallyStart) > finallyStart);
});


test("anonymous preview photo uploads are rate-limited before multipart parsing or Storage access", () => {
  const rateLimit = readFileSync("src/lib/security/public-rate-limit.ts", "utf8");
  const route = readFileSync("src/app/api/preview-drafts/[id]/photos/route.ts", "utf8");
  assert.match(rateLimit, /"anonymous-preview-photo-upload"/);
  const limitCall = route.indexOf('consumePublicRateLimit(request, "anonymous-preview-photo-upload", 20, 600)');
  const multipartRead = route.indexOf("readBoundedPhotoForm(request)");
  const storageAccess = route.indexOf("admin.storage.from(PREVIEW_BUCKET)");
  assert.ok(limitCall >= 0, "photo upload route must consume its own public rate-limit scope");
  assert.ok(multipartRead > limitCall, "rate limit must run before reading multipart request bytes");
  assert.ok(storageAccess > limitCall, "rate limit must run before any Storage operation");
  assert.match(route, /status: 429[\s\S]*Retry-After/);
  assert.match(route, /status: 503[\s\S]*Cache-Control/);
});


test("portable preview recovery is rate-limited before parsing bearer tokens or querying drafts", () => {
  const rateLimit = readFileSync("src/lib/security/public-rate-limit.ts", "utf8");
  const route = readFileSync("src/app/api/preview-drafts/[id]/recover/route.ts", "utf8");
  assert.match(rateLimit, /"anonymous-preview-recovery"/);
  const limitCall = route.indexOf('consumePublicRateLimit(request, "anonymous-preview-recovery", 20, 600)');
  const bodyRead = route.indexOf("readJsonBodyLimited(request, MAX_RECOVERY_BODY_BYTES)");
  const databaseRead = route.indexOf('admin.from("preview_drafts")');
  assert.ok(limitCall >= 0, "recovery route must consume its own public rate-limit scope");
  assert.ok(bodyRead > limitCall, "rate limit must run before parsing the recovery token");
  assert.ok(databaseRead > limitCall, "rate limit must run before querying draft credentials");
  assert.match(route, /status: 429[\s\S]*Retry-After/);
  assert.match(route, /status: 503[\s\S]*Cache-Control/);
});

test("expired preview claim leases no longer block portable recovery, while active or malformed leases fail closed", () => {
  const now = Date.parse("2026-12-21T12:00:00.000Z");
  assert.equal(isPreviewClaimLeaseActive(null, null, now), false);
  assert.equal(isPreviewClaimLeaseActive("lease", "2026-12-21T12:01:00.000Z", now), true);
  assert.equal(isPreviewClaimLeaseActive("lease", "2026-12-21T11:59:00.000Z", now), false);
  assert.equal(isPreviewClaimLeaseActive("lease", null, now), true);
  assert.equal(isPreviewClaimLeaseActive("lease", "not-a-date", now), true);
  const draftLib = readFileSync("src/lib/preview-drafts.ts", "utf8");
  const recover = readFileSync("src/app/api/preview-drafts/[id]/recover/route.ts", "utf8");
  const recoveryLink = readFileSync("src/app/api/preview-drafts/[id]/recovery-link/route.ts", "utf8");
  assert.match(draftLib, /claim_lease_expires_at/);
  assert.match(draftLib, /activeClaimLease && !options\.allowClaimLease/);
  assert.match(draftLib, /import \{ isPreviewClaimLeaseActive \} from "@\/lib\/preview-validation"/);
  assert.doesNotMatch(draftLib, /export function isPreviewClaimLeaseActive/);
  assert.match(recover, /import \{ isPreviewClaimLeaseActive \} from "@\/lib\/preview-validation"/);
  assert.match(recover, /isPreviewClaimLeaseActive\(data\.claim_lease_token, data\.claim_lease_expires_at\)/);
  assert.match(recoveryLink, /claim_lease_expires_at\.lte\.\$\{claimLeaseCutoff\}/);
  assert.match(recoveryLink, /cleanup_lease_token", null/);
});

test("preview creation retries a single transport failure and keeps the same payload", async () => {
  const calls: RequestInit[] = [];
  const fetcher = (async (_url: RequestInfo | URL, options?: RequestInit) => {
    calls.push(options ?? {});
    if (calls.length === 1) throw new TypeError("network");
    return new Response(JSON.stringify({ id: "example" }), { status: 201 });
  }) as typeof fetch;
  const response = await createPreviewDraftRequest('{"full_name":"Ejemplo"}', fetcher, async () => {});
  assert.equal(response.status, 201);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].body, calls[1].body);
});

test("preview creation does not retry HTTP errors", async () => {
  let calls = 0;
  const fetcher = (async () => { calls++; return new Response("{}", { status: 503 }); }) as typeof fetch;
  assert.equal((await createPreviewDraftRequest("{}", fetcher, async () => {})).status, 503);
  assert.equal(calls, 1);
});

test("preview transport failures are described in Spanish", async () => {
  const offline = (async () => { throw new TypeError("Failed to fetch"); }) as typeof fetch;
  await assert.rejects(createPreviewDraftRequest("{}", offline, async () => {}), /No pudimos conectar/);
  const photo = new File(["example"], "example.png", { type: "image/png" });
  await assert.rejects(uploadPreviewPhotoRequest("example", photo, offline), /Se interrumpió la carga/);
});


test("validates preview photo selection before creating a draft", () => {
  const photo = (type: string, size: number) => ({ type, size });
  assert.equal(validatePreviewPhotoSelection([]), null);
  assert.equal(validatePreviewPhotoSelection([photo("image/jpeg", 1), photo("image/png", 5 * 1024 * 1024), photo("image/webp", 42)]), null);
  assert.match(validatePreviewPhotoSelection(Array(4).fill(photo("image/png", 1)))!, /hasta 3/);
  assert.match(validatePreviewPhotoSelection([photo("image/gif", 1)])!, /formato/);
  assert.match(validatePreviewPhotoSelection([photo("image/jpeg", 0)])!, /vacía/);
  assert.match(validatePreviewPhotoSelection([photo("image/png", 5 * 1024 * 1024 + 1)])!, /5 MB/);
});

test("shows accessible progress for acknowledged preview steps", () => {
  const form = readFileSync("src/components/memorials/FreePreviewForm.tsx", "utf8");
  assert.ok(form.includes('aria-label="Progreso de creación de vista previa"'));
  assert.ok(form.includes("value={progress.completed} max={progress.total}"));
  assert.ok(form.includes("Boolean(photoError)"));
  assert.ok(form.includes("setProgress(null)"));
});


test("reorders preview photos without mutating the original selection", () => {
  const files = ["a.jpg", "b.png", "c.webp"];
  assert.deepEqual(movePreviewPhoto(files, 2, 0), ["c.webp", "a.jpg", "b.png"]);
  assert.deepEqual(movePreviewPhoto(files, 0, 1), ["b.png", "a.jpg", "c.webp"]);
  assert.deepEqual(movePreviewPhoto(files, -1, 0), files);
  assert.deepEqual(movePreviewPhoto(files, 0, 3), files);
  assert.deepEqual(movePreviewPhoto(files, 0.5, 1), files);
  assert.deepEqual(files, ["a.jpg", "b.png", "c.webp"]);
});

test("keeps preview photo ordering visible and locked once a draft starts", () => {
  const form = readFileSync("src/components/memorials/FreePreviewForm.tsx", "utf8");
  const organizer = readFileSync("src/components/memorials/PreviewPhotoOrganizer.tsx", "utf8");
  assert.ok(form.includes("canReorder={!draftStarted && !busy}"));
  assert.ok(form.includes("movePreviewPhoto(current, index, destination)"));
  assert.ok(organizer.includes("URL.revokeObjectURL"));
  assert.ok(organizer.includes("Mover foto"));
});
