import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createPublicClient } from "@/lib/supabase/public";
import PublicMemorialOffline from "@/components/memorials/PublicMemorialOffline";
import PublicMemorialGallery from "@/components/memorials/PublicMemorialGallery";
import PrivateMemorialVideoPlayback from "@/components/memorials/PrivateMemorialVideoPlayback";
import PublicCondolenceBook, { type PublicCondolence } from "@/components/memorials/PublicCondolenceBook";
import MemorialShareActions from "@/components/memorials/MemorialShareActions";
import { getRuntimeEnv } from "@/lib/runtime-env";
import { InMemoriLogo } from "@/components/brand/InMemoriLogo";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

type PublicPhoto = { path: string; sort_order: number };
type PublicFamilyLink = { slug: string; full_name: string; category: "person" | "pet" | "historical"; relationship: string };
type PublicTimeCapsule = { title: string; message: string; unlock_date: string; released_at: string };
const familyLabels: Record<string,string> = { parent: "Progenitor/a", child: "Hijo/a", spouse: "Cónyuge", sibling: "Hermano/a", grandparent: "Abuelo/a", grandchild: "Nieto/a", other: "Familiar" };
const PUBLIC_CONDOLENCE_PAGE_SIZE = 50;
type PublicMemorial = {
  slug: string; category: "person" | "pet" | "historical"; story_purpose: "memorial" | "personal_story" | "pet_profile" | "family_album" | "celebration" | "legacy"; life_status: "alive" | "deceased" | null; full_name: string;
  birth_date: string | null; death_date: string | null; epitaph: string | null; biography: string | null;
  cemetery_name: string | null; grave_lat: number | null; grave_lng: number | null;
  grave_sector_notes: string | null; photos: PublicPhoto[]; family_links: PublicFamilyLink[]; published_at: string; has_private_video: boolean; time_capsules: PublicTimeCapsule[]; condolences: PublicCondolence[]; accepting_condolences: boolean;
  condolence_has_more: boolean; condolence_next_offset: number;
};

async function loadMemorial(slug: string): Promise<PublicMemorial | null> {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) return null;
  const supabase = createPublicClient();
  const { data, error } = await supabase.from("public_memorial_profiles").select("*").eq("slug", slug).maybeSingle();
  if (error) throw new Error("PUBLIC_MEMORIAL_PROFILE_READ_FAILED");
  if (!data) return null;

  const { data: capsules, error: capsulesError } = await supabase.from("public_memorial_time_capsules")
    .select("title,message,unlock_date,released_at").eq("slug", slug).order("unlock_date", { ascending: true });
  if (capsulesError || !Array.isArray(capsules)) throw new Error("PUBLIC_MEMORIAL_CAPSULES_READ_FAILED");

  const { data: condolenceSettings, error: settingsError } = await supabase.from("public_memorial_condolence_settings")
    .select("accepting_messages").eq("slug",slug).maybeSingle();
  if (settingsError) throw new Error("PUBLIC_MEMORIAL_CONDOLENCE_SETTINGS_READ_FAILED");
  const acceptingCondolences = condolenceSettings?.accepting_messages === true;

  let condolences: PublicCondolence[] = [];
  let condolenceHasMore = false;
  if (acceptingCondolences) {
    const result = await supabase.from("public_memorial_condolences")
      .select("id,author_name,message,created_at,candle_lit").eq("slug",slug)
      .order("created_at",{ascending:false}).order("id",{ascending:false})
      .range(0, PUBLIC_CONDOLENCE_PAGE_SIZE);
    if (result.error || !Array.isArray(result.data)) throw new Error("PUBLIC_MEMORIAL_CONDOLENCES_READ_FAILED");
    const rows = result.data as PublicCondolence[];
    condolences = rows.slice(0, PUBLIC_CONDOLENCE_PAGE_SIZE);
    condolenceHasMore = rows.length > PUBLIC_CONDOLENCE_PAGE_SIZE;
  }

  return {
    ...(data as unknown as Omit<PublicMemorial, "time_capsules"|"condolences"|"accepting_condolences"|"condolence_has_more"|"condolence_next_offset">),
    time_capsules: capsules as PublicTimeCapsule[],
    condolences,
    accepting_condolences: acceptingCondolences,
    condolence_has_more: condolenceHasMore,
    condolence_next_offset: condolences.length
  };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  try {
    const memorial = await loadMemorial(slug);
    if (!memorial) return { title: "Homenaje no disponible | InMemori", robots: { index: false, follow: false } };
    return {
      title: `${memorial.full_name} | ${publicPurposeLabel(memorial.story_purpose)} · InMemori`,
      description: memorial.epitaph || `${publicPurposeLabel(memorial.story_purpose)} de ${memorial.full_name}.`,
      robots: { index: true, follow: true },
      openGraph: { title: `${memorial.full_name} | InMemori`, description: memorial.epitaph || "Un espacio para recordar y honrar su historia." }
    };
  } catch {
    return { title: "Homenaje temporalmente no disponible | InMemori", robots: { index: false, follow: false } };
  }
}

function publicPurposeLabel(purpose: PublicMemorial["story_purpose"]) {
  const labels = { memorial: "Homenaje", personal_story: "Historia personal", pet_profile: "Perfil de mascota", family_album: "Álbum familiar", celebration: "Celebración de vida", legacy: "Legado" };
  return labels[purpose] ?? "Historia";
}

function formatDate(value: string | null) {
  if (!value) return null;
  const date = new Date(`${value.slice(0,10)}T12:00:00Z`);
  return new Intl.DateTimeFormat("es-AR", { dateStyle: "long", timeZone: "UTC" }).format(date);
}

export default async function PublicMemorialPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  let memorial: PublicMemorial | null;
  try {
    memorial = await loadMemorial(slug);
  } catch {
    return <main className="grid min-h-screen place-items-center bg-[#FAF9F6] px-5 text-center text-[#0F172A]">
      <section className="max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="font-display text-3xl font-semibold">No pudimos cargar la historia</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">No mostramos una versión incompleta de esta historia. Volvé a intentar en unos instantes.</p>
        <Link href={`/m/${slug}`} className="mt-6 inline-flex rounded-full bg-[#0F172A] px-5 py-3 text-sm font-semibold text-white">Reintentar</Link>
      </section>
    </main>;
  }
  if (!memorial) notFound();
  const supabase = createPublicClient();
  const storageHost = getRuntimeEnv("NEXT_PUBLIC_SUPABASE_URL") ? new URL(getRuntimeEnv("NEXT_PUBLIC_SUPABASE_URL")!).host : "";
  const photos = (memorial.photos ?? []).map(photo => ({
    ...photo,
    url: supabase.storage.from("memorial-public").getPublicUrl(photo.path).data.publicUrl
  }));
  const mapsUrl = memorial.grave_lat !== null && memorial.grave_lng !== null
    ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${memorial.grave_lat},${memorial.grave_lng}`)}&travelmode=walking`
    : null;

  return <main className="min-h-screen bg-[#F2EEE6] text-[#17232B]">
    <meta name="inmemori-public-profile" content="published" />
    <meta name="inmemori-storage-host" content={storageHost} />
    <header className="border-b border-[#17232B]/10 bg-[#FAF9F6]/95 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
        <Link href="/" aria-label="InMemori, inicio"><InMemoriLogo /></Link>
        <span className="text-right text-[10px] font-semibold uppercase tracking-[0.16em] text-amber-700">Historias digitales<br/>Memorias que trascienden</span>
      </div>
    </header>
    <article className="mx-auto max-w-6xl px-5 py-10 sm:py-16">
      <div className="relative mx-auto max-w-4xl overflow-hidden rounded-[2.5rem] bg-[#17232B] px-6 py-14 text-center text-[#FAF9F6] shadow-[0_32px_90px_-48px_rgba(23,35,43,.75)] sm:px-12 sm:py-20">
        <p className="text-xs font-extrabold uppercase tracking-[0.24em] text-[#D9B88A]">{memorial.category === "pet" ? "Una historia de compañía y cariño" : memorial.story_purpose === "memorial" ? "En memoria de" : publicPurposeLabel(memorial.story_purpose)}</p>
        <h1 className="mt-5 font-display text-5xl font-medium leading-[1.02] tracking-[-.04em] text-[#FAF9F6] sm:text-7xl">{memorial.full_name}</h1>
        {memorial.category === "pet" && <p className="mx-auto mt-4 max-w-xl text-base leading-7 text-[#E7E0D5]">Una vida compartida hecha de juegos, compañía y momentos que merecen seguir cerca.</p>}
        {memorial.category === "historical" && <p className="mt-2 text-sm text-slate-500">Figura histórica</p>}
        {memorial.life_status && <p className="mt-3 inline-flex rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-[#E7E0D5]">{memorial.category === "pet" ? (memorial.life_status === "alive" ? "Acompañando esta historia" : "Siempre en nuestros recuerdos") : (memorial.life_status === "alive" ? "Historia en vida" : "En memoria")}</p>}
        {(memorial.birth_date || memorial.death_date) && <p className="mt-5 text-sm text-[#E7E0D5]">
          {formatDate(memorial.birth_date)}{memorial.birth_date && memorial.death_date ? " — " : ""}{formatDate(memorial.death_date)}
        </p>}
        {memorial.epitaph && <blockquote className="mx-auto mt-8 max-w-2xl font-display text-2xl italic leading-relaxed text-[#F1DCC0] sm:text-3xl">“{memorial.epitaph}”</blockquote>}
        <MemorialShareActions title={memorial.full_name} shareLabel={memorial.story_purpose === "memorial" ? "homenaje" : "historia"} />
      </div>

      <PublicMemorialGallery photos={photos} memorialName={memorial.full_name} isPet={memorial.category === "pet"} />

      {memorial.biography && <section className="mx-auto mt-16 max-w-3xl rounded-[2rem] bg-[#FAF9F6] p-7 sm:p-10" aria-labelledby="story-title">
        <p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-[#A66B4B]">{memorial.category === "pet" ? "Su personalidad, sus costumbres, su mundo" : "Palabras para conservar"}</p><h2 id="story-title" className="mt-2 font-display text-3xl font-medium">{memorial.category === "pet" ? `La historia de ${memorial.full_name}` : "Su historia"}</h2>
        <p className="mt-4 whitespace-pre-wrap text-base leading-8 text-slate-700">{memorial.biography}</p>
      </section>}

      {memorial.story_purpose === "memorial" && (memorial.cemetery_name || mapsUrl || memorial.grave_sector_notes) && <section className="mx-auto mt-12 max-w-2xl rounded-2xl border border-slate-200 bg-white p-5 sm:p-7" aria-labelledby="place-title">
        <h2 id="place-title" className="font-display text-xl font-semibold">Lugar de descanso</h2>
        {memorial.cemetery_name && <p className="mt-3 text-sm text-slate-700">{memorial.cemetery_name}</p>}
        {memorial.grave_sector_notes && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{memorial.grave_sector_notes}</p>}
        {mapsUrl && <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex rounded-full bg-[#0F172A] px-5 py-3 text-sm font-semibold text-white hover:bg-slate-700">Cómo llegar a la lápida</a>}
      </section>}

      {memorial.family_links?.length > 0 && <section className="mx-auto mt-12 max-w-2xl rounded-2xl border border-amber-200 bg-white p-5 sm:p-7" aria-labelledby="family-tree-title">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-700">Nuestra historia compartida</p>
        <h2 id="family-tree-title" className="mt-1 font-display text-2xl font-semibold">Árbol familiar</h2>
        <div className="mt-5 flex flex-col items-center">
          <div className="min-w-48 rounded-xl border-2 border-[#0F172A] bg-[#FAF9F6] px-5 py-3 text-center">
            <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800">{memorial.story_purpose === "memorial" ? "Este homenaje" : "Esta historia"}</p>
            <p className="mt-1 font-display font-semibold text-slate-900">{memorial.full_name}</p>
          </div>
          <div aria-hidden="true" className="h-6 w-px bg-amber-400" />
          <ul className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">{memorial.family_links.map(link => <li key={link.slug} className="relative rounded-xl border border-slate-200 border-l-4 border-l-amber-400 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">{familyLabels[link.relationship] || "Familiar"}</p>
            <Link href={`/m/${link.slug}`} className="mt-1 inline-flex font-semibold text-slate-900 underline decoration-amber-500 underline-offset-4">{link.full_name}</Link>
            <p className="mt-1 text-xs text-slate-500">{link.category === "pet" ? "Mascota" : link.category === "historical" ? "Figura histórica" : "Persona"}</p>
          </li>)}</ul>
        </div>
      </section>}

      {memorial.story_purpose === "memorial" && <PublicCondolenceBook slug={memorial.slug} messages={memorial.condolences} acceptingMessages={memorial.accepting_condolences}
        initialHasMore={memorial.condolence_has_more} initialNextOffset={memorial.condolence_next_offset} />}

      {memorial.story_purpose === "legacy" && memorial.time_capsules.length > 0 && <section className="mx-auto mt-12 max-w-2xl rounded-2xl border border-amber-200 bg-white p-5 sm:p-7" aria-labelledby="time-capsules-title">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-700">Mensajes que esperaron su momento</p>
        <h2 id="time-capsules-title" className="mt-1 font-display text-2xl font-semibold">Cápsulas del tiempo</h2>
        <ul className="mt-5 space-y-4">{memorial.time_capsules.map((capsule,index) => <li key={index} className="rounded-xl border border-slate-200 bg-[#FAF9F6] p-4 sm:p-5">
          <h3 className="font-display text-lg font-semibold">{capsule.title}</h3>
          <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-slate-700">{capsule.message}</p>
          <p className="mt-3 text-xs text-slate-500">Abierta el {new Intl.DateTimeFormat("es-AR",{dateStyle:"long",timeStyle:"short"}).format(new Date(capsule.released_at))}</p>
        </li>)}</ul>
      </section>}
      
            <PublicMemorialOffline slug={memorial.slug} />

      {memorial.has_private_video && <>
        <aside className="mx-auto mt-10 max-w-2xl rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950">
          El video de esta historia se conserva en modo privado. Por respeto a la privacidad configurada en YouTube, no está disponible para reproducción pública desde esta página.
        </aside>
        <PrivateMemorialVideoPlayback slug={memorial.slug} />
      </>}

      <footer className="mt-16 border-t border-slate-200 pt-6 text-center">
        <p className="font-display text-lg">{memorial.category === "pet" ? "Las huellas del cariño permanecen." : memorial.story_purpose === "memorial" ? "Sus historias viven para siempre." : "Una historia para conservar y compartir."}</p>
        <p className="mt-2 text-xs text-slate-500">InMemori · Historias que permanecen</p>
      </footer>
    </article>
  </main>;
}
