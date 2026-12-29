import { z } from "zod";

const dateField = z.string().date().nullable();
const nullableText = (max: number) => z.string().trim().max(max).nullable();

export const memorialWizardSchema = z.object({
  slug: z.string().trim().min(3).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  category: z.enum(["person", "pet"]),
  story_purpose: z.enum(["memorial","personal_story","pet_profile","family_album","celebration","legacy"]).default("memorial"),
  life_status: z.enum(["alive","deceased","not_specified"]).default("not_specified"),
  full_name: z.string().trim().min(2).max(120),
  birth_date: dateField,
  death_date: dateField,
  epitaph: nullableText(180),
  cemetery_name: nullableText(180),
  grave_lat: z.number().min(-90).max(90).nullable(),
  grave_lng: z.number().min(-180).max(180).nullable(),
  grave_sector_notes: nullableText(1000)
}).strict().superRefine((value, context) => {
  if (value.birth_date && value.death_date && value.birth_date > value.death_date) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["death_date"], message: "La fecha de fallecimiento no puede ser anterior al nacimiento." });
  }
  if ((value.grave_lat === null) !== (value.grave_lng === null)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["grave_lng"], message: "Ingresá ambas coordenadas GPS o dejá ambas vacías." });
  }
});

export function slugifyMemorialName(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70);
}

export const PAID_ORDER_STATUSES = ["paid", "queued_render", "ready_to_print", "printed", "shipped"] as const;

export function isPaidOrder(status: string, paidAt: string | null, paymentId: string | null, providerStatus: string | null): boolean {
  return (PAID_ORDER_STATUSES as readonly string[]).includes(status)
    && Boolean(paidAt && paymentId && providerStatus === "approved");
}


export const memorialEditSchema = z.object({
  slug: z.string().trim().min(3).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  category: z.enum(["person", "pet", "historical"]),
  story_purpose: z.enum(["memorial","personal_story","pet_profile","family_album","celebration","legacy"]),
  life_status: z.enum(["alive","deceased","not_specified"]),
  full_name: z.string().trim().min(2).max(120),
  birth_date: dateField,
  death_date: dateField,
  epitaph: nullableText(180),
  biography: nullableText(10000),
  cemetery_name: nullableText(180),
  grave_lat: z.number().finite().min(-90).max(90).nullable(),
  grave_lng: z.number().finite().min(-180).max(180).nullable(),
  grave_sector_notes: nullableText(1000)
}).strict().superRefine((value, context) => {
  if (value.birth_date && value.death_date && value.birth_date > value.death_date) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["death_date"], message: "La fecha de fallecimiento no puede ser anterior al nacimiento." });
  }
  if ((value.grave_lat === null) !== (value.grave_lng === null)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["grave_lng"], message: "Ingresá ambas coordenadas GPS o dejá ambas vacías." });
  }
});


export function buildMemorialBiographyUpdate(currentAiBiography: string | null, biography: string | null): { biography_raw?: string | null; biography_ai_enhanced?: string | null } {
  if (biography === null) return { biography_raw: null, biography_ai_enhanced: null };
  return currentAiBiography !== null
    ? { biography_ai_enhanced: biography }
    : { biography_raw: biography };
}


export type FreeMemorialDraftIdentity = {
  slug: string;
  category: "person" | "pet" | "historical";
  story_purpose: "memorial" | "personal_story" | "pet_profile" | "family_album" | "celebration" | "legacy";
  life_status: "alive" | "deceased" | "not_specified";
  full_name: string;
  birth_date: string | null;
  death_date: string | null;
  epitaph: string | null;
  biography_raw: string | null;
};

export function isSameFreeMemorialDraft(
  existing: FreeMemorialDraftIdentity,
  submitted: FreeMemorialDraftIdentity
): boolean {
  return existing.slug === submitted.slug
    && existing.category === submitted.category
    && existing.story_purpose === submitted.story_purpose
    && existing.life_status === submitted.life_status
    && existing.full_name === submitted.full_name
    && existing.birth_date === submitted.birth_date
    && existing.death_date === submitted.death_date
    && (existing.epitaph ?? null) === (submitted.epitaph ?? null)
    && (existing.biography_raw ?? null) === (submitted.biography_raw ?? null);
}

export const publishedMemorialDetailsSchema = z.object({
  full_name: z.string().trim().min(2).max(120), birth_date: dateField, death_date: dateField,
  epitaph: nullableText(180),
  biography: z.string().trim().max(6000).refine(value => value.length === 0 || value.length >= 30, "La biografía debe tener al menos 30 caracteres o quedar vacía.").nullable(),
  cemetery_name: nullableText(180),
  grave_lat: z.number().finite().min(-90).max(90).nullable(),
  grave_lng: z.number().finite().min(-180).max(180).nullable(),
  grave_sector_notes: nullableText(1000)
}).strict().superRefine((value, context) => {
  if (value.birth_date && value.death_date && value.birth_date > value.death_date)
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["death_date"], message: "La fecha de fallecimiento no puede ser anterior al nacimiento." });
  if ((value.grave_lat === null) !== (value.grave_lng === null))
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["grave_lng"], message: "Ingresá ambas coordenadas GPS o dejá ambas vacías." });
});
