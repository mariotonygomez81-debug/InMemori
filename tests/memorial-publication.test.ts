import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  PUBLICATION_CONSENT_VERSION,
  memorialPublicationRequestSchema,
  publicPhotoExtension,
  publicPhotoPath,
  publicationFieldsAreAvailable,
  isCurrentPublicationReview,
  publicationRecoveryNotice
} from "../src/lib/memorial-publication";

const base = {
  consent: true as const,
  consentVersion: PUBLICATION_CONSENT_VERSION,
  showBirthDate: false, showDeathDate: false, showEpitaph: false, showBiography: false,
  showCemetery: false, showGps: false, showSectorNotes: false, photoIds: [] as string[]
};

test("public profile requires explicit, versioned consent and strict payload", () => {
  assert.equal(memorialPublicationRequestSchema.safeParse(base).success, true);
  assert.equal(memorialPublicationRequestSchema.safeParse({ ...base, consent: false }).success, false);
  assert.equal(memorialPublicationRequestSchema.safeParse({ ...base, consentVersion: "other" }).success, false);
  assert.equal(memorialPublicationRequestSchema.safeParse({ ...base, user_id: "forged" }).success, false);
});

test("public photo selection rejects duplicate IDs and is bounded by the plan ceiling", () => {
  const id = "2d5f3a2a-7d9b-4a4f-9c7b-2c7a7e7f0f10";
  assert.equal(memorialPublicationRequestSchema.safeParse({ ...base, photoIds: [id, id] }).success, false);
  assert.equal(memorialPublicationRequestSchema.safeParse({ ...base, photoIds: Array.from({ length: 61 }, (_, i) => `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`) }).success, false);
});

test("public storage paths contain only memorial and media UUIDs with validated image extension", () => {
  const memorial = "2d5f3a2a-7d9b-4a4f-9c7b-2c7a7e7f0f10";
  const media = "3e6a4b3b-8e0c-4b50-8d8c-3d8b8f8f1a21";
  assert.equal(publicPhotoExtension("image/jpeg"), "jpg");
  assert.equal(publicPhotoExtension("image/png"), "png");
  assert.equal(publicPhotoExtension("image/webp"), "webp");
  assert.equal(publicPhotoExtension("image/svg+xml"), null);
  const attempt = "4f7b5c4d-9e1a-4b62-8c3d-5e6f7a8b9c10";
  assert.equal(publicPhotoPath(memorial, media, "image/jpeg", attempt), `${memorial}/${media}/${attempt}.jpg`);
  assert.equal(publicPhotoPath("invalid", media, "image/jpeg", attempt), null);
});

test("server refuses to expose fields that do not exist on the memorial", () => {
  const memorial = {
    birth_date: null, death_date: "2020-01-01", epitaph: null, biography_raw: "Historia",
    biography_ai_enhanced: null, cemetery_name: "Cementerio", grave_lat: -26.8, grave_lng: -65.2,
    grave_sector_notes: null
  };
  assert.equal(publicationFieldsAreAvailable({ ...base, showBirthDate: true }, memorial), false);
  assert.equal(publicationFieldsAreAvailable({ ...base, showGps: true }, memorial), true);
  assert.equal(publicationFieldsAreAvailable({ ...base, showBiography: true }, memorial), true);
  assert.equal(publicationFieldsAreAvailable({ ...base, showSectorNotes: true }, memorial), false);
});


test("publication panel exposes retry and never leaves a failed review in an endless loading state", () => {
  const panel = readFileSync("src/components/memorials/MemorialPublicationPanel.tsx", "utf8");
  assert.match(panel, /const \[loading, setLoading\] = useState\(true\)/);
  assert.match(panel, /setState\(null\)/);
  assert.ok(panel.includes("Array.isArray(candidate.photos)"));
  assert.match(panel, /Reintentar lectura/);
  assert.match(panel, /: !visibleState \?/);
  assert.match(panel, /return false/);
  assert.match(panel, /El servidor confirmó el retiro, pero no se pudo verificar el estado actualizado/);
  assert.match(panel, /La publicación fue confirmada por el servidor, pero no se pudo verificar el estado actualizado/);
});


test("public memorial never renders partial family-facing content when a secondary read fails", () => {
  const page = readFileSync("src/app/m/[slug]/page.tsx", "utf8");
  assert.match(page, /legacy\.error \|\| !Array\.isArray\(legacy\.data\)/);
  assert.match(page, /capsulesWithRefError/);
  assert.match(page, /settingsError\) throw new Error\("PUBLIC_MEMORIAL_CONDOLENCE_SETTINGS_READ_FAILED"\)/);
  assert.match(page, /result\.error \|\| !Array\.isArray\(result\.data\)/);
  assert.match(page, /PUBLIC_MEMORIAL_CONDOLENCES_READ_FAILED/);
  assert.match(page, /No pudimos cargar la historia/);
  assert.match(page, /No mostramos una versión incompleta de esta historia/);
  assert.match(page, />Reintentar</);
  assert.doesNotMatch(page, /time_capsules: \(capsules \?\? \[\]\)/);
  assert.doesNotMatch(page, /condolences: \(condolences \?\? \[\]\)/);
});


test("publication review fails closed when any private photo signed URL is missing", () => {
  const route = readFileSync("src/app/api/memorials/[id]/publication/route.ts", "utf8");
  const panel = readFileSync("src/components/memorials/MemorialPublicationPanel.tsx", "utf8");
  assert.ok(route.includes('signedPhotos.some(item => item.error || typeof item.signedUrl !== "string" || !item.signedUrl)'));
  assert.ok(route.includes("status: 503"));
  assert.ok(route.includes('"Cache-Control": "private, no-store'));
  assert.ok(route.includes('"Vary": "Cookie"'));
  assert.equal(route.includes("url: signedError ? null"), false);
  assert.ok(panel.includes("function isPublicationState(value: unknown)"));
  assert.ok(panel.includes('typeof item.url === "string" && item.url.length > 0'));
  assert.ok(panel.includes("if (!isPublicationState(data))"));
  assert.equal(panel.includes("url: string | null"), false);
});

test("publication plan lookup failures are retryable and distinct from catalog conflicts", () => {
  const route = readFileSync("src/app/api/memorials/[id]/publication/route.ts", "utf8");
  const planErrorBranch = route.indexOf("if (planError)");
  const catalogConflictBranch = route.indexOf("El plan o importe de la orden no coincide con el catálogo vigente.");
  assert.ok(planErrorBranch >= 0);
  assert.match(route.slice(planErrorBranch, catalogConflictBranch), /status: 503/);
  assert.ok(catalogConflictBranch > planErrorBranch);
  assert.match(route.slice(catalogConflictBranch - 500, catalogConflictBranch + 250), /status: 409/);
});
 
test("public memorial page supports and labels historical profiles", () => {
  const page = readFileSync("src/app/m/[slug]/page.tsx", "utf8");
  assert.match(page, /category: "person" \| "pet" \| "historical"/);
  assert.match(page, /memorial\.category === "historical" && <p[^>]*>Figura histórica<\/p>/);
  assert.match(page, /memorial\.category === "pet" && <p[^>]*>Una vida compartida hecha de juegos, compañía y momentos que merecen seguir cerca\.<\/p>/);
});


test("publication panel sends the consent version returned by the authorized review API", () => {
  const panel = readFileSync("src/components/memorials/MemorialPublicationPanel.tsx", "utf8");
  const route = readFileSync("src/app/api/memorials/[id]/publication/route.ts", "utf8");
  assert.match(route, /consentVersion: PUBLICATION_CONSENT_VERSION/);
  assert.match(panel, /consentVersion: state\.consentVersion/);
  assert.doesNotMatch(panel, /consentVersion: "inmemori-publication-v1"/);
});

test("publication controls explain selected public data and expose responsive, announced operation state", () => {
  const panel = readFileSync("src/components/memorials/MemorialPublicationPanel.tsx", "utf8");
  assert.match(panel, /Datos opcionales que se mostrarán/);
  assert.match(panel, /Fotografías que pasarán a ser públicas \(\{selectedPhotos\.length\} seleccionadas\)/);
  assert.match(panel, /aria-describedby="publication-confirmation-help"/);
  assert.match(panel, /role="status" aria-live="polite"/);
  assert.match(panel, /w-full .*sm:w-auto/);
  assert.match(panel, /La publicación solo se solicita después de marcar el consentimiento/);
});


test("withdrawal UI distinguishes immediate revocation from asynchronous public-photo cleanup", () => {
  const panel = readFileSync("src/components/memorials/MemorialPublicationPanel.tsx", "utf8");
  const route = readFileSync("src/app/api/memorials/[id]/publication/route.ts", "utf8");
  assert.match(route, /unpublished: true, url: null, cleanupPending: paths\.length > 0/);
  assert.match(panel, /result\.unpublished !== true/);
  assert.match(panel, /typeof result\.cleanupPending !== "boolean"/);
  assert.match(panel, /La limpieza de las copias públicas de fotografías continúa en segundo plano/);
  assert.match(panel, /role="status" aria-live="polite"/);
  assert.match(panel, /El servidor confirmó el retiro, pero no se pudo verificar el estado actualizado/);
  assert.doesNotMatch(panel, /las copias de fotografías del bucket público se eliminarán\./);
});


test("publication UI requires the server's structured confirmation before reporting publication", () => {
  const panel = readFileSync("src/components/memorials/MemorialPublicationPanel.tsx", "utf8");
  const route = readFileSync("src/app/api/memorials/[id]/publication/route.ts", "utf8");
  assert.match(route, /published: true, alreadyPublished:/);
  assert.match(panel, /result\.published !== true/);
  assert.match(panel, /typeof result\.url !== "string" \|\| !result\.url\.startsWith\("\/m\/"\)/);
  assert.match(panel, /Publicación confirmada\. El estado actualizado ya muestra el homenaje como público/);
  assert.match(panel, /La publicación fue confirmada por el servidor, pero no se pudo verificar el estado actualizado/);
  assert.doesNotMatch(panel, /const result = await response\.json\(\);\s*if \(!response\.ok\) throw new Error\(result\.error/);
});


test("publication notice resolves from the refreshed server state instead of remaining in a loading message", () => {
  const panel = readFileSync("src/components/memorials/MemorialPublicationPanel.tsx", "utf8");
  assert.ok(panel.includes("Promise<PublicationState | null>"));
  assert.ok(panel.includes("const refreshed = await refresh("));
  assert.ok(panel.includes("if (refreshed?.published === true)"));
  assert.ok(panel.includes("else if (refreshed?.published === false)"));
  assert.ok(panel.includes("Publicación confirmada por el servidor; falta verificar el estado actualizado."));
  assert.equal(panel.includes("Publicación confirmada por el servidor. Actualizando el estado del homenaje"), false);
});


test("withdrawal notice follows the refreshed publication state before claiming the profile is private", () => {
  const panel = readFileSync("src/components/memorials/MemorialPublicationPanel.tsx", "utf8");
  assert.ok(panel.includes('const refreshed = await refresh("El servidor confirmó el retiro'));
  assert.ok(panel.includes("if (refreshed?.published === false)"));
  assert.ok(panel.includes("else if (refreshed?.published === true)"));
  assert.ok(panel.includes("la lectura actual todavía muestra el perfil público"));
  assert.ok(panel.includes("falta verificar que el perfil ya no esté disponible públicamente"));
  assert.equal(panel.includes("Retiro confirmado: el perfil ya no está disponible públicamente."), false);
});

test("a new publication review clears stale notices, selections and consent before fetching", () => {
  const panel = readFileSync("src/components/memorials/MemorialPublicationPanel.tsx", "utf8");
  const refreshStart = panel.indexOf("const refresh = useCallback");
  const refreshEnd = panel.indexOf("\n  }, [memorialId]);", refreshStart);
  assert.ok(refreshStart >= 0 && refreshEnd > refreshStart);
  const refresh = panel.slice(refreshStart, refreshEnd);
  const fetchIndex = refresh.indexOf("await fetch(");
  for (const reset of [
    'setNotice("");',
    "setSelectedPhotos([]);",
    "setConsent(false);",
    "showBirthDate: false",
    "showDeathDate: false",
    "showEpitaph: false",
    "showBiography: false",
    "showCemetery: false",
    "showGps: false",
    "showSectorNotes: false"
  ]) {
    const resetIndex = refresh.indexOf(reset);
    assert.ok(resetIndex >= 0, "missing refresh reset: " + reset);
    assert.ok(resetIndex < fetchIndex, "refresh must reset " + reset + " before requesting the server");
  }
});

test("only the latest overlapping publication review can update visible state", () => {
  const panel = readFileSync("src/components/memorials/MemorialPublicationPanel.tsx", "utf8");
  assert.match(panel, /const refreshRequest = useRef\(0\)/);
  assert.match(panel, /const requestId = \+\+refreshRequest\.current/);
  assert.match(panel, /if \(requestId !== refreshRequest\.current\) return null/);
  assert.match(panel, /if \(requestId === refreshRequest\.current\) setLoading\(false\)/);
  const refreshStart = panel.indexOf("const refresh = useCallback");
  const refreshEnd = panel.indexOf("\n  }, [memorialId]);", refreshStart);
  const refresh = panel.slice(refreshStart, refreshEnd);
  assert.ok(refresh.indexOf("requestId !== refreshRequest.current") < refresh.indexOf("setState(data)"));
  assert.ok(refresh.indexOf("requestId !== refreshRequest.current") < refresh.indexOf("setError(failureMessage"));
});


test("publication and withdrawal responses cannot update a different memorial after navigation", () => {
  const panel = readFileSync("src/components/memorials/MemorialPublicationPanel.tsx", "utf8");
  assert.match(panel, /const publicationContext = useRef\(0\)/);
  assert.match(panel, /const contextId = \+\+publicationContext\.current/);
  assert.match(panel, /return \(\) => \{/);
  assert.match(panel, /refreshRequest\.current \+= 1/);
  for (const operation of ["async function publish()", "async function withdraw()"]) {
    const start = panel.indexOf(operation);
    const end = panel.indexOf("\n  async function ", start + operation.length);
    const body = panel.slice(start, end > start ? end : undefined);
    assert.ok(body.includes("const contextId = publicationContext.current"));
    assert.ok(body.includes("contextId !== publicationContext.current"));
    assert.ok(body.includes("contextId === publicationContext.current) setBusy(false)"));
  }
});


test("switching memorial contexts releases the previous operation's busy state", () => {
  const panel = readFileSync("src/components/memorials/MemorialPublicationPanel.tsx", "utf8");
  const effectStart = panel.indexOf("useEffect(() => {\n    const contextId = ++publicationContext.current;");
  const effectEnd = panel.indexOf("\n  }, [refresh]);", effectStart);
  assert.ok(effectStart >= 0 && effectEnd > effectStart);
  const effect = panel.slice(effectStart, effectEnd);
  assert.ok(effect.indexOf("setBusy(false)") < effect.indexOf("void refresh()"));
  assert.match(effect, /refreshRequest\.current \+= 1/);
});


test("publication review hides previous memorial state synchronously when the route memorial changes", () => {
  const previousMemorialId = "memorial-a";
  const nextMemorialId = "memorial-b";
  assert.equal(isCurrentPublicationReview(previousMemorialId, previousMemorialId), true);
  assert.equal(isCurrentPublicationReview(previousMemorialId, nextMemorialId), false);
  assert.equal(isCurrentPublicationReview(null, nextMemorialId), false);
  const panel = readFileSync("src/components/memorials/MemorialPublicationPanel.tsx", "utf8");
  assert.match(panel, /const reviewIsCurrent = isCurrentPublicationReview\(reviewMemorialId, memorialId\)/);
  assert.match(panel, /const visibleState = reviewIsCurrent \? state : null/);
  assert.match(panel, /const visibleLoading = !reviewIsCurrent \|\| loading/);
  assert.match(panel, /const visibleNotice = reviewIsCurrent \? notice : ""/);
  assert.match(panel, /const visibleError = reviewIsCurrent \? error : ""/);
  assert.match(panel, /setReviewMemorialId\(memorialId\)/);
  assert.doesNotMatch(panel.slice(panel.indexOf("  return <section")), /\{state\.memorial\./);
});


test("ambiguous publication and withdrawal responses reconcile through the authoritative review", () => {
  assert.match(publicationRecoveryNotice("publish", true) ?? "", /lectura actual muestra el homenaje como público/);
  assert.match(publicationRecoveryNotice("withdraw", false) ?? "", /lectura actual muestra el homenaje como privado/);
  assert.equal(publicationRecoveryNotice("publish", false), null);
  assert.equal(publicationRecoveryNotice("withdraw", true), null);
  assert.equal(publicationRecoveryNotice("publish", null), null);
  const panel = readFileSync("src/components/memorials/MemorialPublicationPanel.tsx", "utf8");
  for (const operation of ["publish", "withdraw"]) {
    const start = panel.indexOf(operation === "publish" ? "async function publish()" : "async function withdraw()");
    const end = panel.indexOf(operation === "publish" ? "  const reviewIsCurrent" : "  async function publish()", start + 1);
    const body = panel.slice(start, end > start ? end : undefined);
    assert.match(body, /const refreshed = await refresh\(\)/);
    assert.ok(body.includes("publicationRecoveryNotice(\"" + operation + "\""));
    assert.match(body, /No se pudo verificar el estado actual/);
    assert.match(body, /contextId !== publicationContext\.current/);
  }
});


test("Hito 117 serializes duplicate publication and withdrawal clicks per memorial", () => {
  const panel = readFileSync("src/components/memorials/MemorialPublicationPanel.tsx", "utf8");
  assert.match(panel, /const activeOperationMemorialId = useRef<string \| null>\(null\)/);
  for (const operation of ["async function withdraw()", "async function publish()"]) {
    const start = panel.indexOf(operation);
    const end = panel.indexOf(operation === "async function withdraw()" ? "async function publish()" : "const reviewIsCurrent", start + operation.length);
    const body = panel.slice(start, end > start ? end : undefined);
    const confirmIndex = body.indexOf("window.confirm(");
    const lockIndex = body.indexOf("if (activeOperationMemorialId.current === memorialId) return;");
    const acquireIndex = body.indexOf("activeOperationMemorialId.current = memorialId;");
    const requestIndex = body.indexOf("await fetch(");
    assert.ok(confirmIndex >= 0 && confirmIndex < lockIndex, "user confirmation must happen before acquiring the operation lock");
    assert.ok(lockIndex < acquireIndex && acquireIndex < requestIndex, "lock must be acquired synchronously before the network request");
    assert.match(body, /finally \{[\s\S]*activeOperationMemorialId\.current === memorialId[\s\S]*activeOperationMemorialId\.current = null/);
  }
  assert.match(panel, /aria-busy=\{visibleBusy \|\| visibleLoading\}/);
});
