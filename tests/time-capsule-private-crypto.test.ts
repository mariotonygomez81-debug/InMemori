import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  decryptTimeCapsuleDestination,
  encryptTimeCapsuleDestination,
  sniffTimeCapsuleAttachment,
  timeCapsuleAttachmentDigest
} from "../src/lib/time-capsule-private";

const KEY_ENV = "INMEMORI_TIME_CAPSULE_ENCRYPTION_KEY";
const originalKey = process.env[KEY_ENV];
const validKey = Buffer.alloc(32, 7).toString("base64");

test("destination encryption round-trips normalized data with a stable keyed fingerprint", () => {
  process.env[KEY_ENV] = validKey;
  const first = encryptTimeCapsuleDestination("  User@example.com  ");
  const second = encryptTimeCapsuleDestination("user@example.com");
  assert.equal(decryptTimeCapsuleDestination(first.ciphertext), "User@example.com");
  assert.equal(first.fingerprint, second.fingerprint);
  assert.notDeepEqual(first.ciphertext, second.ciphertext);
});

test("authenticated encryption rejects ciphertext tampering and malformed envelopes", () => {
  process.env[KEY_ENV] = validKey;
  const encrypted = encryptTimeCapsuleDestination("+5491112345678");
  const tampered = Buffer.from(encrypted.ciphertext);
  tampered[15] ^= 1;
  assert.throws(() => decryptTimeCapsuleDestination(tampered));
  assert.throws(() => decryptTimeCapsuleDestination(Buffer.from([1, 2, 3])));
});

test("encryption fails closed when the key is missing or not exactly 32 bytes", () => {
  delete process.env[KEY_ENV];
  assert.throws(() => encryptTimeCapsuleDestination("user@example.com"), /TIME_CAPSULE_ENCRYPTION_KEY_MISSING/);
  process.env[KEY_ENV] = Buffer.alloc(16, 1).toString("base64");
  assert.throws(() => encryptTimeCapsuleDestination("user@example.com"), /TIME_CAPSULE_ENCRYPTION_KEY_INVALID/);
});

test("attachment MIME sniffing recognizes only the supported binary signatures", () => {
  assert.equal(sniffTimeCapsuleAttachment(Buffer.from([0xff, 0xd8, 0xff, 0x00])), "image/jpeg");
  assert.equal(sniffTimeCapsuleAttachment(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), "image/png");
  assert.equal(sniffTimeCapsuleAttachment(Buffer.from("RIFF0000WEBP")), "image/webp");
  assert.equal(sniffTimeCapsuleAttachment(Buffer.from([0, 0, 0, 0, 0x66, 0x74, 0x79, 0x70, 0, 0, 0, 0])), "video/mp4");
  assert.equal(sniffTimeCapsuleAttachment(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])), "video/webm");
  assert.equal(sniffTimeCapsuleAttachment(Buffer.from("not-an-image")), null);
});

test("attachment integrity digest is SHA-256 over the exact uploaded bytes", () => {
  const bytes = Buffer.from("inmemori-private-attachment");
  assert.equal(timeCapsuleAttachmentDigest(bytes), createHash("sha256").update(bytes).digest("hex"));
});

test.after(() => {
  if (originalKey === undefined) delete process.env[KEY_ENV];
  else process.env[KEY_ENV] = originalKey;
});
