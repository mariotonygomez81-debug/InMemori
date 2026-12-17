import { z } from "zod";

export const commercialPlans = [
  {
    slug: "esencial", name: "Esencial", priceArs: 35000, plaques: 1, maxPhotos: 15,
    features: ["Placa 3D con código QR", "Hasta 15 fotografías", "Biografía asistida por IA"]
  },
  {
    slug: "homenaje", name: "Homenaje", priceArs: 50000, plaques: 1, maxPhotos: 30,
    features: ["Todo lo de Esencial", "Video conmemorativo con IA", "Ubicación GPS de la lápida", "Narración por voz"]
  },
  {
    slug: "legado", name: "Legado", priceArs: 70000, plaques: 2, maxPhotos: 60,
    features: ["Todo lo de Homenaje", "2 placas 3D + llavero", "Árbol familiar", "Cápsula del tiempo"]
  }
] as const;

export type CommercialPlanSlug = (typeof commercialPlans)[number]["slug"];
export const commercialPlanSchema = z.enum(["esencial", "homenaje", "legado"]);
export const referralCodeSchema = z.string().trim().min(3).max(40).regex(/^[A-Za-z0-9_-]+$/);

export function normalizePartnerCode(value: unknown): string | null {
  const parsed = referralCodeSchema.safeParse(value);
  return parsed.success ? parsed.data.toUpperCase() : null;
}

export function calculateCommission(amountArs: number, commissionRate: number): number {
  if (!Number.isSafeInteger(amountArs) || amountArs < 0 || !Number.isFinite(commissionRate) || commissionRate < 0 || commissionRate > 1) {
    throw new RangeError("Importe o tasa de comisión inválidos.");
  }
  return Math.round(amountArs * commissionRate);
}

export function planIncludesVideo(slug: string): boolean {
  const plan = getCommercialPlan(slug);
  return Boolean(plan && plan.features.some((feature) => feature === "Video conmemorativo con IA" || feature === "Todo lo de Homenaje") && slug !== "esencial");
}

export function getCommercialPlan(slug: string) {
  return commercialPlans.find((plan) => plan.slug === slug) ?? null;
}

export function buildPreviewRegistrationUrl(id: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    throw new TypeError("Identificador de vista previa inválido.");
  }
  return `/register?${new URLSearchParams({ preview: id }).toString()}`;
}
