import { z } from "zod";
import { commercialPlanSchema, getCommercialPlan } from "../commercial";

export const checkoutRequestSchema = z.object({
  plan: commercialPlanSchema,
  idempotencyKey: z.string().uuid()
}).strict();

export function getCheckoutPricing(slug: string) {
  const plan = getCommercialPlan(slug);
  return plan ? { plan, amountArs: plan.priceArs } : null;
}
