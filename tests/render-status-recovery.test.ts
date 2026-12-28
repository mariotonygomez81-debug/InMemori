import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("render status refresh preserves the last confirmed job on a transient read failure", () => {
  const source = readFileSync("src/components/memorials/RenderMemorialPanel.tsx", "utf8");
  const start = source.indexOf("const loadLatest = useCallback");
  const end = source.indexOf("const loadAudioTracks", start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const loadLatest = source.slice(start, end);
  assert.doesNotMatch(loadLatest, /setJob\(null\)/);
  assert.doesNotMatch(loadLatest, /setLoading\(true\)/);
  assert.match(loadLatest, /if \(queryError\)[\s\S]*?setStatusError\([\s\S]*?setLoading\(false\)/);
  assert.match(loadLatest, /const nextJob = data[\s\S]*?setJob\(nextJob\)/);
});

test("render status error explains that a retained job is only the last confirmed state", () => {
  const source = readFileSync("src/components/memorials/RenderMemorialPanel.tsx", "utf8");
  assert.match(source, /Último estado confirmado: \{statusLabels\[job\.status\]\} \(\{job\.progress\}%\)/);
  assert.match(source, /no pudimos verificar si hubo cambios posteriores/);
  assert.match(source, /Reintentar lectura/);
});

test("render status successful empty read still replaces the previous job with the empty result", () => {
  const source = readFileSync("src/components/memorials/RenderMemorialPanel.tsx", "utf8");
  const start = source.indexOf("const nextJob = data as unknown as RenderJob | null;");
  assert.notEqual(start, -1);
  assert.match(source.slice(start, start + 180), /setJob\(nextJob\)/);
});


test("render status ignores stale reads and realtime events after switching memorials", () => {
  const source = readFileSync("src/components/memorials/RenderMemorialPanel.tsx", "utf8");
  const start = source.indexOf("const loadLatest = useCallback");
  const end = source.indexOf("const loadAudioTracks", start);
  const loadLatest = source.slice(start, end);
  assert.match(loadLatest, /const requestId = \+\+latestRequest\.current/);
  assert.match(loadLatest, /if \(requestId !== latestRequest\.current\) return;/);
  const effectStart = source.indexOf("useEffect(() => {");
  const effectEnd = source.indexOf("async function uploadAudio", effectStart);
  const effect = source.slice(effectStart, effectEnd);
  assert.match(effect, /setJob\(null\)/);
  assert.match(effect, /if \(active && payload\.new/);
  assert.match(effect, /if \(active && payload\.new[\s\S]*?latestRequest\.current \+= 1[\s\S]*?setJob\(current =>/);
  assert.match(effect, /setJob\(current =>[\s\S]*?void loadLatest\(\);/);
  assert.match(effect, /latestRequest\.current \+= 1/);
});


test("memorial audio reads and mutations cannot leak stale results into another memorial", () => {
  const source = readFileSync("src/components/memorials/RenderMemorialPanel.tsx", "utf8");
  const audioLoaderStart = source.indexOf("const loadAudioTracks = useCallback");
  const effectStart = source.indexOf("useEffect(() => {");
  const uploadStart = source.indexOf("async function uploadAudio");
  const retireStart = source.indexOf("async function retireAudio");
  const enqueueStart = source.indexOf("async function enqueueRender");
  const retryStart = source.indexOf("async function retryYouTube");
  const activeStart = source.indexOf("const active = Boolean");
  assert.ok([audioLoaderStart, effectStart, uploadStart, retireStart, enqueueStart, retryStart, activeStart].every(index => index >= 0));
  const audioLoader = source.slice(audioLoaderStart, effectStart);
  const effect = source.slice(effectStart, uploadStart);
  const mutations = [
    source.slice(uploadStart, retireStart),
    source.slice(retireStart, enqueueStart),
    source.slice(enqueueStart, retryStart),
    source.slice(retryStart, activeStart),
  ];
  assert.match(audioLoader, /const requestId = \+\+latestAudioTracksRequest\.current/);
  assert.match(audioLoader, /contextId !== memorialContext\.current \|\| requestId !== latestAudioTracksRequest\.current/);
  assert.match(audioLoader, /finally \{ if \(contextId === memorialContext\.current && requestId === latestAudioTracksRequest\.current\) setAudioTracksLoading\(false\); \}/);
  assert.match(effect, /setAudioTracks\(\[\]\)/);
  assert.match(effect, /setAudioOptions\(DEFAULT_RENDER_AUDIO_OPTIONS\)/);
  assert.match(effect, /if \(!active\) return;\s*setRealtimeState\(status\)/);
  assert.match(effect, /latestAudioTracksRequest\.current \+= 1/);
  assert.equal(mutations.every(section => /const contextId = memorialContext\.current/.test(section) && /contextId !== memorialContext\.current/.test(section)), true);
  const retry = mutations[3];
  assert.match(retry, /if \(rpcError \|\| !data\)[\s\S]*?await loadLatest\(\);\s*if \(contextId !== memorialContext\.current\) return;\s*setError\(/);
  assert.match(effect, /setAudioError\(""\)/);
  assert.match(effect, /setAudioMessage\(""\)/);
});
