import test from "node:test";
import assert from "node:assert/strict";
import { qrPlateEligibility, qrPlateStoragePaths, qrPlateDestination, qrPlateMatchesDestination } from "../src/lib/qr-plate";

const valid = {
  memorialUserId: "owner-a",
  memorialOrderId: "order-a",
  order: { id: "order-a", userId: "owner-a", status: "paid", amountArs: 50000,
    paidAt: "2026-12-17T10:00:00Z", paymentId: "mp-123", providerStatus: "approved" },
  plan: { priceArs: 50000, plaquesCount: 1 }
};

test("QR plate requires a memorial bound to its actual order", () => {
  assert.equal(qrPlateEligibility({ ...valid, memorialOrderId: null }), "missing_order");
  assert.equal(qrPlateEligibility({ ...valid, memorialOrderId: "other-order" }), "missing_order");
});

test("QR plate rejects cross-owner, unpaid and provider-unapproved orders", () => {
  assert.equal(qrPlateEligibility({ ...valid, memorialUserId: "other-user" }), "owner_mismatch");
  assert.equal(qrPlateEligibility({ ...valid, order: { ...valid.order, userId: "other-user" } }), "owner_mismatch");
  assert.equal(qrPlateEligibility({ ...valid, order: { ...valid.order, status: "pending_payment" } }), "payment_unverified");
  assert.equal(qrPlateEligibility({ ...valid, order: { ...valid.order, providerStatus: "pending" } }), "payment_unverified");
  assert.equal(qrPlateEligibility({ ...valid, order: { ...valid.order, paymentId: null } }), "payment_unverified");
});

test("QR plate requires plan entitlement and DB price agreement", () => {
  assert.equal(qrPlateEligibility({ ...valid, plan: null }), "plan_mismatch");
  assert.equal(qrPlateEligibility({ ...valid, plan: { priceArs: 1, plaquesCount: 1 } }), "plan_mismatch");
  assert.equal(qrPlateEligibility({ ...valid, plan: { priceArs: 50000, plaquesCount: 0 } }), "plan_mismatch");
  assert.equal(qrPlateEligibility(valid), null);
});

test("storage object names are deterministic and reject path injection", () => {
  const orderId = "123e4567-e89b-42d3-a456-426614174000";
  const memorialId = "123e4567-e89b-42d3-a456-426614174001";
  const paths = qrPlateStoragePaths(orderId, memorialId);
  assert.deepEqual(paths, {
    stl: orderId + "/" + memorialId + "/v1/plate.stl",
    svg: orderId + "/" + memorialId + "/v1/plate.svg"
  });
  assert.deepEqual(qrPlateStoragePaths(orderId, memorialId), paths);
  assert.throws(() => qrPlateStoragePaths("../order", memorialId));
});

test("video plans require a confirmed unlisted YouTube destination", () => {
  const id = "AbCdEf123_-";
  assert.deepEqual(qrPlateDestination(true, id, "unlisted"), { kind: "youtube", videoId: id });
  assert.deepEqual(qrPlateDestination(true, id, "private"), { kind: "pending" });
  assert.deepEqual(qrPlateDestination(true, "invalid", "unlisted"), { kind: "pending" });
  assert.deepEqual(qrPlateDestination(false, null, null), { kind: "memorial" });
});

test("video plate replaces the legacy memorial destination only on generation", () => {
  const target = { kind: "youtube", videoId: "AbCdEf123_-" } as const;
  assert.equal(qrPlateMatchesDestination({}, target), false);
  assert.equal(qrPlateMatchesDestination({ destination: "youtube", youtube_video_id: target.videoId }, target), true);
  assert.equal(qrPlateMatchesDestination({ destination: "youtube", youtube_video_id: "OtherId123_" }, target), false);
  assert.equal(qrPlateMatchesDestination({}, { kind: "memorial" }), true);
  const paths = qrPlateStoragePaths("11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222", "v2");
  assert.ok(paths.stl.endsWith("/v2/plate.stl"));
});
