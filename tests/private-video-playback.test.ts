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
  assert.match(route, /createSignedUrl\(job\.generated_video_storage_path, SIGNED_URL_TTL_SECONDS\)/);
  assert.match(route, /SIGNED_URL_TTL_SECONDS = 60/);
  assert.match(route, /private, no-store/);
  assert.match(route, /return response\(\{ url: signed\.signedUrl, expiresIn: SIGNED_URL_TTL_SECONDS \}\)/);
  assert.doesNotMatch(route, /return response\(\{[^}]*generated_video_storage_path/s);
});

test("public profile keeps the signed URL out of SSR/PWA cache and offers an owner-only playback request", () => {
  const page = read("src/app/m/[slug]/page.tsx");
  const component = read("src/components/memorials/PrivateMemorialVideoPlayback.tsx");
  const worker = read("public/sw.js");
  assert.match(page, /PrivateMemorialVideoPlayback/);
  assert.match(page, /memorial\.has_private_video/);
  assert.match(component, /credentials: "same-origin"/);
  assert.match(component, /cache: "no-store"/);
  assert.match(component, /<video controls playsInline preload="none"/);
  assert.match(component, /solo el titular autenticado/);
  assert.doesNotMatch(component, /localStorage|serviceWorker\.controller\.postMessage/);
  assert.doesNotMatch(worker, /private-video|memorial-videos/);
});
