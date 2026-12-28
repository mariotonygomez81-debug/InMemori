import { z } from "zod";
import { commercialPlanSchema, getCommercialPlan } from "../commercial";

export const checkoutRequestSchema = z.object({
  plan: commercialPlanSchema,
  idempotencyKey: z.string().uuid(),
  expectedPriceArs: z.number().int().min(1).max(100000000),
  memorialId: z.string().uuid().optional()
}).strict();

export function getCheckoutPricing(slug: string, catalogPriceArs: number) {
  const plan = getCommercialPlan(slug);
  if (!plan || !Number.isSafeInteger(catalogPriceArs) || catalogPriceArs < 1 || catalogPriceArs > 100_000_000) return null;
  return { plan, amountArs: catalogPriceArs };
}
