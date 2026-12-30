import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_RENDER_AUDIO_OPTIONS, renderAudioOptionsSchema } from "../src/lib/render-audio-options";

test("audio options accept supported voices and explicit toggles", () => {
  assert.equal(renderAudioOptionsSchema.safeParse(DEFAULT_RENDER_AUDIO_OPTIONS).success, true);
  assert.equal(renderAudioOptionsSchema.safeParse({voice_id:"es-AR-TomasNeural",include_narration:false,music_track:"default_instrumental"}).success,true);
});

test("audio options accept a private memorial track by UUID only", () => {
  assert.equal(renderAudioOptionsSchema.safeParse({voice_id:"es-AR-ElenaNeural",include_narration:true,music_track:"memorial_track",music_track_id:"123e4567-e89b-42d3-a456-426614174000"}).success,true);
  for (const value of [
    {voice_id:"es-AR-ElenaNeural",include_narration:true,music_track:"memorial_track"},
    {voice_id:"es-AR-ElenaNeural",include_narration:true,music_track:"memorial_track",music_track_id:"/private/path.mp3"},
    {voice_id:"es-AR-ElenaNeural",include_narration:true,music_track:"none",music_track_id:"123e4567-e89b-42d3-a456-426614174000"},
  ]) assert.equal(renderAudioOptionsSchema.safeParse(value).success,false);
});

test("audio options reject arbitrary voices, types, URLs and extra fields", () => {
  for (const value of [
    {voice_id:"bad",include_narration:true,music_track:"none"},
    {voice_id:"es-AR-ElenaNeural",include_narration:"false",music_track:"none"},
    {voice_id:"es-AR-ElenaNeural",include_narration:true,music_track:"https://example.invalid/a.mp3"},
    {...DEFAULT_RENDER_AUDIO_OPTIONS,local_path:"/tmp/music.mp3"},
  ]) assert.equal(renderAudioOptionsSchema.safeParse(value).success,false);
});


test("accepts only explicit boolean requests for a new video version", () => {
  assert.equal(renderAudioOptionsSchema.safeParse({ ...DEFAULT_RENDER_AUDIO_OPTIONS, new_version: true }).success, true);
  assert.equal(renderAudioOptionsSchema.safeParse({ ...DEFAULT_RENDER_AUDIO_OPTIONS, new_version: "true" }).success, false);
});
