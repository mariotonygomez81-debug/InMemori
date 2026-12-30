import { clampVideoPosition, formatVideoTime } from "../src/lib/video-playback-controls";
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
  assert.match(panel, /!published && <button type="button" disabled=\{busy \|\| active \|\| job\?\.status === "completed"\}/);
  assert.match(panel, /!published && <section[\s\S]*?memorial-audio-title/);
  assert.match(panel, /!published && !active && job\?\.status !== "completed" && <fieldset/);
});

test("published dashboard offers owner-only private MP4 playback without caching signed URLs", () => {
  const panel = read("src/components/memorials/RenderMemorialPanel.tsx");
  const playback = read("src/components/memorials/PrivateMemorialVideoPlayback.tsx");
  assert.match(panel, /published && job\?\.status === "completed" && <PrivateMemorialVideoPlayback slug=\{slug\}/);
  assert.match(playback, /credentials: "same-origin"/);
  assert.match(playback, /cache: "no-store"/);
  assert.match(playback, /response\.status === 401/);
  assert.match(playback, /<VideoPreviewPlayer src=\{url\} onRenew=\{requestPlayback\}/);
});


test("unpublished completed videos can be reviewed in the editor", () => {
  const panel = read("src/components/memorials/RenderMemorialPanel.tsx");
  const route = read("src/app/api/memorials/[id]/render/route.ts");
  assert.ok(panel.includes('!published && job?.status === "completed"'));
  assert.ok(panel.includes('body: JSON.stringify({ action: "preview", jobId: job.id })'));
  assert.ok(panel.includes("<VideoPreviewPlayer src={previewUrl}"));
  assert.ok(panel.includes("previewVersion.current"));
  assert.ok(route.includes('action: z.literal("preview")'));
  assert.ok(route.includes('.eq("id", previewRequest.data.jobId).eq("memorial_id", memorial.id)'));
  assert.ok(route.includes('createSignedUrl(completed.generated_video_storage_path, 60)'));
});


test("formats playback time and bounds seeks", () => {
  assert.equal(formatVideoTime(65.9), "1:05");
  assert.equal(formatVideoTime(3661), "1:01:01");
  assert.equal(formatVideoTime(Number.NaN), "0:00");
  assert.equal(clampVideoPosition(-10, 30), 0);
  assert.equal(clampVideoPosition(99, 30), 29.9);
  assert.equal(clampVideoPosition(4, Number.NaN), 4);
});

test("player exposes renewal with position, speed and seek controls", () => {
  const player = read("src/components/memorials/VideoPreviewPlayer.tsx");
  assert.ok(player.includes("resume.current = saved"));
  assert.ok(player.includes("clampVideoPosition(saved.position"));
  assert.ok(player.includes("element.playbackRate ="));
  assert.ok(player.includes("skip(-10)"));
  assert.ok(player.includes("skip(10)"));
});
