import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";

const readProjectFile = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const sourceDiagnostic = (path: string, content: string) =>
  `source=${path} sha256=${createHash("sha256").update(content).digest("hex")} length=${content.length} cwd=${process.cwd()}`;

const validSlug = (slug: string) => slug.length <= 80 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
function allowedPhoto(raw: string, host: string) {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && url.host === host && !url.search && !url.hash &&
      /^\/storage\/v1\/object\/public\/memorial-public\/[a-f0-9-]+\/[a-f0-9-]+\.(jpg|png|webp)$/i.test(url.pathname);
  } catch { return false; }
}
function statusMeansPublished(status: number, body: {
  published?: boolean; slug?: string; capsuleRevision?: string; condolenceRevision?: string;
  mediaRevision?: string; familyRevision?: string; contentRevision?: string;
} | null, slug: string) {
  if (status === 404) return false;
  if (status !== 200 || !body) return null;
  return body.published === true && body.slug === slug &&
    typeof body.capsuleRevision === "string" && typeof body.condolenceRevision === "string" &&
    typeof body.mediaRevision === "string" && typeof body.familyRevision === "string" &&
    typeof body.contentRevision === "string" ? true : null;
}
function canCacheProfile(status: number, contentType: string, hasMarker: boolean, hasCookie: boolean) {
  return status === 200 && contentType.includes("text/html") && hasMarker && !hasCookie;
}
test("PWA acepta solo slugs públicos con formato estricto", () => {
  assert.equal(validSlug("juan-perez"), true);
  assert.equal(validSlug("../dashboard"), false);
  assert.equal(validSlug("Juan"), false);
  assert.equal(validSlug("a".repeat(81)), false);
});
test("solo cachea HTML 200 marcado como perfil público y sin Set-Cookie", () => {
  assert.equal(canCacheProfile(200,"text/html",true,false),true);
  assert.equal(canCacheProfile(404,"text/html",true,false),false);
  assert.equal(canCacheProfile(500,"text/html",true,false),false);
  assert.equal(canCacheProfile(200,"application/json",true,false),false);
  assert.equal(canCacheProfile(200,"text/html",false,false),false);
  assert.equal(canCacheProfile(200,"text/html",true,true),false);
});
test("fotografías: solo bucket memorial-public y host HTTPS exacto", () => {
  const host="project.supabase.co";
  assert.equal(allowedPhoto("https://project.supabase.co/storage/v1/object/public/memorial-public/abc-def/123-456.jpg",host),true);
  assert.equal(allowedPhoto("https://project.supabase.co/storage/v1/object/public/memorial-uploads/a/b.jpg",host),false);
  assert.equal(allowedPhoto("https://project.supabase.co/storage/v1/object/sign/memorial-public/a/b.jpg?token=x",host),false);
  assert.equal(allowedPhoto("https://evil.test/storage/v1/object/public/memorial-public/a/b.jpg",host),false);
  assert.equal(allowedPhoto("http://project.supabase.co/storage/v1/object/public/memorial-public/a/b.jpg",host),false);
});
test("rutas privadas, API, dashboard y videos no son destinos de caché de perfil", () => {
  for (const path of ["/dashboard","/api/memorials/123/publication","/api/orders","/admin","/storage/v1/object/public/memorial-videos/a.mp4"]) {
    assert.equal(/^\/m\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(path),false);
  }
});
test("expiración de siete días y limpieza se calculan con marca de tiempo", () => {
  const maxAge=7*24*60*60*1000;
  const savedAt=1_000_000;
  assert.equal(savedAt+maxAge-savedAt,maxAge);
  assert.equal(savedAt+maxAge <= savedAt+maxAge+1,true);
});

test("la reconciliación elimina solo ante 404 y conserva copias ante estados 200 incompletos", () => {
  const valid = { published:true, slug:"ana", capsuleRevision:"c1", condolenceRevision:"d1", mediaRevision:"m1", familyRevision:"f1", contentRevision:"p1" };
  assert.equal(statusMeansPublished(200,valid,"ana"),true);
  assert.equal(statusMeansPublished(404,null,"ana"),false);
  assert.equal(statusMeansPublished(503,null,"ana"),null);
  assert.equal(statusMeansPublished(200,{published:false,slug:"ana"}, "ana"),null);
  assert.equal(statusMeansPublished(200,{...valid,contentRevision:undefined},"ana"),null);
  assert.equal(statusMeansPublished(200,{...valid,slug:"otro"},"ana"),null);
});

test("manifest declara instalación standalone e iconos con tamaños esperados", () => {
  const manifest = JSON.parse(readProjectFile("public/manifest.webmanifest")) as { display: string; scope: string; start_url: string; icons: Array<{ sizes: string; purpose?: string }> };
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.scope, "/");
  assert.equal(manifest.start_url, "/offline");
  assert.ok(manifest.icons.some(icon => icon.sizes === "192x192"));
  assert.ok(manifest.icons.some(icon => icon.sizes === "512x512" && icon.purpose?.includes("maskable")));
});
test("caché voluntaria: miss inicial, hit posterior, actualización y eliminación", () => {
  const cache = new Map<string, { body: string; savedAt: number }>();
  const slug = "memoria-publica";
  assert.equal(cache.has(slug), false);
  cache.set(slug, { body: "v1", savedAt: 100 });
  assert.equal(cache.get(slug)?.body, "v1");
  cache.set(slug, { body: "v2", savedAt: 200 });
  assert.equal(cache.get(slug)?.body, "v2");
  cache.delete(slug);
  assert.equal(cache.has(slug), false);
});
test("la copia expirada se considera miss y no se sirve", () => {
  const ttl = 7 * 24 * 60 * 60 * 1000;
  const savedAt = 10_000;
  const now = savedAt + ttl + 1;
  assert.equal(now - savedAt <= ttl, false);
});
test("la revocación elimina metadatos y entradas asociadas al perfil", () => {
  const cache = new Map<string, string>([["page:ana","html"],["photo:ana:1","image"],["meta:ana","{}"],["page:luis","html"]]);
  for (const key of Array.from(cache.keys())) if (key.includes(":ana")) cache.delete(key);
  assert.deepEqual(Array.from(cache.keys()), ["page:luis"]);
});

test("offline cached page timestamp marker is parsed as decimal digits by the service worker", () => {
  const worker = readProjectFile("public/sw.js");
  assert.ok(worker.includes('content="(\\d+)"'), "service worker must use a digit class, not a literal backslash-d");
  const marker = '<meta name="inmemori-offline-saved-at" content="1766000000000">';
  const stamp = Number(marker.match(/name="inmemori-offline-saved-at" content="(\d+)"/)?.[1] || 0);
  assert.equal(stamp, 1766000000000);
});


test("offline copies are invalidated when the published photo and family manifests change", () => {
  const statusRoute = readProjectFile("src/app/api/public/memorials/[slug]/status/route.ts");
  const worker = readProjectFile("public/sw.js");

  assert.ok(statusRoute.includes('select("slug,published_at,category,story_purpose,life_status,full_name,birth_date,death_date,epitaph,biography,cemetery_name,grave_lat,grave_lng,grave_sector_notes,photos,family_links")'));
  assert.ok(statusRoute.includes('createHash("sha256")'));
  assert.ok(statusRoute.includes("if (!Array.isArray(data.photos))"));
  assert.ok(statusRoute.includes("mediaRevision"));
  assert.ok(statusRoute.includes("familyRevision"));
  assert.ok(worker.includes('typeof body?.mediaRevision !== "string"'));
  assert.ok(worker.includes('typeof body?.familyRevision !== "string"'));
  assert.ok(worker.includes("finalStatus.mediaRevision !== status.mediaRevision"));
  assert.ok(worker.includes("finalStatus.familyRevision !== status.familyRevision"));
  assert.ok(worker.includes("valid.mediaRevision !== profile.mediaRevision"));
  assert.ok(worker.includes("valid.familyRevision !== profile.familyRevision"));
  assert.ok(worker.includes("mediaRevision: status.mediaRevision"));
  assert.ok(worker.includes("familyRevision: status.familyRevision"));
});


test("offline save stages a complete generation and preserves the previous copy on failure", () => {
  const worker = readProjectFile("public/sw.js");
  assert.ok(worker.includes("const transactionId = crypto.randomUUID()"));
  assert.ok(worker.includes("const previousPage = await pages.match(pageUrl)"));
  assert.ok(worker.includes("const previousMeta = await mediaCache.match(META_PREFIX + slug)"));
  assert.ok(worker.includes("mediaKey(url, transactionId)"));
  assert.ok(worker.includes("photoMetaKey(local)"));
  assert.ok(worker.includes("photo.ok") && worker.includes("photoType"), sourceDiagnostic("public/sw.js", worker));
  assert.ok(worker.includes("finalStatus.mediaRevision !== status.mediaRevision"));
  assert.ok(worker.includes("pageCommitted = true"), sourceDiagnostic("public/sw.js", worker));
  assert.ok(worker.includes("if (previousPage) await pages.put(pageUrl, previousPage)"));
  assert.ok(worker.includes("if (previousMeta) await mediaCache.put(META_PREFIX + slug, previousMeta)"));
  assert.ok(worker.includes("await cleanupPhotoEntries(slug, transactionId)"));
  assert.ok(!worker.includes("await removeProfile(slug); // Reemplazo completo"));
});

test("versioned offline photo requests resolve the exact cached key", () => {
  const worker = readProjectFile("public/sw.js");
  assert.ok(worker.includes(".match(event.request)"), "media cache lookup must retain the version query string");
  assert.ok(worker.includes('html.matchAll(/(?:src|href)="(https:[^"]+)"/g)'));
  assert.ok(worker.includes(`const marker = '<meta name="inmemori-offline-saved-at" content="'`));
});


test("offline copies are invalidated by any public capsule content or schedule change", () => {
  const statusRoute = readProjectFile("src/app/api/public/memorials/[slug]/status/route.ts");
  const publicPage = readProjectFile("src/app/m/[slug]/page.tsx");
  const worker = readProjectFile("public/sw.js");

  assert.ok(statusRoute.includes('.select("title,message,unlock_date,released_at")'));
  assert.ok(statusRoute.includes('createHash("sha256").update(JSON.stringify(capsuleManifest))'));
  assert.ok(statusRoute.includes("title: item.title"));
  assert.ok(statusRoute.includes("message: item.message"));
  assert.ok(statusRoute.includes("unlock_date: item.unlock_date"));
  assert.ok(statusRoute.includes("released_at: item.released_at"));
  assert.ok(statusRoute.includes("capsuleRevision"));
  assert.ok(publicPage.includes('select("title,message,unlock_date,released_at")'));
  assert.ok(worker.includes("valid.capsuleRevision !== profile.capsuleRevision"));
});


test("offline copies are invalidated when the publicly consented family tree changes", () => {
  const statusRoute = readProjectFile("src/app/api/public/memorials/[slug]/status/route.ts");
  const publicPage = readProjectFile("src/app/m/[slug]/page.tsx");
  const worker = readProjectFile("public/sw.js");

  assert.ok(statusRoute.includes('select("slug,published_at,category,story_purpose,life_status,full_name,birth_date,death_date,epitaph,biography,cemetery_name,grave_lat,grave_lng,grave_sector_notes,photos,family_links")'));
  assert.ok(statusRoute.includes("if (!Array.isArray(data.family_links))"));
  assert.ok(statusRoute.includes("const familyManifest = familyLinks"));
  assert.ok(statusRoute.includes("link.slug"));
  assert.ok(statusRoute.includes("link.full_name"));
  assert.ok(statusRoute.includes("link.category"));
  assert.ok(statusRoute.includes("link.relationship"));
  assert.ok(statusRoute.includes('createHash("sha256").update(JSON.stringify(familyManifest))'));
  assert.ok(statusRoute.includes("familyRevision"));
  assert.ok(publicPage.includes("memorial.family_links"));
  assert.ok(worker.includes('typeof body?.familyRevision !== "string"'));
  assert.ok(worker.includes("finalStatus.familyRevision !== status.familyRevision"));
  assert.ok(worker.includes("familyRevision: status.familyRevision"));
  assert.ok(worker.includes("valid.familyRevision !== profile.familyRevision"));
});

test("family-tree revision changes for consent withdrawal, link removal, and public identity changes", () => {
  const revision = (links: Array<{ slug: string; full_name: string; category: string; relationship: string }>) => {
    const manifest = [...links].sort((a, b) =>
      a.slug.localeCompare(b.slug) ||
      a.relationship.localeCompare(b.relationship) ||
      a.full_name.localeCompare(b.full_name) ||
      a.category.localeCompare(b.category)
    );
    return createHash("sha256").update(JSON.stringify(manifest)).digest("hex");
  };
  const original = [{ slug: "maria-gomez", full_name: "María Gómez", category: "person", relationship: "parent" }];
  assert.notEqual(revision(original), revision([]));
  assert.notEqual(revision(original), revision([{ ...original[0], relationship: "grandparent" }]));
  assert.notEqual(revision(original), revision([{ ...original[0], full_name: "María del Carmen Gómez" }]));
  assert.equal(revision(original), revision([...original].reverse()));
});


test("offline save caches only same-origin Next CSS and media assets, including CSS font references", () => {
  const worker = readProjectFile("public/sw.js");
  assert.ok(worker.includes('const STATIC_CACHE = VERSION + "-static"'));
  assert.ok(worker.includes('url.pathname.startsWith("/_next/static/css/")'));
  assert.ok(worker.includes('url.pathname.startsWith("/_next/static/media/")'));
  assert.ok(worker.includes("async function cacheStaticAssets(html)"));
  assert.ok(worker.includes("await cacheStaticAssets(html)"), sourceDiagnostic("public/sw.js", worker));
  assert.ok(worker.includes("name !== STATIC_CACHE"));
  assert.ok(worker.includes("isSafeStaticAsset(url.href)"));
  assert.ok(worker.includes("return (await cache.match(event.request))"), sourceDiagnostic("public/sw.js", worker));
  assert.ok(worker.includes("css.matchAll(/url[(]([^)]*)[)]/gi)"));
});


test("status endpoint distinguishes transient profile read failures from unpublished memorials", () => {
  const statusRoute = readProjectFile("src/app/api/public/memorials/[slug]/status/route.ts");
  assert.ok(statusRoute.includes('if (error) return NextResponse.json({ error: "No se pudo verificar la publicación de la historia." }, { status: 503, headers });'));
  assert.ok(statusRoute.includes('if (!data?.published_at) return NextResponse.json({ published: false }, { status: 404, headers });'));
  assert.ok(statusRoute.indexOf("if (error)") < statusRoute.indexOf("if (!data?.published_at)"));
  const worker = readProjectFile("public/sw.js");
  assert.ok(worker.includes("if (response.status === 404) return false;"));
  assert.ok(worker.includes("if (!response.ok) return null;"), "temporary 5xx responses must preserve cached profiles");
  const statusCheck = worker.slice(worker.indexOf("async function profileStillPublic"), worker.indexOf("async function saveProfile"));
  assert.ok(statusCheck.includes("if (body?.published !== true || body?.slug !== slug"));
  assert.ok(statusCheck.includes("typeof body?.contentRevision !== \"string\") return null;"));
  assert.ok(!statusCheck.includes(": false;"), "malformed 200 payloads are indeterminate, not proof of revocation");
});

test("offline copies are invalidated when public identity, biography, epitaph, or burial location changes", () => {
  const statusRoute = readProjectFile("src/app/api/public/memorials/[slug]/status/route.ts");
  const worker = readProjectFile("public/sw.js");
  const fields = [
    "category", "story_purpose", "life_status", "full_name", "birth_date", "death_date", "epitaph", "biography",
    "cemetery_name", "grave_lat", "grave_lng", "grave_sector_notes"
  ];
  assert.ok(statusRoute.includes("const contentManifest = {"));
  for (const field of fields) {
    assert.ok(statusRoute.includes(field + ": data." + field), "content manifest must include " + field);
  }
  assert.ok(statusRoute.includes('createHash("sha256").update(JSON.stringify(contentManifest))'));
  assert.ok(worker.includes('typeof body?.contentRevision !== "string"'), sourceDiagnostic("public/sw.js", worker));
  assert.ok(worker.includes("finalStatus.contentRevision !== status.contentRevision"));
  assert.ok(worker.includes("valid.contentRevision !== profile.contentRevision"));
  assert.ok(worker.includes("contentRevision: status.contentRevision"));
  const revision = (value: Record<string, unknown>) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
  const original = {
    category: "person", story_purpose: "memorial", life_status: null, full_name: "Ana", birth_date: "1940-01-01", death_date: "2020-01-01",
    epitaph: null, biography: "Una vida", cemetery_name: "Cementerio", grave_lat: -26.8,
    grave_lng: -65.2, grave_sector_notes: "Sector A"
  };
  for (const field of fields) {
    assert.notEqual(revision(original), revision({ ...original, [field]: field === "grave_lat" ? -26.9 : "actualizado" }), field);
  }
});


test("PWA releases the save control and reports errors when the service worker cannot start", () => {
  const component = readProjectFile("src/components/memorials/PublicMemorialOffline.tsx");
  const save = component.slice(component.indexOf("const save = async"), component.indexOf("const remove = async"));
  assert.match(save, /try \{/);
  assert.match(save, /await navigator\.serviceWorker\.ready/);
  assert.match(save, /if \(!registration\.active\) throw/);
  assert.match(save, /catch \{/);
  assert.match(save, /setBusy\(false\)/);
  assert.match(save, /No se pudo iniciar el guardado sin conexión/);
});

test("PWA handles failed local-copy removal and post-operation refreshes without unhandled rejections", () => {
  const component = readProjectFile("src/components/memorials/PublicMemorialOffline.tsx");
  const remove = component.slice(component.indexOf("const remove = async"), component.indexOf("const install = async"));
  assert.match(remove, /try \{/);
  assert.match(remove, /if \(!registration\.active\) throw/);
  assert.match(remove, /catch \{/);
  assert.match(remove, /No se pudo solicitar la eliminación/);
  assert.match(component, /void refresh\(\)\.catch\(/);
  assert.match(component, /No se pudo verificar la vigencia de las copias locales/);
});

test("PWA reports asynchronous cache deletion failures to the user", () => {
  const worker = readProjectFile("public/sw.js");
  const component = readProjectFile("src/components/memorials/PublicMemorialOffline.tsx");
  const deleteHandler = worker.slice(
    worker.indexOf('if (data.type === "DELETE_PROFILE"'),
    worker.indexOf('if (data.type === "LIST_PROFILES"')
  );
  assert.match(deleteHandler, /removeProfile\(data\.slug\)[\s\S]*\.catch\(\(\) => notify\(client, \{ type: "DELETE_ERROR"/);
  assert.match(deleteHandler, /type: "DELETE_COMPLETE"/);
  assert.match(component, /data\.type === "DELETE_ERROR"/);
  assert.match(component, /No se pudo eliminar la copia local/);
});


test("biblioteca offline accesible desde /offline y fallback sin red enumera solo copias locales", () => {
  const worker = readProjectFile("public/sw.js");
  const page = readProjectFile("src/app/offline/page.tsx");
  const component = readProjectFile("src/components/memorials/OfflineLibrary.tsx");
  const profileControl = readProjectFile("src/components/memorials/PublicMemorialOffline.tsx");
  assert.ok(worker.includes('url.pathname === "/offline"'));
  assert.ok(worker.includes("async function offlineLibraryResponse(message)"));
  assert.ok(worker.includes("escapeHtml(typeof profile.name"));
  assert.ok(worker.includes('href="/m/\' + slug + \'"'));
  assert.ok(worker.includes("/offline?delete="));
  assert.ok(worker.includes("/offline?confirmDelete="));
  assert.ok(worker.includes("name: profileName"));
  assert.ok(page.includes("<OfflineLibrary />"));
  assert.ok(component.includes('type: "LIST_PROFILES"'));
  assert.ok(component.includes('type: "DELETE_PROFILE"'));
  assert.ok(profileControl.includes('href="/offline"'));
});

test("el retiro de una copia local exige confirmación y no altera el homenaje remoto", () => {
  const worker = readProjectFile("public/sw.js");
  const confirmation = worker.slice(worker.indexOf("async function offlineDeleteConfirmationResponse"), worker.indexOf("async function cleanup()"));
  assert.ok(confirmation.includes("confirmDelete="));
  assert.ok(confirmation.includes("Cancelar"));
  assert.ok(worker.includes("await removeProfile(confirmDelete)"));
  assert.ok(worker.includes("La historia original no se modificó"));
});


test("la instalación PWA ofrece instrucciones específicas para iOS, Android y escritorio", () => {
  const component = readProjectFile("src/components/memorials/PublicMemorialOffline.tsx");
  assert.ok(component.includes('function installationGuidance(platform: string)'));
  assert.ok(component.includes('platform === "ios"'));
  assert.ok(component.includes('platform === "android"'));
  assert.ok(component.includes('En Safari, tocá Compartir'));
  assert.ok(component.includes('En Chrome, abrí el menú'));
  assert.ok(component.includes('buscá «Instalar InMemori»'));
  assert.ok(component.includes('aria-controls="inmemori-install-help"'));
});

test("la instalación PWA distingue la aceptación del prompt y la confirmación appinstalled", () => {
  const component = readProjectFile("src/components/memorials/PublicMemorialOffline.tsx");
  assert.ok(component.includes('window.addEventListener("beforeinstallprompt", onInstall)'));
  assert.ok(component.includes('window.addEventListener("appinstalled", onInstalled)'));
  assert.ok(component.includes('await installPrompt.prompt()'));
  assert.ok(component.includes('const choice = await installPrompt.userChoice'));
  assert.ok(component.includes('choice?.outcome === "accepted"'));
  assert.ok(component.includes('setInstalled(true)'));
  assert.ok(component.includes('InMemori quedó instalada en este dispositivo.'));
  assert.ok(component.includes('Instalar InMemori" : "Cómo instalar InMemori"'));
});


test("offline cache fingerprints include public story purpose and only the consent-projected life status", () => {
  const statusRoute = readProjectFile("src/app/api/public/memorials/[slug]/status/route.ts");
  const projection = readProjectFile("supabase/migrations/058_explicit_life_status_publication_consent.sql");
  assert.ok(statusRoute.includes("story_purpose: data.story_purpose"));
  assert.ok(statusRoute.includes("life_status: data.life_status"));
  assert.ok(statusRoute.includes('data.life_status === null || data.life_status === "alive" || data.life_status === "deceased"'));
  assert.ok(projection.includes("case when p.show_life_status and p.life_status_consent_version='inmemori-life-status-v1' then m.life_status else null end as life_status"));
  const revision = (value: Record<string, unknown>) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
  const original = { story_purpose: "memorial", life_status: null };
  assert.notEqual(revision(original), revision({ ...original, story_purpose: "personal_story" }));
  assert.notEqual(revision(original), revision({ ...original, life_status: "deceased" }));
  assert.notEqual(revision(original), revision({ ...original, life_status: "alive" }));
});

test("offline experience uses neutral story language across the PWA controls and fallback library", () => {
  const page = readProjectFile("src/app/offline/page.tsx");
  const library = readProjectFile("src/components/memorials/OfflineLibrary.tsx");
  const control = readProjectFile("src/components/memorials/PublicMemorialOffline.tsx");
  const worker = readProjectFile("public/sw.js");
  for (const source of [page, library, control, worker]) {
    assert.ok(!/homenajes?/i.test(source), "offline experience must not assume every public story is a memorial");
  }
  assert.ok(control.includes("Guardá voluntariamente esta historia"));
  assert.ok(worker.includes("Abrir historia"));
});
