import test from "node:test";
import assert from "node:assert/strict";
import { createPartnerClaimToken, hashPartnerClaimToken, isPartnerClaimToken, partnerClaimExpiry } from "../src/lib/partner-claims";

test("claim tokens are cryptographically random, opaque and stored only as SHA-256 hashes", () => {
  const first = createPartnerClaimToken();
  const second = createPartnerClaimToken();
  assert.equal(isPartnerClaimToken(first.token), true);
  assert.equal(first.token.length, 64);
  assert.match(first.tokenHash, /^[a-f0-9]{64}$/);
  assert.notEqual(first.token, first.tokenHash);
  assert.notEqual(first.token, second.token);
  assert.equal(hashPartnerClaimToken(first.token), first.tokenHash);
});

test("claim token validation rejects malformed values", () => {
  assert.equal(isPartnerClaimToken(null), false);
  assert.equal(isPartnerClaimToken("not-a-token"), false);
  assert.throws(() => hashPartnerClaimToken("bad"));
});

test("claim links expire after 48 hours", () => {
  const now = 1_800_000_000_000;
  assert.equal(Date.parse(partnerClaimExpiry(now)), now + 48 * 60 * 60 * 1000);
});
