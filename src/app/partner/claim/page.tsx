import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { ClaimCounterIntake } from "@/components/partners/ClaimCounterIntake";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function PartnerClaimPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const resolvedSearchParams = await searchParams;
  const token = resolvedSearchParams.token ?? "";
  if (!/^[a-f0-9]{64}$/.test(token)) {
    return <main className="grid min-h-screen place-items-center bg-alabaster px-5"><p className="text-sm text-slate/65">El enlace de continuación es inválido.</p></main>;
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    const next = "/partner/claim?token=" + encodeURIComponent(token);
    redirect("/login?next=" + encodeURIComponent(next));
  }
  return (
    <main className="grid min-h-screen place-items-center bg-alabaster px-5 py-12">
      <div className="w-full max-w-xl"><ClaimCounterIntake token={token}/></div>
    </main>
  );
}
