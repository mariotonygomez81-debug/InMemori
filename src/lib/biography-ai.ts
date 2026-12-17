import { z } from "zod";
import { getCommercialPlan } from "@/lib/commercial";

export const biographySourceSchema = z.string().trim().min(30, "Contanos un poco más; necesitás al menos 30 caracteres.")
  .max(5000, "La historia no puede superar los 5.000 caracteres.");
export const biographyGenerateSchema = z.object({
  sourceBiography: biographySourceSchema,
  consent: z.literal(true, { errorMap: () => ({ message: "Necesitamos tu consentimiento explícito para usar IA." }) })
}).strict();
export const biographySaveSchema = z.object({
  biography: z.string().trim().min(30).max(6000)
}).strict();

export function planIncludesAiBiography(slug: string): boolean {
  const plan = getCommercialPlan(slug);
  if (!plan) return false;
  // Homenaje y Legado heredan explícitamente todas las prestaciones de Esencial.
  const features: readonly string[] = plan.features;
  return features.some((feature) => feature === "Biografía asistida por IA") ||
    (slug === "homenaje" && features.some((feature) => feature === "Todo lo de Esencial")) ||
    (slug === "legado" && features.some((feature) => feature === "Todo lo de Homenaje"));
}

export function buildBiographyPrompt(source: string, memorialName: string, category: "person" | "pet"): string {
  return [
    "Redactá una biografía conmemorativa en español rioplatense.",
    "Tono cálido, respetuoso, sobrio y humano; evitá clichés, exageraciones y afirmaciones inventadas.",
    "No agregues fechas, parentescos, logros, lugares ni hechos que no estén en el texto fuente.",
    "No diagnostiques ni supongas circunstancias de fallecimiento.",
    "Si faltan datos, conservá la generalidad y no inventes detalles.",
    "Devolvé únicamente la biografía final, sin título, introducción ni comentarios.",
    `Homenajeado: ${memorialName}. Categoría: ${category === "pet" ? "mascota" : "persona"}.`,
    "Texto aportado por la familia:",
    source
  ].join("\n\n");
}

export function biographyProviderHttpStatus(status: number): number {
  if (status === 429) return 429;
  return status >= 500 ? 503 : 502;
}

export function extractGeminiBiography(payload: unknown): string | null {
  const schema = z.object({
    candidates: z.array(z.object({
      content: z.object({ parts: z.array(z.object({ text: z.string() })) })
    })).min(1)
  });
  const parsed = schema.safeParse(payload);
  if (!parsed.success) return null;
  const text = parsed.data.candidates[0]?.content.parts.map(part => part.text).join("\\n").trim() ?? "";
  return text.length >= 30 && text.length <= 6000 ? text : null;
}
