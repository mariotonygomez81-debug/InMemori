import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

test("private MP4 playback requires the authenticated owner, published memorial and verified video plan", () => {
  const route = read("src/app/api/memorials/by-slug/[slug]/private-video/route.ts");
  assert.match(route, /session\.auth\.getUser\(\)/);
  assert.match(route, /\.eq\("user_id", user\.id\)/);
  assert.match(route, /memorial\.is_public !== true/);
  assert.match(route, /memorial\.is_preview_draft !== false/);
  assert.match(route, /isPaidOrder\(/);
  assert.match(route, /planIncludesVideo\(plan\.slug\)/);
  assert.match(route, /youtube_video|generated_video_storage_path/);
});

test("private video links are short-lived, path-bound and never expose Storage paths", () => {
  const route = read("src/app/api/memorials/by-slug/[slug]/private-video/route.ts");
  assert.match(route, /safeVideoPath\(job\.generated_video_storage_path, memorial\.id, job\.id\)/);
  assert.match(route, /createSignedUrl\(job\.generated_video_storage_path, PRIVATE_VIDEO_SIGNED_URL_TTL_SECONDS\)/);
  const ttl = read("src/lib/private-video-playback.ts");
  assert.match(ttl, /PRIVATE_VIDEO_SIGNED_URL_TTL_SECONDS = 60/);
  assert.match(route, /private, no-store/);
  assert.match(route, /return response\(\{ url: signed\.signedUrl, expiresIn: PRIVATE_VIDEO_SIGNED_URL_TTL_SECONDS \}\)/);
  assert.doesNotMatch(route, /return response\(\{\s*generated_video_storage_path/);
});

test("public profile keeps the signed URL out of SSR/PWA cache and offers an owner-only playback request", () => {
  const page = read("src/app/m/[slug]/page.tsx");
  const component = read("src/components/memorials/PrivateMemorialVideoPlayback.tsx");
  const worker = read("public/sw.js");
  assert.match(page, /PrivateMemorialVideoPlayback/);
  assert.match(page, /memorial\.has_private_video/);
  assert.match(component, /credentials: "same-origin"/);
  assert.match(component, /cache: "no-store"/);
  assert.match(component, /<VideoPreviewPlayer src=\{url\} onRenew=\{requestPlayback\}/);
  assert.match(component, /solo el titular autenticado/i);
  assert.match(component, /response\.status === 401/);
  assert.match(component, /loginRequired && loginSlug === slug && <Link href=/);
  assert.match(component, /Iniciar sesión como titular y volver al homenaje/);
  assert.doesNotMatch(component, /localStorage|serviceWorker\.controller\.postMessage/);
  assert.doesNotMatch(worker, /private-video|memorial-videos/);
});

test("login accepts only a validated public memorial as a safe continuation destination", () => {
  const login = read("src/app/login/page.tsx");
  assert.ok(login.includes('if (/^\\/m\\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) return value;'));
});

test("private video plan lookup failures are retryable and distinct from genuine plan ineligibility", () => {
  const route = read("src/app/api/memorials/by-slug/[slug]/private-video/route.ts");
  const lookupError = route.indexOf('if (planError) return response({ error: "No se pudo verificar el plan contratado." }, 503)');
  const planEligibility = route.indexOf('if (!planRow || !plan || !planIncludesVideo(plan.slug)');
  assert.ok(lookupError >= 0, "transient plan read failures must return 503");
  assert.ok(planEligibility > lookupError, "plan eligibility must be evaluated only after a successful read");
  const eligibilityBranch = route.slice(planEligibility, route.indexOf("const { data: job", planEligibility));
  assert.ok(eligibilityBranch.includes('return response({ error: "El plan contratado no habilita el video homenaje." }, 403)'));
  assert.doesNotMatch(eligibilityBranch, /planError/);
});


test("private video playback links expire after 60 seconds and can be renewed on demand", () => {
  const ttl = read("src/lib/private-video-playback.ts");
  const component = read("src/components/memorials/PrivateMemorialVideoPlayback.tsx");
  assert.ok(ttl.includes("PRIVATE_VIDEO_SIGNED_URL_TTL_SECONDS = 60;"));
  assert.match(component, /Reproducir MP4 privado/);
  assert.match(component, /onRenew=\{requestPlayback\}/);
  const player = read("src/components/memorials/VideoPreviewPlayer.tsx");
  assert.match(player, /Renovar enlace y conservar posición/);
  assert.match(component, /setUrl\(""/);
  assert.match(component, /cache: "no-store"/);
});


test("private playback discards signed URLs and auth results from a previous memorial", () => {
  const component = read("src/components/memorials/PrivateMemorialVideoPlayback.tsx");
  assert.match(component, /const requestVersion = useRef\(0\)/);
  assert.match(component, /const requestedSlug = slug/);
  assert.match(component, /version !== requestVersion\.current/);
  assert.match(component, /if \(version === requestVersion\.current\) setBusy\(false\)/);
  assert.match(component, /setPlaybackSlug\(requestedSlug\)/);
  assert.match(component, /playbackSlug === slug/);
  assert.match(component, /loginSlug === slug/);
  assert.ok(component.includes('setUrl(""); setPlaybackSlug(null)'));
  assert.ok(component.includes("return () => { requestVersion.current += 1; }"));
});
