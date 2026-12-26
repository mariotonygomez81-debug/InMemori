import { commercialPlans, getCommercialPlan } from "./commercial";

export type CommercialCatalogPrice = { slug: string; price_ars: number | string };
export type CommercialCatalogPlan = Omit<(typeof commercialPlans)[number], "priceArs"> & { priceArs: number };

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
  const merged = commercialPlans.map(plan => {
    const priceArs = prices.get(plan.slug);
    return priceArs === undefined ? null : { ...plan, priceArs };
  });
  return merged.every((plan): plan is CommercialCatalogPlan => plan !== null) ? merged : null;
}

export function getCommercialCatalogPlan(slug: string, priceArs: unknown): CommercialCatalogPlan | null {
  const plan = getCommercialPlan(slug);
  const price = validPrice(priceArs);
  return plan && price !== null ? { ...plan, priceArs: price } : null;
}
