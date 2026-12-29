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
import { MemorialPlanWorkspace } from "@/components/memorials/MemorialPlanWorkspace";
import { createClient } from "@/lib/supabase/server";
import { isPaidOrder } from "@/lib/memorial-wizard";
import { isMemorialAudioFeatureEnabled } from "@/lib/memorial-audio-feature";

type WizardMemorial = {
  id: string; slug: string; category: "person" | "pet"; story_purpose: "memorial" | "personal_story" | "pet_profile" | "family_album" | "celebration" | "legacy"; life_status: "alive" | "deceased" | "not_specified"; full_name: string;
  birth_date: string | null; death_date: string | null; epitaph: string | null;
  cemetery_name: string | null; grave_lat: number | null; grave_lng: number | null;
  grave_sector_notes: string | null;
  biography_raw: string | null; biography_ai_source: string | null; biography_ai_enhanced: string | null; biography_ai_consent_at: string | null;
  is_public: boolean; is_preview_draft: boolean; published_at: string | null;
};

export default async function CreateMemorialWizardPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: order, error } = await supabase.from("orders")
    .select("id,status,amount_ars,paid_at,mp_payment_id,mp_provider_status,plans(name,slug)")
    .eq("id", orderId).eq("user_id", user.id).maybeSingle();
  if (error || !order) notFound();
  if (!isPaidOrder(order.status, order.paid_at, order.mp_payment_id, order.mp_provider_status)) redirect("/dashboard");

  const { data: memorial, error: memorialError } = await supabase.from("memorials")
    .select("id,slug,category,story_purpose,life_status,full_name,birth_date,death_date,epitaph,cemetery_name,grave_lat,grave_lng,grave_sector_notes,biography_raw,biography_ai_source,biography_ai_enhanced,biography_ai_consent_at,is_public,is_preview_draft,published_at")
    .eq("order_id", order.id).eq("user_id", user.id).maybeSingle();
  if (memorialError) notFound();

  const plan = Array.isArray(order.plans) ? order.plans[0] : order.plans;
  const published = Boolean(memorial?.is_public && !memorial.is_preview_draft && memorial.published_at);

  const stages = [
    {
      id: "identidad",
      title: "Identidad y datos",
      description: "Definí a quién está dedicada la historia y revisá sus datos principales. Podés volver a esta etapa cuando quieras.",
      content: <MemorialWizardForm orderId={order.id} initialMemorial={(memorial as WizardMemorial | null) ?? null} published={published}
        initialBiography={memorial?.biography_ai_enhanced ?? memorial?.biography_raw ?? ""} />
    },
    ...(memorial ? [
      ...(!published ? [{
        id: "historia",
        title: "Historia y biografía",
        description: "Escribí la historia con tus palabras y, si lo deseás, prepará una versión asistida con consentimiento explícito.",
        content: <BiographyAiEditor memorialId={memorial.id} initialSource={memorial.biography_ai_source ?? memorial.biography_raw} initialBiography={memorial.biography_ai_enhanced} consentAt={memorial.biography_ai_consent_at} />
      }] : []),
      {
        id: "recuerdos",
        title: "Fotografías",
        description: "Organizá las imágenes incluidas en tu plan y revisá su estado de carga.",
        content: <PaidMemorialPhotoGallery memorialId={memorial.id} published={published} />
      },
      ...((plan?.slug === "homenaje" || plan?.slug === "legado") ? [{
        id: "video",
        title: "Video homenaje",
        description: "Configurá y consultá el proceso de video disponible en tu plan. La carga a YouTube mantiene su privacidad y estados reales.",
        content: <RenderMemorialPanel memorialId={memorial.id} slug={memorial.slug} published={published} audioFeatureEnabled={isMemorialAudioFeatureEnabled()} />
      }] : []),
      {
        id: "publicacion",
        title: "Publicación",
        description: "Revisá las condiciones de publicación y decidí por separado si corresponde compartir la historia.",
        content: <MemorialPublicationPanel memorialId={memorial.id} />
      },
      {
        id: "familia",
        title: "Árbol familiar",
        description: "Administrá los vínculos familiares asociados a esta historia.",
        content: <MemorialFamilyManager memorialId={memorial.id} />
      },
      {
        id: "condolencias",
        title: "Mensajes y condolencias",
        description: "Gestioná los mensajes y su moderación desde las herramientas disponibles.",
        content: <MemorialCondolencesManager memorialId={memorial.id} published={published} />
      },
      ...(plan?.slug === "legado" ? [{
        id: "capsulas",
        title: "Cápsulas del tiempo",
        description: "Configurá las cápsulas incluidas en Legado y revisá sus fechas de apertura.",
        content: <MemorialTimeCapsulesManager memorialId={memorial.id} published={published} />
      }] : []),
      {
        id: "finalizar",
        title: "Resumen y salida",
        description: "Tu homenaje permanece bajo tu control. Volver a tu espacio no publica contenido ni cambia su privacidad.",
        content: <section className="rounded-2xl border border-slate/10 bg-[#FAF9F6] p-6 text-center" aria-labelledby="finish-stage-title">
          <h3 id="finish-stage-title" className="font-display text-xl font-semibold">Tu homenaje, paso a paso</h3>
          <p className="mt-2 text-sm text-slate-600">Podés volver a editarlo desde tu espacio. Avanzar entre etapas no publica contenido ni cambia su privacidad.</p>
          <Link href="/dashboard" className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B88655]">Finalizar y volver a mi espacio</Link>
        </section>
      }
    ] : [])
  ];

  return (
    <main className="min-h-screen bg-[#FAF9F6]">
      <header className="border-b border-slate/10 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-5">
          <Link href="/dashboard" className="text-sm font-semibold text-amber-800 hover:underline">← Mi espacio</Link>
          <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">Pago verificado</span>
        </div>
      </header>
      <section className="mx-auto max-w-6xl px-5 py-8 sm:py-12">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#D97706]">InMemori · {published ? "Administrar homenaje" : "Crear homenaje"}</p>
        <h1 className="mt-3 font-display text-3xl font-semibold sm:text-4xl">{published ? "Actualizar sus recuerdos" : "Comencemos por su historia"}</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">Orden {order.id.slice(0, 8)} · {plan?.name ?? "Plan contratado"} · ${Number(order.amount_ars).toLocaleString("es-AR")} ARS</p>
        <MemorialPlanWorkspace stages={stages} />
      </section>
    </main>
  );
}
