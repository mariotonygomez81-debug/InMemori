import { z } from "zod";

export function isPreviewClaimLeaseActive(token: string | null, expiresAt: string | null, now = Date.now()) {
  if (!token) return false;
  if (!expiresAt) return true;
  const expiry = Date.parse(expiresAt);
  return !Number.isFinite(expiry) || expiry > now;
}

export const anonymousPreviewSchema = z.object({
  category: z.enum(["person", "pet"]),
  story_purpose: z.enum(["memorial","personal_story","pet_profile","family_album","celebration","legacy"]).default("memorial"),
  life_status: z.enum(["alive","deceased","not_specified"]).default("not_specified"),
  full_name: z.string().trim().min(2).max(120),
  birth_date: z.string().date().nullable().optional(),
  death_date: z.string().date().nullable().optional(),
  epitaph: z.string().trim().max(180).nullable().optional(),
  biography_raw: z.string().trim().max(10000).nullable().optional()
}).strict().superRefine((value, context) => {
  if (value.birth_date && value.death_date && value.birth_date > value.death_date) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["death_date"], message: "La fecha de fallecimiento no puede ser anterior al nacimiento." });
  }
  if (value.life_status === "alive" && value.death_date) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["death_date"], message: "Una historia marcada como viva no puede incluir fecha de fallecimiento." });
  }
});

export function validImageHeader(type: string, bytes: Uint8Array): boolean {
  if (type === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "image/png") return bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
  if (type === "image/webp") return bytes.length >= 12 &&
    String.fromCharCode.apply(null, Array.from(bytes.slice(0, 4))) === "RIFF" &&
    String.fromCharCode.apply(null, Array.from(bytes.slice(8, 12))) === "WEBP";
  return false;
}
