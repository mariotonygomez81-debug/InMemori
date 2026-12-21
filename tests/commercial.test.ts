import test from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { planIncludesVideo } from "../src/lib/commercial";
import {
  buildPreviewRegistrationUrl, calculateCommission, commercialPlans,
  getCommercialPlan, normalizePartnerCode
} from "../src/lib/commercial";
import {
  createReferralCookieValue, readReferralCookieValue, REFERRAL_TTL_SECONDS
} from "../src/lib/referrals";

const secret = "test-only-secret-never-used-in-production";
const partnerId = "4c46f3b9-1d80-4d34-9f2a-4e9f5b2e0f88";

test("commercial plans match the v6 prices and defined inclusions", () => {
  assert.deepEqual(commercialPlans.map(({ slug, priceArs }) => [slug, priceArs]), [
    ["esencial", 35000], ["homenaje", 50000], ["legado", 70000]
  ]);
  assert.equal(getCommercialPlan("esencial")?.maxPhotos, 15);
  assert.equal(getCommercialPlan("homenaje")?.features.some((feature) => feature.includes("GPS")), true);
  assert.equal(getCommercialPlan("legado")?.plaques, 2);
  assert.equal(getCommercialPlan("missing"), null);
});

test("partner codes are normalized and strictly constrained", () => {
  assert.equal(normalizePartnerCode("  marmoleria_21 "), "MARMOLERIA_21");
  assert.equal(normalizePartnerCode("x"), null);
  assert.equal(normalizePartnerCode("BAD CODE"), null);
  assert.equal(normalizePartnerCode("../admin"), null);
  assert.equal(normalizePartnerCode(123), null);
});

test("commission uses the partner rate and rounds to whole ARS without side effects", () => {
  assert.equal(calculateCommission(50000, 0.2), 10000);
  assert.equal(calculateCommission(35000, 0.175), 6125);
  assert.throws(() => calculateCommission(-1, 0.2), RangeError);
  assert.throws(() => calculateCommission(1000, 1.1), RangeError);
});

test("referral cookie is signed, tamper-evident and expires after 30 days", () => {
  const capturedAt = 1_800_000_000;
  const value = createReferralCookieValue({ code: "aliado_01", partnerId, capturedAt }, secret);
  assert.deepEqual(readReferralCookieValue(value, secret, capturedAt + 10), {
    code: "ALIADO_01", partnerId, capturedAt
  });
  assert.equal(readReferralCookieValue(value + "x", secret, capturedAt + 10), null);
  assert.equal(readReferralCookieValue(value, "wrong-secret", capturedAt + 10), null);
  assert.equal(readReferralCookieValue(value, secret, capturedAt + REFERRAL_TTL_SECONDS + 1), null);
});

test("preview registration keeps the same draft identifier", () => {
  const url = buildPreviewRegistrationUrl("4c46f3b9-1d80-4d34-9f2a-4e9f5b2e0f88");
  assert.equal(new URL(url, "https://inmemori.test").searchParams.get("preview"), "4c46f3b9-1d80-4d34-9f2a-4e9f5b2e0f88");
  assert.throws(() => buildPreviewRegistrationUrl("not-an-id"), TypeError);
});

test("only Homenaje and Legado include memorial video in the commercial catalog", () => {
  assert.equal(planIncludesVideo("esencial"), false);
  assert.equal(planIncludesVideo("homenaje"), true);
  assert.equal(planIncludesVideo("legado"), true);
  assert.equal(planIncludesVideo("invalid"), false);
});

test("landing plan CTAs open the real checkout instead of remaining disabled", () => {
  const landing = readFileSync(new URL("../src/components/marketing/ModernLandingShell.tsx", import.meta.url), "utf8");
  assert.match(landing, /href=\{`\/checkout\/\$\{plan\.slug\}`\}/);
  assert.match(landing, /Elegir plan/);
  assert.doesNotMatch(landing, /Contratación próximamente/);
  assert.doesNotMatch(landing, /disabled aria-disabled="true"/);
});
