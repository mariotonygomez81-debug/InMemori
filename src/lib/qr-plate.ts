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

export function qrPlateStoragePaths(orderId: string, memorialId: string) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuid.test(orderId) || !uuid.test(memorialId)) throw new Error("Invalid QR plate storage identity");
  return {
    stl: orderId + "/" + memorialId + "/v1/plate.stl",
    svg: orderId + "/" + memorialId + "/v1/plate.svg"
  };
}
