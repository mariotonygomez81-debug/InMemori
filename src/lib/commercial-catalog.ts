import { commercialPlans, getCommercialPlan, type CommercialPlanSlug } from "./commercial";

export type CommercialCatalogPrice = { slug: string; price_ars: number | string };
export type CommercialCatalogPlan = {
  slug: CommercialPlanSlug;
  name: string;
  priceArs: number;
  plaques: number;
  maxPhotos: number;
  features: readonly string[];
};

function validPrice(value: unknown): number | null {
  const price = typeof value === "number" ? value : Number(value);
  return Number.isSafeInteger(price) && price > 0 && price <= 100_000_000 ? price : null;
}

/** Combines immutable plan inclusions with the authoritative DB prices.
 * Returns null rather than displaying stale seed prices when the catalog is incomplete.
 */
export function mergeCommercialCatalogPrices(rows: readonly CommercialCatalogPrice[] | null | undefined): CommercialCatalogPlan[] | null {
  if (!Array.isArray(rows)) return null;
  const prices = new Map<string, number>();
  for (const row of rows) {
    const price = validPrice(row.price_ars);
    if (price !== null) prices.set(row.slug, price);
  }
  const merged: CommercialCatalogPlan[] = [];
  for (const plan of commercialPlans) {
    const priceArs = prices.get(plan.slug);
    if (priceArs === undefined) return null;
    merged.push({ ...plan, priceArs });
  }
  return merged;
}

export function getCommercialCatalogPlan(slug: string, priceArs: unknown): CommercialCatalogPlan | null {
  const plan = getCommercialPlan(slug);
  const price = validPrice(priceArs);
  return plan && price !== null ? { ...plan, priceArs: price } : null;
}
