import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckoutStart } from "@/components/checkout/CheckoutStart";
import { getCommercialPlan } from "@/lib/commercial";

export default async function CheckoutPage({ params }: { params: Promise<{ plan: string }> }) {\n  const { plan: planSlug } = await params;
  const plan = getCommercialPlan(planSlug);
  if (!plan) notFound();
  return (
    <main className="grid min-h-screen place-items-center px-5 py-12">
      <div className="w-full max-w-xl">
        <Link href="/#planes" className="mb-6 inline-block text-sm font-semibold text-amber-800">← Volver a los planes</Link>
        <CheckoutStart plan={plan.slug} name={plan.name} priceArs={plan.priceArs}/>
      </div>
    </main>
  );
}
