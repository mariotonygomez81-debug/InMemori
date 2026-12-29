export type QrPlateEligibilityInput = {
  memorialUserId: string;
  memorialOrderId: string | null;
  order: {
    id: string;
    userId: string;
    status: string;
    amountArs: number;
    paidAt: string | null;
    paymentId: string | null;
    providerStatus: string | null;
  } | null;
  plan: { priceArs: number; plaquesCount: number } | null;
};

export function qrPlateEligibility(input: QrPlateEligibilityInput):
  "missing_order" | "owner_mismatch" | "payment_unverified" | "plan_mismatch" | null {
  if (!input.memorialOrderId || !input.order || input.order.id !== input.memorialOrderId) return "missing_order";
  if (input.order.userId !== input.memorialUserId) return "owner_mismatch";
  if (!["paid", "queued_render", "ready_to_print", "printed", "shipped"].includes(input.order.status) ||
      !input.order.paidAt || !input.order.paymentId || input.order.providerStatus !== "approved") {
    return "payment_unverified";
  }
  if (!input.plan || input.plan.plaquesCount < 1 ||
      !Number.isInteger(input.plan.plaquesCount) || input.plan.priceArs !== input.order.amountArs) {
    return "plan_mismatch";
  }
  return null;
}

export type QrPlateDestination = { kind: "memorial" } | { kind: "pending" } | { kind: "youtube"; videoId: string };

export function qrPlateDestination(includesVideo: boolean, videoId: unknown, privacy: unknown): QrPlateDestination {
  if (!includesVideo) return { kind: "memorial" };
  if (privacy === "unlisted" && typeof videoId === "string" && /^[A-Za-z0-9_-]{11}$/.test(videoId)) {
    return { kind: "youtube", videoId };
  }
  return { kind: "pending" };
}

export function qrPlateMatchesDestination(geometry: unknown, target: QrPlateDestination): boolean {
  if (target.kind === "pending") return false;
  const data = geometry && typeof geometry === "object" ? geometry as Record<string, unknown> : {};
  return target.kind === "youtube"
    ? data.destination === "youtube" && data.youtube_video_id === target.videoId
    : data.destination !== "youtube";
}

export function qrPlateStoragePaths(orderId: string, memorialId: string, version: "v1" | "v2" = "v1") {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuid.test(orderId) || !uuid.test(memorialId)) throw new Error("Invalid QR plate storage identity");
  return {
    stl: orderId + "/" + memorialId + "/" + version + "/plate.stl",
    svg: orderId + "/" + memorialId + "/" + version + "/plate.svg"
  };
}
