import { z } from "zod";

export const publicCondolenceSchema = z.object({
  authorName: z.string().trim().min(2).max(80).refine(value => !/[<>\u0000-\u001f\u007f]/.test(value)),
  message: z.string().trim().min(1).max(1000).refine(value => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)),
  lightCandle: z.boolean().default(false),
  website: z.string().max(200).optional(),
  submissionKey: z.string().uuid()
}).strict();

export const condolenceOwnerActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("consent"), enabled: z.boolean() }).strict(),
  z.object({ action: z.enum(["approve","reject"]), condolenceId: z.string().uuid() }).strict()
]);
export const condolenceDeleteSchema = z.object({ condolenceId: z.string().uuid() }).strict();
