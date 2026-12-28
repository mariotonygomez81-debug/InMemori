import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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


test("partner claim distinguishes transient database read failures from invalid or unavailable links", () => {
  const route = readFileSync("src/app/api/partner/claim-intake/route.ts", "utf8");
  const intakeRead = route.indexOf('.eq("claim_token_hash", tokenHash).maybeSingle()');
  const intakeError = route.indexOf("if (intakeError)", intakeRead);
  const intakeMissing = route.indexOf("if (!intake)", intakeError);
  assert.ok(intakeRead >= 0 && intakeError > intakeRead && intakeMissing > intakeError);
  assert.match(route.slice(intakeError, intakeMissing), /status: 503/);
  assert.match(route.slice(intakeMissing, route.indexOf("const { data: planRow")), /status: 404/);

  const planRead = route.indexOf('.select("slug,price_ars").eq("id", intake.plan_id).maybeSingle()');
  const planError = route.indexOf("if (planError)", planRead);
  const planMissing = route.indexOf("if (!planRow)", planError);
  assert.ok(planRead >= 0 && planError > planRead && planMissing > planError);
  assert.match(route.slice(planError, planMissing), /status: 503/);
  assert.match(route.slice(planMissing, route.indexOf("const plan = getCommercialPlan")), /status: 409/);
});


test("partner claim treats unknown RPC failures and malformed results as retryable, not business conflicts", () => {
  const route = readFileSync("src/app/api/partner/claim-intake/route.ts", "utf8");
  const rpcError = route.indexOf("if (claimError)");
  const businessCodes = route.indexOf("const businessConflictCodes", rpcError);
  const unknownFailure = route.indexOf("if (!isBusinessConflict)", businessCodes);
  const malformedResult = route.indexOf("if (!claimResult", unknownFailure);
  assert.ok(rpcError >= 0 && businessCodes > rpcError && unknownFailure > businessCodes && malformedResult > unknownFailure);
  assert.match(route.slice(unknownFailure, malformedResult), /status: 503/);
  assert.match(route.slice(malformedResult, route.indexOf("return NextResponse.json\({\n      orderId")), /status: 503/);
  assert.match(route.slice(businessCodes, unknownFailure), /CLAIM_TOKEN_EXPIRED/);
  assert.match(route.slice(businessCodes, unknownFailure), /CHECKOUT_IDEMPOTENCY_CONFLICT/);
  assert.match(route.slice(unknownFailure, malformedResult), /Intentá nuevamente/);
});
