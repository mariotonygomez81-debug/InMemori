import { createHash } from "node:crypto";

export const MEMORIAL_AUDIO_MIN_BYTES = 1 * 1024 * 1024;
export const MEMORIAL_AUDIO_MAX_BYTES = 50 * 1024 * 1024;

export const MEMORIAL_AUDIO_MIME_TYPES = [
  "audio/mpeg",
  "audio/mp4",
  "audio/aac",
  "audio/wav",
  "audio/ogg",
  "audio/flac",
] as const;

export type MemorialAudioMime = typeof MEMORIAL_AUDIO_MIME_TYPES[number];
export type MemorialAudioValidationCode =
  | "INVALID_MIME"
  | "INVALID_EXTENSION"
  | "MIME_EXTENSION_MISMATCH"
  | "INVALID_SIZE"
  | "DECLARED_SIZE_MISMATCH"
  | "SIGNATURE_MISMATCH";

const MIME_EXTENSIONS: Record<MemorialAudioMime, string> = {
  "audio/mpeg": "mp3",
  "audio/mp4": "m4a",
  "audio/aac": "aac",
  "audio/wav": "wav",
  "audio/ogg": "ogg",
  "audio/flac": "flac",
};

const ALLOWED_EXTENSIONS = new Set(Object.values(MIME_EXTENSIONS));

export function memorialAudioExtensionForMime(mime: string): string | null {
  return Object.prototype.hasOwnProperty.call(MIME_EXTENSIONS, mime)
    ? MIME_EXTENSIONS[mime as MemorialAudioMime]
    : null;
}

export function memorialAudioSizeIsValid(byteSize: number): boolean {
  return Number.isSafeInteger(byteSize)
    && byteSize >= MEMORIAL_AUDIO_MIN_BYTES
    && byteSize <= MEMORIAL_AUDIO_MAX_BYTES;
}

function ascii(bytes: Uint8Array, start: number, length: number): string {
  let result = "";
  for (let index = start; index < start + length; index += 1) {
    result += String.fromCharCode(bytes[index] ?? 0);
  }
  return result;
}

function isMpegAudioFrame(bytes: Uint8Array, offset: number): boolean {
  if (offset < 0 || offset + 4 > bytes.length) return false;
  const first = bytes[offset];
  const second = bytes[offset + 1];
  const third = bytes[offset + 2];
  if (first !== 0xff || (second & 0xe0) !== 0xe0) return false;

  const version = (second >> 3) & 0x03;
  const layer = (second >> 1) & 0x03;
  const bitrateIndex = (third >> 4) & 0x0f;
  const sampleRateIndex = (third >> 2) & 0x03;
  return version !== 0x01
    && layer !== 0
    && bitrateIndex !== 0
    && bitrateIndex !== 0x0f
    && sampleRateIndex !== 0x03;
}

function hasMp3Signature(bytes: Uint8Array): boolean {
  if (isMpegAudioFrame(bytes, 0)) return true;
  if (bytes.length < 14 || ascii(bytes, 0, 3) !== "ID3") return false;

  const majorVersion = bytes[3];
  if (majorVersion < 2 || majorVersion > 4) return false;
  const sizeBytes = bytes.slice(6, 10);
  if (sizeBytes.some((value) => (value & 0x80) !== 0)) return false;
  const tagSize = (sizeBytes[0] << 21)
    | (sizeBytes[1] << 14)
    | (sizeBytes[2] << 7)
    | sizeBytes[3];
  const frameOffset = 10 + tagSize;
  return frameOffset + 4 <= bytes.length && isMpegAudioFrame(bytes, frameOffset);
}

function hasMp4AudioSignature(bytes: Uint8Array): boolean {
  if (bytes.length < 16 || ascii(bytes, 4, 4) !== "ftyp") return false;
  const boxSize = ((bytes[0] * 0x1000000)
    + (bytes[1] << 16)
    + (bytes[2] << 8)
    + bytes[3]);
  if (boxSize < 16 || boxSize > bytes.length) return false;
  const majorBrand = ascii(bytes, 8, 4);
  return majorBrand === "M4A " || majorBrand === "M4B " || majorBrand === "M4P ";
}

function hasAacAdtsSignature(bytes: Uint8Array): boolean {
  if (bytes.length < 8 || bytes[0] !== 0xff || (bytes[1] & 0xf6) !== 0xf0) return false;
  const sampleRateIndex = (bytes[2] >> 2) & 0x0f;
  if (sampleRateIndex === 0x0f) return false;
  const frameLength = ((bytes[3] & 0x03) << 11)
    | (bytes[4] << 3)
    | ((bytes[5] >> 5) & 0x07);
  return frameLength >= 8 && frameLength <= bytes.length;
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset])
    | (bytes[offset + 1] << 8)
    | (bytes[offset + 2] << 16)
    | (bytes[offset + 3] * 0x1000000);
}

function hasWavSignature(bytes: Uint8Array): boolean {
  if (bytes.length < 44 || ascii(bytes, 0, 4) !== "RIFF" || ascii(bytes, 8, 4) !== "WAVE") return false;
  const riffEnd = readUint32LE(bytes, 4) + 8;
  if (riffEnd !== bytes.length) return false;

  let offset = 12;
  let hasFormat = false;
  let hasAudioData = false;
  while (offset + 8 <= riffEnd) {
    const chunkName = ascii(bytes, offset, 4);
    const chunkSize = readUint32LE(bytes, offset + 4);
    const chunkStart = offset + 8;
    const chunkEnd = chunkStart + chunkSize;
    if (chunkEnd > riffEnd) return false;
    if (chunkName === "fmt " && chunkSize >= 16) hasFormat = true;
    if (chunkName === "data" && chunkSize > 0) hasAudioData = true;
    offset = chunkEnd + (chunkSize % 2);
    if (offset > riffEnd) return false;
  }
  return offset === riffEnd && hasFormat && hasAudioData;
}

function hasOggAudioSignature(bytes: Uint8Array): boolean {
  if (bytes.length < 36 || ascii(bytes, 0, 4) !== "OggS" || bytes[4] !== 0) return false;
  const headerType = bytes[5];
  if ((headerType & 0x02) === 0 || (headerType & 0x01) !== 0) return false;
  const segmentCount = bytes[26];
  if (segmentCount === 0 || 27 + segmentCount > bytes.length) return false;

  let packetLength = 0;
  let packetComplete = false;
  for (let index = 0; index < segmentCount; index += 1) {
    const segmentLength = bytes[27 + index];
    packetLength += segmentLength;
    if (segmentLength < 255) {
      packetComplete = true;
      break;
    }
  }
  const packetStart = 27 + segmentCount;
  if (!packetComplete || packetLength > bytes.length - packetStart) return false;
  const isOpus = packetLength >= 8 && ascii(bytes, packetStart, 8) === "OpusHead";
  const isVorbis = packetLength >= 7
    && bytes[packetStart] === 0x01
    && ascii(bytes, packetStart + 1, 6) === "vorbis";
  return isOpus || isVorbis;
}

function hasFlacSignature(bytes: Uint8Array): boolean {
  if (bytes.length < 48 || ascii(bytes, 0, 4) !== "fLaC") return false;
  let offset = 4;
  let firstBlock = true;
  let lastBlock = false;
  while (!lastBlock) {
    if (offset + 4 > bytes.length) return false;
    const header = bytes[offset];
    const blockType = header & 0x7f;
    const blockLength = (bytes[offset + 1] << 16)
      | (bytes[offset + 2] << 8)
      | bytes[offset + 3];
    if (firstBlock && (blockType !== 0 || blockLength !== 34)) return false;
    if (blockType === 0 && !firstBlock) return false;
    offset += 4 + blockLength;
    if (offset > bytes.length) return false;
    lastBlock = (header & 0x80) !== 0;
    firstBlock = false;
  }
  return offset + 6 <= bytes.length
    && bytes[offset] === 0xff
    && (bytes[offset + 1] & 0xfe) === 0xf8;
}

export function validMemorialAudioSignature(mime: string, bytes: Uint8Array): boolean {
  switch (mime) {
    case "audio/mpeg": return hasMp3Signature(bytes);
    case "audio/mp4": return hasMp4AudioSignature(bytes);
    case "audio/aac": return hasAacAdtsSignature(bytes);
    case "audio/wav": return hasWavSignature(bytes);
    case "audio/ogg": return hasOggAudioSignature(bytes);
    case "audio/flac": return hasFlacSignature(bytes);
    default: return false;
  }
}

export type MemorialAudioValidationResult =
  | {
      ok: true;
      mimeType: MemorialAudioMime;
      extension: string;
      byteSize: number;
      sha256: string;
    }
  | {
      ok: false;
      code: MemorialAudioValidationCode;
    };

export function validateMemorialAudioFile(input: {
  mimeType: string;
  fileName: string;
  bytes: Uint8Array;
  declaredByteSize?: number;
}): MemorialAudioValidationResult {
  const extension = input.fileName.split(".").pop()?.toLowerCase() ?? "";
  if (!Object.prototype.hasOwnProperty.call(MIME_EXTENSIONS, input.mimeType)) {
    return { ok: false, code: "INVALID_MIME" };
  }
  if (!ALLOWED_EXTENSIONS.has(extension)) return { ok: false, code: "INVALID_EXTENSION" };
  const expectedExtension = MIME_EXTENSIONS[input.mimeType as MemorialAudioMime];
  if (extension !== expectedExtension) return { ok: false, code: "MIME_EXTENSION_MISMATCH" };

  const byteSize = input.bytes.byteLength;
  if (!memorialAudioSizeIsValid(byteSize)) return { ok: false, code: "INVALID_SIZE" };
  if (input.declaredByteSize !== undefined && input.declaredByteSize !== byteSize) {
    return { ok: false, code: "DECLARED_SIZE_MISMATCH" };
  }
  if (!validMemorialAudioSignature(input.mimeType, input.bytes)) {
    return { ok: false, code: "SIGNATURE_MISMATCH" };
  }

  return {
    ok: true,
    mimeType: input.mimeType as MemorialAudioMime,
    extension,
    byteSize,
    sha256: createHash("sha256").update(input.bytes).digest("hex"),
  };
}
