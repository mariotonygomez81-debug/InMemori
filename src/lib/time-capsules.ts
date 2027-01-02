import { z } from "zod";

export const TIME_CAPSULE_LIMIT = 10;
export const TIME_CAPSULE_TITLE_MAX = 100;
export const TIME_CAPSULE_MESSAGE_MAX = 5000;
export const TIME_CAPSULE_MIN_LEAD_MS = 60 * 60 * 1000;
export const TIME_CAPSULE_MAX_LEAD_MS = 100 * 365.25 * 24 * 60 * 60 * 1000;

const text = (max: number) => z.string().trim().min(1).max(max);
const unlockDate = z.string().datetime({ offset: true });

export const timeCapsuleCreateSchema = z.object({
  title: text(TIME_CAPSULE_TITLE_MAX),
  message: z.string().trim().max(TIME_CAPSULE_MESSAGE_MAX).optional().default(""),
  unlockDate
}).strict();

export const timeCapsuleUpdateSchema = z.object({
  capsuleId: z.string().uuid(),
  title: text(TIME_CAPSULE_TITLE_MAX).optional(),
  message: z.string().trim().max(TIME_CAPSULE_MESSAGE_MAX).optional(),
  unlockDate: unlockDate.optional()
}).strict().refine(value => Object.keys(value).some(key => key !== "capsuleId"));

export const timeCapsuleConsentSchema = z.object({
  action: z.literal("publicConsent"),
  capsuleId: z.string().uuid(),
  enabled: z.boolean()
}).strict();

export function validateUnlockDate(value: string, now = Date.now()) {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return "La fecha de apertura no es válida.";
  if (timestamp - now < TIME_CAPSULE_MIN_LEAD_MS) return "La apertura debe programarse al menos una hora en el futuro.";
  if (timestamp - now > TIME_CAPSULE_MAX_LEAD_MS) return "La fecha de apertura no puede superar los próximos 100 años.";
  return null;
}

export function isTimeCapsuleEligible(input: {
  orderStatus: string | null;
  paidAt: string | null;
  paymentId: string | null;
  providerStatus: string | null;
  orderAmount: number | null;
  planSlug: string | null;
  planPrice: number | null;
  featureEnabled: boolean;
}) {
  return input.planSlug === "legado" && input.featureEnabled &&
    ["paid","queued_render","ready_to_print","printed","shipped"].includes(input.orderStatus ?? "") &&
    Boolean(input.paidAt && input.paymentId && input.providerStatus === "approved") &&
    input.orderAmount !== null && input.planPrice !== null && input.orderAmount === input.planPrice;
}
