export type OrderPaymentSnapshot = {
  id: string;
  status: string;
  amount_ars: number | string;
  paid_at: string | null;
  mp_payment_id: string | null;
  mp_provider_status: string | null;
};

const COMPLETED_ORDER_STATUSES = new Set([
  "paid", "queued_render", "ready_to_print", "printed", "shipped"
]);

export function isVerifiedPaidOrder(order: OrderPaymentSnapshot): boolean {
  return COMPLETED_ORDER_STATUSES.has(order.status)
    && Boolean(order.paid_at)
    && Boolean(order.mp_payment_id)
    && order.mp_provider_status === "approved";
}

export function isPaymentRetryAvailable(order: OrderPaymentSnapshot): boolean {
  return order.status === "pending_payment"
    && (order.mp_provider_status === "rejected" || order.mp_provider_status === "cancelled")
    && !order.mp_payment_id;
}

export function orderPaymentStatusLabel(order: OrderPaymentSnapshot): string {
  if (order.mp_provider_status === "refunded") return "Pago reembolsado por Mercado Pago · revisión manual";
  if (order.mp_provider_status === "partially_refunded") return "Pago parcialmente reembolsado · revisión manual";
  if (order.mp_provider_status === "charged_back") return "Contracargo reportado por Mercado Pago · revisión manual";
  if (isVerifiedPaidOrder(order)) {
    const labels: Record<string, string> = {
      paid: "Pago confirmado",
      queued_render: "Pago confirmado · homenaje en cola",
      ready_to_print: "Homenaje listo para imprimir",
      printed: "Placa impresa",
      shipped: "Pedido enviado"
    };
    return labels[order.status] ?? "Pago confirmado";
  }
  if (isPaymentRetryAvailable(order)) {
    return order.mp_provider_status === "rejected"
      ? "Pago rechazado · podés reintentar"
      : "Pago cancelado · podés reintentar";
  }
  if (order.status === "pending_payment" && order.mp_provider_status === "in_mediation") {
    return "Pago en revisión por Mercado Pago";
  }
  const labels: Record<string, string> = {
    draft: "Orden creada",
    pending_payment: "Pago en verificación",
    rejected: "Pago rechazado",
    cancelled: "Pago cancelado",
    refunded: "Pago reembolsado",
    partially_refunded: "Pago parcialmente reembolsado",
    charged_back: "Pago desconocido por el proveedor"
  };
  return labels[order.status] ?? "Estado en revisión";
}
