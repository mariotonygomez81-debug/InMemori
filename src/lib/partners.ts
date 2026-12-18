import { z } from "zod";
import { commercialPlanSchema } from "./commercial";

export const partnerCounterIntakeSchema = z.object({
  plan: commercialPlanSchema,
  idempotencyKey: z.string().uuid(),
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
