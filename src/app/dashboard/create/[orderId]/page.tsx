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

function ContinueStage({ href, label = "Continuar" }: { href: string; label?: string }) {
  return <div className="mt-6 flex justify-end border-t border-slate/10 pt-5">
    <Link href={href} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#0F172A] px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D97706]">
      {label} <span aria-hidden="true">→</span>
    </Link>
  </div>;
}

type WizardMemorial = {
  id: string; slug: string; category: "person" | "pet"; full_name: string;
  birth_date: string | null; death_date: string | null; epitaph: string | null;
  cemetery_name: string | null; grave_lat: number | null; grave_lng: number | null;
  grave_sector_notes: string | null;
  biography_raw: string | null; biography_ai_source: string | null; biography_ai_enhanced: string | null; biography_ai_consent_at: string | null;
  is_public: boolean; is_preview_draft: boolean; published_at: string | null;
};

export default async function CreateMemorialWizardPage({ params }: { params: Promise<{ orderId: string }> }) {\n  const { orderId } = await params;
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: order, error } = await supabase.from("orders")
    .select("id,status,amount_ars,paid_at,mp_payment_id,mp_provider_status,plans(name,slug)")
    .eq("id", orderId).eq("user_id", user.id).maybeSingle();
  if (error || !order) notFound();
  if (!isPaidOrder(order.status, order.paid_at, order.mp_payment_id, order.mp_provider_status)) redirect("/dashboard");

  const { data: memorial, error: memorialError } = await supabase.from("memorials")
    .select("id,slug,category,full_name,birth_date,death_date,epitaph,cemetery_name,grave_lat,grave_lng,grave_sector_notes,biography_raw,biography_ai_source,biography_ai_enhanced,biography_ai_consent_at,is_public,is_preview_draft,published_at")
    .eq("order_id", order.id).eq("user_id", user.id).maybeSingle();
  if (memorialError) notFound();

  const plan = Array.isArray(order.plans) ? order.plans[0] : order.plans;
  const published = Boolean(memorial?.is_public && !memorial.is_preview_draft && memorial.published_at);
  return (
    <main className="min-h-screen bg-[#FAF9F6]">
      <header className="border-b border-slate/10 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-5">
          <Link href="/dashboard" className="text-sm font-semibold text-amber-800 hover:underline">← Mi espacio</Link>
          <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">Pago verificado</span>
        </div>
      </header>
      <section className="mx-auto max-w-3xl px-5 py-10 sm:py-14">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#D97706]">InMemori · {published ? "Administrar homenaje" : "Crear homenaje"}</p>
        <h1 className="mt-3 font-display text-4xl font-semibold">{published ? "Actualizar sus recuerdos" : "Comencemos por su historia"}</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">Orden {order.id.slice(0, 8)} · {plan?.name ?? "Plan contratado"} · ${Number(order.amount_ars).toLocaleString("es-AR")} ARS</p>
        <div className="mt-8 rounded-2xl border border-slate/10 bg-white p-6 shadow-sm sm:p-8">
          <section id="identidad" aria-labelledby="identity-stage-title" className="scroll-mt-6">
            <h2 id="identity-stage-title" className="sr-only">Etapa 1 · Identidad y datos del homenaje</h2>
            <MemorialWizardForm orderId={order.id} initialMemorial={(memorial as WizardMemorial | null) ?? null} published={published}
              initialBiography={memorial?.biography_ai_enhanced ?? memorial?.biography_raw ?? ""} />
            {memorial && <ContinueStage href="#historia" />}
          </section>
          {memorial && <>
            <section id="historia" className="scroll-mt-6" aria-label="Etapa 2 · Biografía">
              {!published && <BiographyAiEditor memorialId={memorial.id} initialSource={memorial.biography_ai_source ?? memorial.biography_raw} initialBiography={memorial.biography_ai_enhanced} consentAt={memorial.biography_ai_consent_at} />}
              <ContinueStage href="#recuerdos" />
            </section>
            <section id="recuerdos" className="scroll-mt-6" aria-label="Etapa 3 · Fotografías">
              <PaidMemorialPhotoGallery memorialId={memorial.id} published={published} />
              <ContinueStage href={plan?.slug === "homenaje" || plan?.slug === "legado" ? "#video" : "#publicacion"} />
            </section>
            {(plan?.slug === "homenaje" || plan?.slug === "legado") && <section id="video" className="scroll-mt-6" aria-label="Etapa 4 · Video homenaje">
              <RenderMemorialPanel memorialId={memorial.id} slug={memorial.slug} published={published} audioFeatureEnabled={isMemorialAudioFeatureEnabled()} />
              <ContinueStage href="#publicacion" />
            </section>}
            <section id="publicacion" className="scroll-mt-6" aria-label="Etapa 5 · Publicación">
              <MemorialPublicationPanel memorialId={memorial.id} />
              <ContinueStage href="#familia" />
            </section>
            <section id="familia" className="scroll-mt-6" aria-label="Etapa 6 · Árbol familiar">
              <MemorialFamilyManager memorialId={memorial.id} />
              <ContinueStage href="#condolencias" />
            </section>
            <section id="condolencias" className="scroll-mt-6" aria-label="Etapa 7 · Condolencias">
              <MemorialCondolencesManager memorialId={memorial.id} published={published} />
              <ContinueStage href={plan?.slug === "legado" ? "#capsulas" : "#finalizar"} />
            </section>
            {plan?.slug === "legado" && <section id="capsulas" className="scroll-mt-6" aria-label="Etapa 8 · Cápsulas del tiempo">
              <MemorialTimeCapsulesManager memorialId={memorial.id} published={published} />
              <ContinueStage href="#finalizar" />
            </section>}
            <section id="finalizar" className="mt-8 rounded-2xl border border-slate/10 bg-[#FAF9F6] p-5 text-center" aria-labelledby="finish-stage-title">
              <h2 id="finish-stage-title" className="font-display text-xl font-semibold">Tu homenaje, paso a paso</h2>
              <p className="mt-2 text-sm text-slate-600">Podés volver a editarlo desde tu espacio. Continuar no publica contenido ni cambia su privacidad.</p>
              <Link href="/dashboard" className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50">Finalizar y volver a mi espacio</Link>
            </section>
          </>}
        </div>
      </section>
    </main>
  );
}
