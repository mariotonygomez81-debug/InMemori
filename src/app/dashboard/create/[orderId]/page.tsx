import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { MemorialWizardForm } from "@/components/memorials/MemorialWizardForm";
import { PaidMemorialPhotoGallery } from "@/components/memorials/PaidMemorialPhotoGallery";
import { BiographyAiEditor } from "@/components/memorials/BiographyAiEditor";
import { RenderMemorialPanel } from "@/components/memorials/RenderMemorialPanel";
import { MemorialPublicationPanel } from "@/components/memorials/MemorialPublicationPanel";
import MemorialFamilyManager from "@/components/memorials/MemorialFamilyManager";
import MemorialCondolencesManager from "@/components/memorials/MemorialCondolencesManager";
import MemorialTimeCapsulesManager from "@/components/memorials/MemorialTimeCapsulesManager";
import { createClient } from "@/lib/supabase/server";
import { isPaidOrder } from "@/lib/memorial-wizard";
import { isMemorialAudioFeatureEnabled } from "@/lib/memorial-audio-feature";

type WizardMemorial = {
  id: string; slug: string; category: "person" | "pet"; full_name: string;
  birth_date: string | null; death_date: string | null; epitaph: string | null;
  cemetery_name: string | null; grave_lat: number | null; grave_lng: number | null;
  grave_sector_notes: string | null;
  biography_raw: string | null; biography_ai_source: string | null; biography_ai_enhanced: string | null; biography_ai_consent_at: string | null;
  is_public: boolean; published_at: string | null;
};

export default async function CreateMemorialWizardPage({ params }: { params: { orderId: string } }) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: order, error } = await supabase.from("orders")
    .select("id,status,amount_ars,paid_at,mp_payment_id,mp_provider_status,plans(name,slug)")
    .eq("id", params.orderId).eq("user_id", user.id).maybeSingle();
  if (error || !order) notFound();
  if (!isPaidOrder(order.status, order.paid_at, order.mp_payment_id, order.mp_provider_status)) redirect("/dashboard");

  const { data: memorial, error: memorialError } = await supabase.from("memorials")
    .select("id,slug,category,full_name,birth_date,death_date,epitaph,cemetery_name,grave_lat,grave_lng,grave_sector_notes,biography_raw,biography_ai_source,biography_ai_enhanced,biography_ai_consent_at,is_public,published_at")
    .eq("order_id", order.id).eq("user_id", user.id).maybeSingle();
  if (memorialError) notFound();

  const plan = Array.isArray(order.plans) ? order.plans[0] : order.plans;
  const published = Boolean(memorial?.is_public && memorial.published_at);
  return (
    <main className="min-h-screen bg-[#FAF9F6]">
      <header className="border-b border-slate/10 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-5">
          <Link href="/dashboard" className="text-sm font-semibold text-amber-800 hover:underline">← Mi espacio</Link>
          <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">Pago verificado</span>
        </div>
      </header>
      <section className="mx-auto max-w-3xl px-5 py-10 sm:py-14">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#D97706]">InMemori · Crear homenaje</p>
        <h1 className="mt-3 font-display text-4xl font-semibold">Comencemos por su historia</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">Orden {order.id.slice(0, 8)} · {plan?.name ?? "Plan contratado"} · ${Number(order.amount_ars).toLocaleString("es-AR")} ARS</p>
        <div className="mt-8 rounded-2xl border border-slate/10 bg-white p-6 shadow-sm sm:p-8">
          <MemorialWizardForm orderId={order.id} initialMemorial={(memorial as WizardMemorial | null) ?? null} />
          {memorial && <BiographyAiEditor memorialId={memorial.id} initialSource={memorial.biography_ai_source ?? memorial.biography_raw} initialBiography={memorial.biography_ai_enhanced} consentAt={memorial.biography_ai_consent_at} />}
          {memorial && <PaidMemorialPhotoGallery memorialId={memorial.id} />}
          {memorial && (plan?.slug === "homenaje" || plan?.slug === "legado") && <RenderMemorialPanel memorialId={memorial.id} audioFeatureEnabled={isMemorialAudioFeatureEnabled()} />}
          {memorial && <MemorialPublicationPanel memorialId={memorial.id} />}
          {memorial && <MemorialFamilyManager memorialId={memorial.id} />}
          {memorial && <MemorialCondolencesManager memorialId={memorial.id} published={published} />}
          {memorial && plan?.slug === "legado" && <MemorialTimeCapsulesManager memorialId={memorial.id} published={published} />}
        </div>
      </section>
    </main>
  );
}
