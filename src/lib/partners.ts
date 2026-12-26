import { z } from "zod";
import { commercialPlanSchema } from "./commercial";

export const partnerCounterIntakeSchema = z.object({
  plan: commercialPlanSchema,
  idempotencyKey: z.string().uuid(),
  expectedPriceArs: z.number().int().min(1).max(100000000),
  customerName: z.string().trim().min(2).max(100).optional().or(z.literal("")),
  customerContact: z.string().trim().min(5).max(160).optional().or(z.literal("")),
  contactConsent: z.boolean().default(false),
  customerNote: z.string().trim().max(500).optional().or(z.literal(""))
}).strict().superRefine((value, ctx) => {
  if (!(value.customerName?.trim()) && !(value.customerContact?.trim() && value.contactConsent)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Ingresá un nombre o un contacto con consentimiento." });
  }
  if (value.customerContact?.trim() && !value.contactConsent) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Se requiere consentimiento para guardar un contacto." });
  }
});

export function summarizePartnerOrders(orders: Array<{ status: string; amount_ars: number; commission_ars: number }>, settledCommissionArs = 0) {
  const paid = orders.filter((order) => ["paid", "queued_render", "ready_to_print", "printed", "shipped"].includes(order.status));
  return {
    orderCount: orders.length,
    paidOrderCount: paid.length,
    paidSalesArs: paid.reduce((sum, order) => sum + Number(order.amount_ars), 0),
    accruedCommissionArs: paid.reduce((sum, order) => sum + Number(order.commission_ars), 0),
    settledCommissionArs: Math.max(0, Number(settledCommissionArs) || 0),
    pendingCommissionArs: Math.max(0, paid.reduce((sum, order) => sum + Number(order.commission_ars), 0) - Math.max(0, Number(settledCommissionArs) || 0))
  };
}

const COUNTER_ORDER_KEY_PREFIX = "inmemori:partner-counter-order:idempotency:";
const COUNTER_ORDER_UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export interface PartnerCounterOrderStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
function counterOrderStorageKey(plan: string): string { return COUNTER_ORDER_KEY_PREFIX + plan; }
export function getPartnerCounterOrderIdempotencyKey(plan: string, storage: PartnerCounterOrderStorage, createKey: () => string): string {
  let created: string | null = null;
  try {
    const existing = storage.getItem(counterOrderStorageKey(plan));
    if (existing && COUNTER_ORDER_UUID_PATTERN.test(existing)) return existing;
    created = createKey();
    storage.setItem(counterOrderStorageKey(plan), created);
    return created;
  } catch { return created ?? createKey(); }
}
export function clearPartnerCounterOrderIdempotencyKey(plan: string, storage: PartnerCounterOrderStorage): void {
  try { storage.removeItem(counterOrderStorageKey(plan)); } catch { /* session storage is optional */ }
}
