import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";

const KEY_ENV = "INMEMORI_TIME_CAPSULE_ENCRYPTION_KEY";
function keyMaterial() {
  const encoded = process.env[KEY_ENV];
  if (!encoded) throw new Error("TIME_CAPSULE_ENCRYPTION_KEY_MISSING");
  let key: Buffer;
  try { key = Buffer.from(encoded, "base64"); } catch { throw new Error("TIME_CAPSULE_ENCRYPTION_KEY_INVALID"); }
  if (key.length !== 32 || key.toString("base64").replace(/=+$/, "") !== encoded.replace(/=+$/, "")) {
    throw new Error("TIME_CAPSULE_ENCRYPTION_KEY_INVALID");
  }
  return key;
}
function derive(label: string) {
  return createHmac("sha256", keyMaterial()).update(`InMemori/time-capsule/v1/${label}`).digest();
}
export function encryptTimeCapsuleDestination(value: string): { ciphertext: Buffer; fingerprint: string } {
  const normalized = value.trim().normalize("NFKC");
  if (!normalized || normalized.length > 320 || /[\u0000-\u001f\u007f]/.test(normalized)) throw new Error("TIME_CAPSULE_DESTINATION_INVALID");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", derive("destination-encryption"), iv);
  cipher.setAAD(Buffer.from("inmemori-time-capsule-destination:v1"));
  const encrypted = Buffer.concat([cipher.update(normalized, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  const ciphertext = Buffer.concat([Buffer.from([1]), iv, tag, encrypted]);
  const fingerprint = createHmac("sha256", derive("destination-fingerprint")).update(normalized.toLowerCase()).digest("hex");
  return { ciphertext, fingerprint };
}
export function decryptTimeCapsuleDestination(ciphertext: Uint8Array): string {
  const data = Buffer.from(ciphertext);
  if (data.length < 30 || data[0] !== 1) throw new Error("TIME_CAPSULE_CIPHERTEXT_INVALID");
  const decipher = createDecipheriv("aes-256-gcm", derive("destination-encryption"), data.subarray(1,13));
  decipher.setAAD(Buffer.from("inmemori-time-capsule-destination:v1"));
  decipher.setAuthTag(data.subarray(13,29));
  return Buffer.concat([decipher.update(data.subarray(29)), decipher.final()]).toString("utf8");
}
export function timeCapsuleAttachmentDigest(bytes: Uint8Array) {
  return createHash("sha256").update(bytes).digest("hex");
}
export function sniffTimeCapsuleAttachment(bytes: Uint8Array): string | null {
  if (bytes.length >= 3 && bytes[0]===0xff && bytes[1]===0xd8 && bytes[2]===0xff) return "image/jpeg";
  if (bytes.length >= 8 && Buffer.from(bytes.subarray(0,8)).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return "image/png";
  if (bytes.length >= 12 && Buffer.from(bytes.subarray(0,4)).toString("ascii")==="RIFF" && Buffer.from(bytes.subarray(8,12)).toString("ascii")==="WEBP") return "image/webp";
  if (bytes.length >= 12 && Buffer.from(bytes.subarray(4,8)).toString("ascii")==="ftyp") return "video/mp4";
  if (bytes.length >= 4 && Buffer.from(bytes.subarray(0,4)).toString("hex")==="1a45dfa3") return "video/webm";
  return null;
}
