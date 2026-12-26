import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  MEMORIAL_AUDIO_MAX_BYTES,
  MEMORIAL_AUDIO_MIN_BYTES,
  memorialAudioExtensionForMime,
  memorialAudioSizeIsValid,
  validateMemorialAudioFile,
  validMemorialAudioSignature,
} from "../src/lib/memorial-audio-validation";

const SIZE = MEMORIAL_AUDIO_MIN_BYTES;

function baseFile(): Uint8Array {
  return new Uint8Array(SIZE);
}

function makeWav(): Uint8Array {
  const bytes = baseFile();
  const view = new DataView(bytes.buffer);
  bytes.set(Buffer.from("RIFF"), 0);
  view.setUint32(4, bytes.length - 8, true);
  bytes.set(Buffer.from("WAVEfmt "), 8);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, 44100, true);
  view.setUint32(28, 176400, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  bytes.set(Buffer.from("data"), 36);
  view.setUint32(40, bytes.length - 44, true);
  return bytes;
}

function fixture(mime: string): { fileName: string; bytes: Uint8Array } {
  const bytes = baseFile();
  switch (mime) {
    case "audio/mpeg":
      bytes.set([0xff, 0xfb, 0x90, 0x64], 0);
      return { fileName: "memory.mp3", bytes };
    case "audio/mp4":
      bytes.set([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20, 0, 0, 0, 0,
        0x4d, 0x34, 0x41, 0x20, 0x69, 0x73, 0x6f, 0x6d], 0);
      return { fileName: "memory.m4a", bytes };
    case "audio/aac":
      bytes.set([0xff, 0xf1, 0x50, 0x80, 1, 0, 0xfc, 0], 0);
      return { fileName: "memory.aac", bytes };
    case "audio/wav":
      return { fileName: "memory.wav", bytes: makeWav() };
    case "audio/ogg":
      bytes.set([0x4f, 0x67, 0x67, 0x53, 0, 0x02], 0);
      bytes[26] = 1;
      bytes[27] = 8;
      bytes.set(Buffer.from("OpusHead"), 28);
      return { fileName: "memory.ogg", bytes };
    case "audio/flac":
      bytes.set([0x66, 0x4c, 0x61, 0x43, 0, 0, 0, 34], 0);
      bytes.set([0x81, 0, 0, 0, 0xff, 0xf8, 0x69, 0x18, 0, 0], 42);
      return { fileName: "memory.flac", bytes };
    default:
      throw new Error("Unknown test fixture");
  }
}

test("the six SQL-allowlisted audio formats pass MIME, extension and real signature checks", () => {
  for (const mime of ["audio/mpeg", "audio/mp4", "audio/aac", "audio/wav", "audio/ogg", "audio/flac"]) {
    const item = fixture(mime);
    const result = validateMemorialAudioFile({
      mimeType: mime,
      fileName: item.fileName,
      bytes: item.bytes,
      declaredByteSize: item.bytes.length,
    });
    assert.equal(result.ok, true, mime);
    if (result.ok) {
      assert.equal(result.mimeType, mime);
      assert.equal(result.byteSize, SIZE);
      assert.equal(result.sha256.length, 64);
      assert.match(result.sha256, /^[a-f0-9]{64}$/);
    }
  }
});

test("MP3 accepts a valid MPEG frame sync and an ID3 tag followed by an MPEG frame", () => {
  const frame = fixture("audio/mpeg");
  assert.equal(validMemorialAudioSignature("audio/mpeg", frame.bytes), true);

  const tagged = baseFile();
  tagged.set([0x49, 0x44, 0x33, 0x04, 0, 0, 0, 0, 0, 4], 0);
  tagged.set([0xff, 0xfb, 0x90, 0x64], 14);
  assert.equal(validMemorialAudioSignature("audio/mpeg", tagged), true);
});

test("empty, undersized, oversized and declared-size-mismatched files are rejected", () => {
  assert.equal(memorialAudioSizeIsValid(0), false);
  assert.equal(memorialAudioSizeIsValid(MEMORIAL_AUDIO_MIN_BYTES - 1), false);
  assert.equal(memorialAudioSizeIsValid(MEMORIAL_AUDIO_MIN_BYTES), true);
  assert.equal(memorialAudioSizeIsValid(MEMORIAL_AUDIO_MAX_BYTES), true);
  assert.equal(memorialAudioSizeIsValid(MEMORIAL_AUDIO_MAX_BYTES + 1), false);
  assert.equal(memorialAudioSizeIsValid(Number.NaN), false);

  const item = fixture("audio/mpeg");
  assert.deepEqual(
    validateMemorialAudioFile({ mimeType: "audio/mpeg", fileName: item.fileName, bytes: new Uint8Array() }),
    { ok: false, code: "INVALID_SIZE" },
  );
  assert.deepEqual(
    validateMemorialAudioFile({ mimeType: "audio/mpeg", fileName: item.fileName, bytes: item.bytes, declaredByteSize: item.bytes.length - 1 }),
    { ok: false, code: "DECLARED_SIZE_MISMATCH" },
  );
});

test("MIME and filename extensions must match the SQL allowlist exactly", () => {
  assert.equal(memorialAudioExtensionForMime("audio/mpeg"), "mp3");
  assert.equal(memorialAudioExtensionForMime("audio/mp4"), "m4a");
  assert.equal(memorialAudioExtensionForMime("audio/aac"), "aac");
  assert.equal(memorialAudioExtensionForMime("audio/wav"), "wav");
  assert.equal(memorialAudioExtensionForMime("audio/ogg"), "ogg");
  assert.equal(memorialAudioExtensionForMime("audio/flac"), "flac");
  assert.equal(memorialAudioExtensionForMime("audio/x-wav"), null);

  const item = fixture("audio/mpeg");
  assert.deepEqual(
    validateMemorialAudioFile({ mimeType: "audio/mp4", fileName: item.fileName, bytes: item.bytes }),
    { ok: false, code: "MIME_EXTENSION_MISMATCH" },
  );
  assert.deepEqual(
    validateMemorialAudioFile({ mimeType: "audio/mpeg", fileName: "memory.exe", bytes: item.bytes }),
    { ok: false, code: "INVALID_EXTENSION" },
  );
  assert.deepEqual(
    validateMemorialAudioFile({ mimeType: "audio/x-wav", fileName: "memory.wav", bytes: item.bytes }),
    { ok: false, code: "INVALID_MIME" },
  );
});

test("tampered signatures and disguised non-audio formats are rejected", () => {
  const item = fixture("audio/wav");
  item.bytes[0] = 0x3c; // '<' — not RIFF/WAVE
  assert.deepEqual(
    validateMemorialAudioFile({ mimeType: "audio/wav", fileName: item.fileName, bytes: item.bytes }),
    { ok: false, code: "SIGNATURE_MISMATCH" },
  );

  for (const [mime, fileName] of [
    ["video/mp4", "video.mp4"],
    ["image/svg+xml", "picture.svg"],
    ["application/zip", "archive.zip"],
    ["text/html", "track.mp3"],
  ]) {
    assert.deepEqual(
      validateMemorialAudioFile({ mimeType: mime, fileName, bytes: baseFile() }),
      { ok: false, code: "INVALID_MIME" },
    );
  }

  const falseMp4 = fixture("audio/mp4");
  falseMp4.bytes.set(Buffer.from("ftyp"), 4);
  falseMp4.bytes.set(Buffer.from("isom"), 8);
  assert.equal(validMemorialAudioSignature("audio/mp4", falseMp4.bytes), false);
});

test("SHA-256 is computed from the exact bytes and validation does not mutate input", () => {
  const item = fixture("audio/mpeg");
  const before = new Uint8Array(item.bytes);
  const result = validateMemorialAudioFile({ mimeType: "audio/mpeg", fileName: item.fileName, bytes: item.bytes });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.sha256, createHash("sha256").update(item.bytes).digest("hex"));
  }
  assert.deepEqual(item.bytes, before);
});
