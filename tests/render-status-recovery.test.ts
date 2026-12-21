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
  assert.match(effect, /latestRequest\.current \+= 1/);
});
