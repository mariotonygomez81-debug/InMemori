import { z } from "zod";

export const partnerCommissionSettlementSchema = z.object({
  partnerId: z.string().uuid(),
  orderIds: z.array(z.string().uuid()).min(1).max(200).refine(
    (ids) => new Set(ids).size === ids.length,
    "No repitas órdenes en una liquidación."
  ),
  reference: z.string().trim().min(3).max(120),
  notes: z.string().trim().max(500).optional()
}).strict();

export type PartnerCommissionSettlementInput = z.infer<typeof partnerCommissionSettlementSchema>;

export type EligiblePartnerCommissionOrder = {
  id: string;
  amount_ars: number;
  commission_ars: number;
};

export function summarizeCommissionSelection(orders: EligiblePartnerCommissionOrder[]) {
  return {
    orderCount: orders.length,
    totalArs: orders.reduce((total, order) => total + Number(order.commission_ars), 0),
    salesArs: orders.reduce((total, order) => total + Number(order.amount_ars), 0)
  };
}
