/* InMemori public story offline worker. Private routes are deliberately excluded. */
const VERSION = "inmemori-public-v1";
const PAGE_CACHE = VERSION + "-pages";
const MEDIA_CACHE = VERSION + "-media";
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const META_PREFIX = "/__inmemori_offline_meta__/";
const MEDIA_PREFIX = "/__inmemori_offline_media__/";
const STATIC_CACHE = VERSION + "-static";

function isSafeStaticAsset(raw) {
  try {
    const url = new URL(raw, self.location.origin);
    return url.origin === self.location.origin && !url.search && !url.hash &&
      (url.pathname.startsWith("/_next/static/css/") || url.pathname.startsWith("/_next/static/media/")) &&
      /^[a-z0-9._/-]+$/i.test(url.pathname.slice("/_next/static/".length)) &&
      !url.pathname.split("/").includes("..");
  } catch { return false; }
}
async function cacheStaticAssets(html) {
  const links = [...html.matchAll(/<link[^>]*href="([^"]+)"[^>]*>/gi)]
    .map(match => new URL(match[1].replaceAll("&amp;", "&"), self.location.origin).href)
    .filter(url => isSafeStaticAsset(url) && url.includes("/css/"));
  const cache = await caches.open(STATIC_CACHE);
  const queue = [...new Set(links)];
  const visited = new Set();
  while (queue.length) {
    const assetUrl = queue.shift();
    if (visited.has(assetUrl)) continue;
    visited.add(assetUrl);
    const response = await fetch(assetUrl, { credentials: "omit", cache: "no-store" });
    if (!response.ok) throw new Error("No se pudo guardar el diseño necesario para consultar la historia sin conexión.");
    const contentType = response.headers.get("content-type") || "";
    if (assetUrl.includes("/css/") && !contentType.includes("text/css")) throw new Error("La hoja de estilos de la historia no se pudo validar.");
    await cache.put(assetUrl, response.clone());
    if (assetUrl.includes("/css/")) {
      const css = await response.text();
      const referenced = [...css.matchAll(/url[(]([^)]*)[)]/gi)]
        .map(match => match[1].trim().replace(/^["']|["']$/g, ""))
        .map(raw => new URL(raw, assetUrl).href)
        .filter(url => isSafeStaticAsset(url) && url.includes("/media/"));
      queue.push(...referenced);
    }
  }
}

function validSlug(slug) { return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug.length <= 80; }
function isPublicPhoto(raw, host) {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && u.host === host && !u.search && !u.hash &&
      /^\/storage\/v1\/object\/public\/memorial-public\/[a-f0-9-]+\/[a-f0-9-]+\.(jpg|png|webp)$/i.test(u.pathname);
  } catch { return false; }
}
function mediaKey(url, version) { return MEDIA_PREFIX + encodeURIComponent(url) + (version ? "?v=" + encodeURIComponent(version) : ""); }
function photoMetaKey(key) {
  const url = new URL(key, self.location.origin);
  url.searchParams.set("meta", "1");
  return url.href;
}
async function cleanupPhotoEntries(slug, keepTransactionId) {
  const cache = await caches.open(MEDIA_CACHE);
  for (const key of await cache.keys()) {
    const keyUrl = new URL(key.url);
    if (!keyUrl.searchParams.has("meta") || keyUrl.pathname.startsWith(META_PREFIX)) continue;
    const entry = await cache.match(key);
    const meta = entry ? await entry.json().catch(() => null) : null;
    if (meta?.slug !== slug || (keepTransactionId && meta.transactionId === keepTransactionId)) continue;
    await cache.delete(key);
    keyUrl.searchParams.delete("meta");
    await cache.delete(keyUrl.href);
  }
}
async function cleanupStagedPhotoEntries(transactionId) {
  const cache = await caches.open(MEDIA_CACHE);
  for (const key of await cache.keys()) {
    const keyUrl = new URL(key.url);
    if (keyUrl.pathname.startsWith(META_PREFIX) || keyUrl.searchParams.get("v") !== transactionId) continue;
    if (keyUrl.searchParams.has("meta")) {
      await cache.delete(key);
      keyUrl.searchParams.delete("meta");
      await cache.delete(keyUrl.href);
    } else {
      await cache.delete(key);
      await cache.delete(photoMetaKey(key.url));
    }
  }
}
async function notify(client, payload) { if (client) client.postMessage(payload); }
async function removeProfile(slug) {
  const pages = await caches.open(PAGE_CACHE);
  const media = await caches.open(MEDIA_CACHE);
  await pages.delete(new URL("/m/" + slug, self.location.origin).href);
  const keys = await media.keys();
  for (const key of keys) {
    const response = await media.match(key);
    const meta = response ? await response.json().catch(() => null) : null;
    if (meta?.slug === slug) {
      await media.delete(key);
      const keyUrl = new URL(key.url);
      if (keyUrl.searchParams.has("meta")) {
        keyUrl.searchParams.delete("meta");
        await media.delete(keyUrl.href);
      }
    }
  }
}
async function profileStillPublic(slug) {
  try {
    const response = await fetch("/api/public/memorials/" + encodeURIComponent(slug) + "/status", {
      method: "GET", credentials: "omit", cache: "no-store", headers: { "Accept": "application/json" }
    });
    if (response.status === 404) return false;
    if (!response.ok) return null;
    const body = await response.json();
    if (body?.published !== true || body?.slug !== slug ||
        typeof body?.capsuleRevision !== "string" || typeof body?.condolenceRevision !== "string" ||
        typeof body?.mediaRevision !== "string" || typeof body?.familyRevision !== "string" ||
        typeof body?.contentRevision !== "string") return null;
    return {
      contentRevision: body.contentRevision, capsuleRevision: body.capsuleRevision,
      condolenceRevision: body.condolenceRevision, mediaRevision: body.mediaRevision,
      familyRevision: body.familyRevision
    };
  } catch { return null; }
}
async function saveProfile(slug, client) {
  if (!validSlug(slug)) throw new Error("Perfil no válido.");
  const status = await profileStillPublic(slug);
  if (!status) throw new Error(status === false ? "La historia ya no está publicada." : "No se pudo verificar la publicación de la historia. Conectate e intentá nuevamente.");
  const transactionId = crypto.randomUUID();
  const pageUrl = new URL("/m/" + slug, self.location.origin);
  const pages = await caches.open(PAGE_CACHE);
  const mediaCache = await caches.open(MEDIA_CACHE);
  const previousPage = await pages.match(pageUrl);
  const previousMeta = await mediaCache.match(META_PREFIX + slug);
  let pageCommitted = false;
  try {
    await notify(client, { type: "SAVE_PROGRESS", slug, progress: 10, message: "Verificando historia pública…" });
    const response = await fetch("/m/" + slug, { credentials: "omit", cache: "no-store", redirect: "error" });
    const type = response.headers.get("content-type") || "";
    if (response.status !== 200 || !type.includes("text/html") || response.headers.has("set-cookie")) throw new Error("El servidor no entregó un perfil público válido.");
    let html = await response.text();
    if (!html.includes('name="inmemori-public-profile" content="published"')) throw new Error("La página no confirmó que la historia esté publicada.");
    const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/i);
    const profileName = (titleMatch?.[1] || slug)
      .replace(/<[^>]*>/g, "")
      .replace(/\s*\|\s*[^|]+\s*·\s*InMemori$/i, "")
      .replaceAll("&amp;", "&").replaceAll("&quot;", '"').replaceAll("&#39;", "'")
      .replaceAll("&lt;", "<").replaceAll("&gt;", ">")
      .trim().slice(0, 160) || slug;
    const hostMatch = html.match(/<meta name="inmemori-storage-host" content="([^"]+)"/i);
    const storageHost = hostMatch?.[1];
    if (!storageHost || !/^[a-z0-9.-]+(?::[0-9]+)?$/i.test(storageHost)) throw new Error("No se pudo validar el origen de las fotografías.");
    const candidates = [...html.matchAll(/(?:src|href)="(https:[^"]+)"/g)].map(match => match[1].replaceAll("&amp;", "&"));
    const photoUrls = [...new Set(candidates)].filter(url => isPublicPhoto(url, storageHost));
    let done = 0;
    for (const url of photoUrls) {
      const photo = await fetch(url, { credentials: "omit", cache: "no-store", mode: "cors" });
      const photoType = photo.headers.get("content-type") || "";
      if (!photo.ok || !photoType.startsWith("image/") || photoType.includes("svg")) throw new Error("No se pudo guardar una fotografía autorizada. La copia anterior se conservó.");
      const local = mediaKey(url, transactionId);
      await mediaCache.put(local, photo.clone());
      await mediaCache.put(photoMetaKey(local), new Response(JSON.stringify({ slug, transactionId, savedAt: Date.now(), source: url }), { headers: { "Content-Type": "application/json" } }));
      html = html.split(url.replaceAll("&", "&amp;")).join(local);
      html = html.split(url).join(local);
      done++;
      await notify(client, { type: "SAVE_PROGRESS", slug, progress: 15 + Math.round(70 * done / Math.max(photoUrls.length, 1)), message: "Guardando fotografías autorizadas…" });
    }
    await cacheStaticAssets(html);
    const marker = '<meta name="inmemori-offline-saved-at" content="' + Date.now() + '">';
    html = html.replace("</head>", marker + "</head>");
    await notify(client, { type: "SAVE_PROGRESS", slug, progress: 95, message: "Finalizando y verificando vigencia…" });
    const finalStatus = await profileStillPublic(slug);
    if (!finalStatus || finalStatus.contentRevision !== status.contentRevision || finalStatus.capsuleRevision !== status.capsuleRevision || finalStatus.condolenceRevision !== status.condolenceRevision || finalStatus.mediaRevision !== status.mediaRevision || finalStatus.familyRevision !== status.familyRevision) {
      throw new Error("La historia cambió durante el guardado. Se conservó la copia anterior; volvé a intentar.");
    }
    await pages.put(pageUrl, new Response(html, {
      status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "X-InMemori-Offline": "public-profile" }
    }));
    pageCommitted = true;
    await mediaCache.put(META_PREFIX + slug, new Response(JSON.stringify({ slug, name: profileName, transactionId, contentRevision: status.contentRevision, capsuleRevision: status.capsuleRevision, condolenceRevision: status.condolenceRevision, mediaRevision: status.mediaRevision, familyRevision: status.familyRevision, savedAt: Date.now(), expiresAt: Date.now() + MAX_AGE_MS, photos: done }), { headers: { "Content-Type": "application/json" } }));
    // Confirm the new generation to the active client before collecting the previous one.
    await notify(client, { type: "SAVE_COMPLETE", slug, photos: done, expiresAt: Date.now() + MAX_AGE_MS });
    // The page and its manifest now point to the complete new generation. Old photos are safe to collect.
    await cleanupPhotoEntries(slug, transactionId).catch(() => {});
  } catch (error) {
    if (pageCommitted) {
      if (previousPage) await pages.put(pageUrl, previousPage).catch(() => {});
      else await pages.delete(pageUrl).catch(() => {});
      if (previousMeta) await mediaCache.put(META_PREFIX + slug, previousMeta).catch(() => {});
      else await mediaCache.delete(META_PREFIX + slug).catch(() => {});
    }
    await cleanupStagedPhotoEntries(transactionId).catch(() => {});
    throw error;
  }
}
async function listProfiles() {
  const cache = await caches.open(MEDIA_CACHE);
  const keys = await cache.keys();
  const result = [];
  for (const key of keys.filter(k => new URL(k.url).pathname.startsWith(META_PREFIX))) {
    const item = await (await cache.match(key)).json().catch(() => null);
    if (item?.slug) result.push(item);
  }
  return result;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}
async function offlineLibraryResponse(message) {
  const profiles = (await listProfiles()).filter(item => validSlug(String(item.slug || "")))
    .sort((a, b) => Number(b.savedAt || 0) - Number(a.savedAt || 0));
  const rows = profiles.map(profile => {
    const slug = profile.slug;
    const name = escapeHtml(typeof profile.name === "string" && profile.name ? profile.name : slug);
    const expires = Number.isFinite(profile.expiresAt) ? new Date(profile.expiresAt).toLocaleDateString("es-AR") : "sin fecha";
    const photos = Number.isInteger(profile.photos) && profile.photos >= 0 ? profile.photos : 0;
    return '<li class="item"><div><h2>' + name + '</h2><p>/' + escapeHtml(slug) + ' · ' + photos + ' fotografías · vence ' + escapeHtml(expires) + '</p></div><div class="actions"><a href="/m/' + slug + '">Abrir historia</a><a class="remove" href="/offline?delete=' + encodeURIComponent(slug) + '">Eliminar copia</a></div></li>';
  }).join("");
  const empty = '<p class="empty">Todavía no guardaste historias en este dispositivo. Abrí una historia pública con conexión y elegí «Guardar para ver sin señal».</p>';
  const html = '<!doctype html><html lang="es-AR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#FAF9F6"><title>Biblioteca sin conexión | InMemori</title><style>*{box-sizing:border-box}body{margin:0;padding:24px 16px;background:#FAF9F6;color:#0F172A;font:16px/1.6 Arial,sans-serif}main{max-width:720px;margin:0 auto}header{border-bottom:1px solid #e2e8f0;padding-bottom:18px}h1{font:600 30px/1.2 Georgia,serif;margin:8px 0}p{color:#475569}.item{list-style:none;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:16px;margin:12px 0;display:flex;gap:16px;align-items:center;justify-content:space-between;flex-wrap:wrap}.item h2{font:600 19px Georgia,serif;margin:0}.item p{font-size:12px;margin:6px 0 0}.actions{display:flex;gap:12px;flex-wrap:wrap}.actions a{display:inline-block;padding:10px 14px;border-radius:999px;background:#0F172A;color:#fff;text-decoration:none;font-size:13px}.actions .remove{background:#fff;color:#92400e;border:1px solid #fcd34d}.empty{background:#fff;padding:18px;border-radius:16px}.notice{color:#92400e;font-size:14px}footer{margin-top:24px;font-size:13px}a.back{color:#0F172A}</style></head><body><main><header><p>INMEMORI · CUIDADO DE TUS RECUERDOS</p><h1>Biblioteca sin conexión</h1><p>Historias públicas guardadas voluntariamente en este dispositivo.</p></header>' +
    (message ? '<p class="notice">' + escapeHtml(message) + '</p>' : '') +
    (profiles.length ? '<ul style="padding:0">' + rows + '</ul>' : empty) +
    '<footer><a class="back" href="/">Volver a InMemori</a></footer></main></body></html>';
  return new Response(html, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
async function offlineDeleteConfirmationResponse(slug) {
  const safeSlug = escapeHtml(slug);
  const html = '<!doctype html><html lang="es-AR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Eliminar copia local | InMemori</title><style>body{font:16px/1.6 Arial,sans-serif;background:#FAF9F6;color:#0F172A;padding:24px}main{max-width:520px;margin:10vh auto;background:#fff;border:1px solid #e2e8f0;border-radius:18px;padding:24px}a{display:inline-block;margin:10px 12px 0 0;padding:10px 16px;border-radius:999px;background:#0F172A;color:#fff;text-decoration:none}.cancel{background:#fff;color:#0F172A;border:1px solid #cbd5e1}</style></head><body><main><h1>¿Eliminar esta copia?</h1><p>Se quitará de este dispositivo la historia /' + safeSlug + ' y sus fotografías guardadas. La historia original no se modifica.</p><a href="/offline?confirmDelete=' + encodeURIComponent(slug) + '">Sí, eliminar copia</a><a class="cancel" href="/offline">Cancelar</a></main></body></html>';
  return new Response(html, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

async function cleanup() {
  for (const name of await caches.keys()) if (name.startsWith("inmemori-public-") && name !== PAGE_CACHE && name !== MEDIA_CACHE && name !== STATIC_CACHE) await caches.delete(name);
  const profiles = await listProfiles();
  for (const profile of profiles) {
    if (profile.expiresAt <= Date.now()) await removeProfile(profile.slug);
    else if (self.navigator?.onLine !== false) {
      const valid = await profileStillPublic(profile.slug);
      if (valid === false || (valid && (valid.contentRevision !== profile.contentRevision || valid.capsuleRevision !== profile.capsuleRevision || valid.condolenceRevision !== profile.condolenceRevision || valid.mediaRevision !== profile.mediaRevision || valid.familyRevision !== profile.familyRevision))) await removeProfile(profile.slug);
    }
  }
}
self.addEventListener("install", event => { event.waitUntil(self.skipWaiting()); });
self.addEventListener("activate", event => { event.waitUntil((async () => { await cleanup(); await self.clients.claim(); })()); });
self.addEventListener("message", event => {
  const data = event.data || {};
  const client = event.source;
  if (data.type === "SAVE_PROFILE") event.waitUntil(saveProfile(String(data.slug || ""), client).catch(error => notify(client, { type: "SAVE_ERROR", slug: data.slug, message: error instanceof Error ? error.message : "No se pudo guardar." })));
  if (data.type === "DELETE_PROFILE" && validSlug(String(data.slug || ""))) event.waitUntil(removeProfile(data.slug).then(() => notify(client, { type: "DELETE_COMPLETE", slug: data.slug })).catch(() => notify(client, { type: "DELETE_ERROR", slug: data.slug, message: "No se pudo eliminar la copia local. Intentá nuevamente." })));
  if (data.type === "LIST_PROFILES") event.waitUntil(listProfiles().then(profiles => notify(client, { type: "PROFILE_LIST", profiles })));
  if (data.type === "CLEANUP") event.waitUntil(cleanup().then(() => notify(client, { type: "CLEANUP_COMPLETE" })));
});
self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET") return;
  if (event.request.method === "GET" && url.origin === self.location.origin && isSafeStaticAsset(url.href)) {
    event.respondWith((async () => {
      const cache = await caches.open(STATIC_CACHE);
      try {
        const response = await fetch(event.request);
        if (response.ok) await cache.put(event.request, response.clone());
        return response;
      } catch {
        return (await cache.match(event.request)) || new Response("Recurso visual no disponible sin conexión.", {
          status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" }
        });
      }
    })());
    return;
  }
  if (url.origin === self.location.origin && url.pathname === "/offline") {
    event.respondWith((async () => {
      const confirmDelete = url.searchParams.get("confirmDelete");
      const deleteSlug = url.searchParams.get("delete");
      if (confirmDelete && validSlug(confirmDelete)) {
        await removeProfile(confirmDelete);
        return offlineLibraryResponse("La copia local fue eliminada. La historia original no se modificó.");
      }
      if (deleteSlug && validSlug(deleteSlug)) return offlineDeleteConfirmationResponse(deleteSlug);
      try {
        const response = await fetch(event.request);
        if (response.ok) return response;
      } catch {}
      return offlineLibraryResponse();
    })());
    return;
  }
  if (url.origin === self.location.origin && url.pathname.startsWith(MEDIA_PREFIX)) {
    event.respondWith((async () => (await caches.open(MEDIA_CACHE)).match(event.request) || fetch(event.request))());
    return;
  }
  if (url.origin === self.location.origin && /^\/m\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(url.pathname) && !url.search) {
    event.respondWith((async () => {
      const slug = url.pathname.slice(3);
      const cache = await caches.open(PAGE_CACHE);
      try {
        const response = await fetch(event.request);
        if (response.status === 404) await removeProfile(slug);
        return response;
      } catch {
        const cached = await cache.match(event.request);
        if (!cached) return new Response("Esta historia no está guardada en este dispositivo.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
        const stamp = Number((await cached.clone().text()).match(/name="inmemori-offline-saved-at" content="(\d+)"/)?.[1] || 0);
        if (!stamp || Date.now() - stamp > MAX_AGE_MS) { await removeProfile(slug); return new Response("La copia sin conexión venció. Conectate para volver a guardarla.", { status: 503 }); }
        return cached;
      }
    })());
  }
});
