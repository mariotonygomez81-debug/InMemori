import { ModernLandingShell } from "@/components/marketing/ModernLandingShell";
import { createAdminClient } from "@/lib/supabase/admin";
import { mergeCommercialCatalogPrices } from "@/lib/commercial-catalog";
import type { CommercialCatalogPlan } from "@/lib/commercial-catalog";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function HomePage() {
  let plans: CommercialCatalogPlan[] | null = null;
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.from("plans").select("slug,price_ars");
    if (!error) plans = mergeCommercialCatalogPrices(data ?? []);
  } catch {
    plans = null;
  }
  return <ModernLandingShell plans={plans ?? []} />;
}
