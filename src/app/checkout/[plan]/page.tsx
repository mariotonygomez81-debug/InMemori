import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckoutStart } from "@/components/checkout/CheckoutStart";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCommercialCatalogPlan } from "@/lib/commercial-catalog";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function CheckoutPage({ params, searchParams }: {
  params: Promise<{ plan: string }>;
  searchParams: Promise<{ memorial?: string }>;
}) {
  const { plan: planSlug } = await params;
  const { memorial } = await searchParams;
  const admin = createAdminClient();
  const { data: dbPlan, error: planError } = await admin.from("plans").select("slug,price_ars").eq("slug", planSlug).maybeSingle();
  if (planError) throw new Error("No se pudo consultar el catálogo de planes.");
  const plan = dbPlan ? getCommercialCatalogPlan(planSlug, dbPlan.price_ars) : null;
  if (!plan) notFound();
  const memorialId = memorial && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(memorial)
    ? memorial : undefined;
  return (
    <main className="grid min-h-screen place-items-center px-5 py-12">
      <div className="w-full max-w-xl">
        <Link href={memorialId ? `/dashboard/memorials/${memorialId}/preview` : "/#planes"} className="mb-6 inline-block text-sm font-semibold text-amber-800">← Volver a la revisión</Link>
        <CheckoutStart plan={plan.slug} name={plan.name} priceArs={plan.priceArs} memorialId={memorialId}/>
      </div>
    </main>
  );
}
