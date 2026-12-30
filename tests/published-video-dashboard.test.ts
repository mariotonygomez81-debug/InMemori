import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

test("published dashboard video panel is read-only and receives the verified memorial identity", () => {
  const page = read("src/app/dashboard/create/[orderId]/page.tsx");
  const panel = read("src/components/memorials/RenderMemorialPanel.tsx");
  assert.match(page, /RenderMemorialPanel memorialId=\{memorial\.id\} slug=\{memorial\.slug\} published=\{published\}/);
  const draftEditor = read("src/components/memorials/EditMemorialForm.tsx");
  assert.match(draftEditor, /RenderMemorialPanel memorialId=\{memorial\.id\} slug=\{memorial\.slug\}/);
  assert.match(panel, /published = false/);
  assert.match(panel, /if \(published\) return;/);
  assert.ok(panel.includes('!published && <button type="button" disabled={busy || active || (job?.status === "completed" && !awaitingReview)}'));
  assert.match(panel, /!published && <section[\s\S]*?memorial-audio-title/);
  assert.ok(panel.includes('!published && !active && (job?.status !== "completed" || awaitingReview) && <fieldset'));
});

test("published dashboard offers owner-only private MP4 playback without caching signed URLs", () => {
  const panel = read("src/components/memorials/RenderMemorialPanel.tsx");
  const playback = read("src/components/memorials/PrivateMemorialVideoPlayback.tsx");
  assert.match(panel, /published && job\?\.status === "completed" && <PrivateMemorialVideoPlayback slug=\{slug\}/);
  assert.match(playback, /credentials: "same-origin"/);
  assert.match(playback, /cache: "no-store"/);
  assert.match(playback, /response\.status === 401/);
  assert.match(playback, /<video controls playsInline preload="none"/);
});
