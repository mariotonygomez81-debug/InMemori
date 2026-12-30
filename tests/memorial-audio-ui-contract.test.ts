import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { isMemorialAudioFeatureEnabled } from "../src/lib/memorial-audio-feature";
import { renderAudioOptionsSchema } from "../src/lib/render-audio-options";

const component = readFileSync(join(process.cwd(), "src/components/memorials/RenderMemorialPanel.tsx"), "utf8");
const renderRoute = readFileSync(join(process.cwd(), "src/app/api/memorials/[id]/render/route.ts"), "utf8");
const featureGate = readFileSync(join(process.cwd(), "src/lib/memorial-audio-feature.ts"), "utf8");

test("custom audio feature stays closed until a separately authorized infrastructure release", () => {
  const enabled = process.env.INMEMORI_MEMORIAL_AUDIO_ENABLED;
  const ready = process.env.INMEMORI_MEMORIAL_AUDIO_STORAGE_READY;
  try {
    delete process.env.INMEMORI_MEMORIAL_AUDIO_ENABLED;
    delete process.env.INMEMORI_MEMORIAL_AUDIO_STORAGE_READY;
    assert.equal(isMemorialAudioFeatureEnabled(), false);
    process.env.INMEMORI_MEMORIAL_AUDIO_ENABLED = "true";
    assert.equal(isMemorialAudioFeatureEnabled(), false);
    process.env.INMEMORI_MEMORIAL_AUDIO_STORAGE_READY = "true";
    assert.equal(isMemorialAudioFeatureEnabled(), false);
    assert.match(featureGate, /MEMORIAL_AUDIO_INFRASTRUCTURE_RELEASED = false/);
    assert.match(featureGate, /INMEMORI_MEMORIAL_AUDIO_ENABLED.*true/);
    assert.match(featureGate, /INMEMORI_MEMORIAL_AUDIO_STORAGE_READY.*true/);
  } finally {
    if (enabled === undefined) delete process.env.INMEMORI_MEMORIAL_AUDIO_ENABLED; else process.env.INMEMORI_MEMORIAL_AUDIO_ENABLED = enabled;
    if (ready === undefined) delete process.env.INMEMORI_MEMORIAL_AUDIO_STORAGE_READY; else process.env.INMEMORI_MEMORIAL_AUDIO_STORAGE_READY = ready;
  }
});

test("UI makes no private audio catalog request while the feature is disabled or the memorial is published", () => {
  assert.match(component, /if \(!audioFeatureEnabled \|\| published\) \{ setAudioTracks\(\[\]\); setAudioTracksLoading\(false\); return; \}/);
  assert.match(component, /if \(audioFeatureEnabled && !published\) void loadAudioTracks\(\);/);
  assert.match(component, /if \(!file \|\| !audioFeatureEnabled \|\| published \|\| active\) return;/);
  assert.match(component, /if \(!audioFeatureEnabled \|\| published \|\| active\) return;/);
  assert.match(component, /\{!published && <section className="space-y-3 rounded-xl border border-slate\/10 bg-white p-4" aria-labelledby="memorial-audio-title">/);
});

test("enabled UI uploads, lists and retires private tracks without exposing storage details", () => {
  assert.match(component, /form\.append\("file", file\)/);
  assert.match(component, /method: "POST", body: form/);
  assert.match(component, /method: "DELETE"/);
  assert.match(component, /trackId=\$\{encodeURIComponent\(trackId\)\}/);
  assert.match(component, /track\.is_selected/);
  assert.doesNotMatch(component, /storage_path|content_sha256|createSignedUrl/);
});

test("render request binds per-job custom music to the selected track UUID and stays gated off", () => {
  assert.match(component, /JSON\.stringify\(\{ \.\.\.audioOptions, visual_style: visualStyle, new_version: newVersion \}\)/);
  assert.match(component, /music_track_id: track\.id/);
  assert.match(renderRoute, /audioOptions\.music_track === "memorial_track" && !isMemorialAudioFeatureEnabled\(\)/);
  assert.equal(renderAudioOptionsSchema.safeParse({voice_id:"es-AR-ElenaNeural",include_narration:true,music_track:"memorial_track",music_track_id:"123e4567-e89b-42d3-a456-426614174000"}).success,true);
});

test("render status read failures never masquerade as an empty job list and can be retried", () => {
  assert.match(component, /const \[statusError, setStatusError\] = useState\(""\)/);
  const loadLatest = component.slice(component.indexOf("const loadLatest = useCallback"), component.indexOf("const loadAudioTracks"));
  assert.doesNotMatch(loadLatest, /setJob\(null\)/);
  assert.match(loadLatest, /const \{ data, error: queryError \}/);
  assert.match(loadLatest, /if \(queryError\) \{[\s\S]*?setStatusError\([\s\S]*?setLoading\(false\);[\s\S]*?return;/);
  assert.match(component, /: statusError \? \([\s\S]*?Reintentar lectura[\s\S]*?\) : job \?/);
  assert.match(component, /Último estado confirmado: \{statusLabels\[job\.status\]\}/);
  assert.doesNotMatch(component, /if \(queryError\) \{ setError\("No se pudo consultar el estado del video\."\); return; \}/);
});
