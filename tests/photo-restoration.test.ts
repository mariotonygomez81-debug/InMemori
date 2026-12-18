import test from "node:test";
import assert from "node:assert/strict";
import {
  isRestorableImageMime,
  parseHuggingFaceRestorationEndpoint,
  parseRestorationModel,
  photoRestorationRequestSchema,
  restorationProviderHttpStatus,
  RESTORATION_MAX_BYTES,
  PHOTO_RESTORATION_CONSENT_VERSION
} from "../src/lib/photo-restoration";

test("restoration requires explicit consent and exact owner-scoped identifiers", () => {
  const request = {
    memorialId: "11111111-1111-4111-8111-111111111111",
    mediaId: "22222222-2222-4222-8222-222222222222",
    consent: true
  };
  assert.equal(photoRestorationRequestSchema.safeParse(request).success, true);
  assert.equal(photoRestorationRequestSchema.safeParse({ ...request, consent: false }).success, false);
  assert.equal(photoRestorationRequestSchema.safeParse({ ...request, ownerId: "forged" }).success, false);
  assert.equal(photoRestorationRequestSchema.safeParse({ ...request, mediaId: "not-a-uuid" }).success, false);
});

test("only HTTPS Hugging Face dedicated endpoints are accepted", () => {
  assert.equal(parseHuggingFaceRestorationEndpoint("https://abc123.us-east-1.aws.endpoints.huggingface.cloud")?.hostname,
    "abc123.us-east-1.aws.endpoints.huggingface.cloud");
  assert.equal(parseHuggingFaceRestorationEndpoint("http://abc.endpoints.huggingface.cloud"), null);
  assert.equal(parseHuggingFaceRestorationEndpoint("https://huggingface.co"), null);
  assert.equal(parseHuggingFaceRestorationEndpoint("https://abc.endpoints.huggingface.cloud/path"), null);
  assert.equal(parseHuggingFaceRestorationEndpoint("https://user:pass@abc.endpoints.huggingface.cloud"), null);
  assert.equal(parseHuggingFaceRestorationEndpoint(undefined), null);
});

test("restoration model and output formats are allowlisted and bounded", () => {
  assert.equal(parseRestorationModel("GFPGAN"), "GFPGAN");
  assert.equal(parseRestorationModel("CodeFormer"), "CodeFormer");
  assert.equal(parseRestorationModel("unknown"), null);
  assert.equal(isRestorableImageMime("image/jpeg"), true);
  assert.equal(isRestorableImageMime("image/png"), true);
  assert.equal(isRestorableImageMime("image/webp"), true);
  assert.equal(isRestorableImageMime("image/svg+xml"), false);
  assert.equal(RESTORATION_MAX_BYTES, 5 * 1024 * 1024);
  assert.equal(restorationProviderHttpStatus(429), 429);
  assert.equal(restorationProviderHttpStatus(503), 503);
  assert.equal(restorationProviderHttpStatus(400), 502);
});

test("photo restoration consent has an explicit immutable audit version", () => {
  assert.equal(PHOTO_RESTORATION_CONSENT_VERSION, "photo-restoration-v1");
});
