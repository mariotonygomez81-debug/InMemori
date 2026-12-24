export const dynamic = "force-dynamic";

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const categoryLabels: Record<string, string> = {
  person: "En memoria de",
  pet: "En recuerdo de",
  historical: "Homenaje a"
};

function storyIntroduction(category: string, lifeStatus: string | null) {
  if (lifeStatus === "alive") {
    if (category === "pet") return "La historia de";
    if (category === "historical") return "Conociendo a";
    return "Celebrando la historia de";
  }
  if (lifeStatus !== "deceased") return "La historia de";
  return categoryLabels[category] ?? "La historia de";
}

export default async function PrivateMemorialPreview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: memorial, error } = await supabase.from("memorials")
    .select("id,order_id,slug,category,life_status,full_name,birth_date,death_date,epitaph,biography_raw,biography_ai_enhanced,cemetery_name,grave_lat,grave_lng,grave_sector_notes,is_public,is_preview_draft,created_at")
    .eq("id", id).eq("user_id", user.id)
    .eq("is_preview_draft", true).eq("is_public", false).is("archived_at", null)
    .maybeSingle();

  if (error || !memorial) notFound();

  const { data: media, error: mediaError } = await supabase.from("media_items")
    .select("id,storage_path,caption,sort_order,upload_status")
    .eq("memorial_id", memorial.id).eq("owner_id", user.id)
    .eq("media_type", "photo").order("sort_order", { ascending: true });

  if (mediaError || !media) throw new Error("No se pudo recuperar la galería privada del homenaje.");

  const readyMedia = media.filter(item => item.upload_status === "ready");
  const pendingPhotoCount = media.filter(item => item.upload_status === "pending").length;
  const photoResults = await Promise.all(readyMedia.map(async item => {
    const { data, error: signedError } = await supabase.storage.from("memorial-uploads").createSignedUrl(item.storage_path, 900);
    if (signedError || !data?.signedUrl) return null;
    return { id: item.id, url: data.signedUrl, caption: item.caption };
  }));
  const photos = photoResults.filter((photo): photo is NonNullable<typeof photo> => photo !== null);
  const failedPhotoCount = readyMedia.length - photos.length;

  const biography = memorial.biography_ai_enhanced || memorial.biography_raw;
  const dateFormat = (value: string | null) => value
    ? new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(value + "T00:00:00Z"))
    : null;
  const birth = dateFormat(memorial.birth_date);
  const death = dateFormat(memorial.death_date);
  const hasCoordinates = memorial.grave_lat !== null && memorial.grave_lng !== null;
  const mapsUrl = hasCoordinates
    ? "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(String(memorial.grave_lat) + "," + String(memorial.grave_lng)) + "&travelmode=walking"
    : null;
  const hasLocationDetails = Boolean(memorial.cemetery_name || memorial.grave_sector_notes || hasCoordinates);

  const reviewItems = [
    { label: "Identidad y fechas", detail: memorial.full_name ? (memorial.birth_date || memorial.death_date ? "Nombre y al menos una fecha cargados" : "Nombre cargado; fechas opcionales para revisar") : "Falta el nombre", complete: Boolean(memorial.full_name) },
    { label: "Historia y dedicatoria", detail: biography ? `${biography.trim().length.toLocaleString("es-AR")} caracteres de historia` : "Todavía sin historia", complete: Boolean(biography?.trim()) },
    { label: "Galería de recuerdos", detail: [photos.length ? `${photos.length} fotografía(s) listas` : null, pendingPhotoCount ? `${pendingPhotoCount} pendiente(s)` : null, failedPhotoCount ? `${failedPhotoCount} sin acceso temporal` : null].filter(Boolean).join(" · ") || "Sin fotografías listas", complete: photos.length > 0 && pendingPhotoCount === 0 && failedPhotoCount === 0 },
    { label: "Privacidad y datos sensibles", detail: hasLocationDetails ? "Hay datos de ubicación pendientes de tu decisión antes de compartir" : "No hay ubicación sensible cargada", complete: !hasLocationDetails },
  ];
  const completedItems = reviewItems.filter(item => item.complete).length;

  return (
    <main className="inmemori-story-preview min-h-screen bg-[#F2EEE6] pb-24 text-[#17232B] sm:pb-10">
      <div className="sticky top-0 z-20 border-b border-[#17232B]/10 bg-[#FAF9F6]/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-8">
          <Link href="/dashboard" className="shrink-0 font-display text-lg font-semibold tracking-tight">InMemori<span className="text-[#D97706]">.</span></Link>
          <div className="hidden min-w-0 text-center sm:block">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">Revisión del homenaje</p>
            <p className="truncate text-sm font-medium">{memorial.full_name}</p>
          </div>
          <Link href={`/dashboard/memorials/${memorial.id}`} className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-full bg-[#0F172A] px-4 text-xs font-semibold text-white transition hover:bg-slate-700 sm:px-5 sm:text-sm">Volver a editar</Link>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-9">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#D97706]">Antes de compartir</p>
            <h1 className="mt-1 font-display text-2xl font-semibold sm:text-3xl">Revisá cada recuerdo</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Así se ve hoy tu homenaje. Podés volver al editor para corregir los datos o completar lo que falta.</p>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950">
            <span className="h-2 w-2 rounded-full bg-[#D97706]" /> BORRADOR PRIVADO · NO PUBLICADO
          </span>
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_290px] lg:items-start">
          <article className="min-w-0 overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-sm">
            <header className="relative px-5 py-12 text-center sm:px-14 sm:py-16">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#D97706]">{storyIntroduction(memorial.category, memorial.life_status)}</p>
              <h2 className="mx-auto mt-5 max-w-3xl break-words font-display text-3xl font-semibold leading-tight sm:text-5xl">{memorial.full_name}</h2>
              {(birth || death) && <p className="mt-5 text-sm tracking-wide text-slate-500 sm:text-base">{birth ?? " "} {birth && death ? "—" : ""} {death ?? " "}</p>}
              {memorial.epitaph && <p className="mx-auto mt-8 max-w-2xl font-display text-xl italic leading-relaxed text-slate-600 sm:text-2xl">“{memorial.epitaph}”</p>}
              <div className="mx-auto mt-9 h-px w-20 bg-[#D97706]/50" />
            </header>

            {photos.length > 0 && <section aria-label="Galería de fotografías" className="border-t border-slate-100 px-4 py-7 sm:px-9">
              <h3 className="mb-5 text-center font-display text-2xl font-semibold">Recuerdos</h3>
              <div className={photos.length === 1 ? "mx-auto max-w-xl" : "grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5"}>
                {photos.map((photo, index) => <figure key={photo.id} className="overflow-hidden rounded-2xl bg-slate-100">
                  <img src={photo.url} alt={photo.caption || `Fotografía ${index + 1} de ${memorial.full_name}`} className="aspect-[4/3] w-full object-cover" />
                  {photo.caption && <figcaption className="px-3 py-2 text-sm text-slate-600">{photo.caption}</figcaption>}
                </figure>)}
              </div>
            </section>}

            {biography && <section className="border-t border-slate-100 px-5 py-9 sm:px-14 sm:py-12">
              <h3 className="text-center font-display text-3xl font-semibold">Su historia</h3>
              <div className="mx-auto mt-6 max-w-2xl whitespace-pre-wrap break-words text-base leading-8 text-slate-700">{biography}</div>
            </section>}

            <section className="border-t border-slate-100 px-5 py-7 sm:px-9" aria-labelledby="private-location-title">
              <h3 id="private-location-title" className="font-display text-2xl font-semibold">Ubicación y referencias</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">Revisá estos datos antes de compartir la historia. Esta vista es privada y solo está disponible para el titular.</p>
              {hasLocationDetails ? <div className="mt-4 space-y-3 rounded-xl bg-[#FAF9F6] p-4">
                {memorial.cemetery_name && <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Cementerio</p><p className="mt-1 text-sm font-medium text-slate-800">{memorial.cemetery_name}</p></div>}
                {hasCoordinates && <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Coordenadas GPS</p><p className="mt-1 break-all font-mono text-sm text-slate-800">{memorial.grave_lat!.toFixed(6)}, {memorial.grave_lng!.toFixed(6)}</p></div>}
                {memorial.grave_sector_notes && <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Indicaciones</p><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">{memorial.grave_sector_notes}</p></div>}
                {mapsUrl && <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#0F172A] px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-700">Abrir indicaciones</a>}
              </div> : <p className="mt-3 rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-600">Todavía no agregaste datos de ubicación. Este apartado es opcional y podés completarlo desde el editor.</p>}
            </section>

            {!biography && photos.length === 0 && pendingPhotoCount === 0 && failedPhotoCount === 0 && <section className="px-6 py-12 text-center text-sm leading-6 text-slate-500">Este homenaje todavía no tiene fotografías ni historia. Podés agregarlas desde el editor.</section>}
            {pendingPhotoCount > 0 && <section role="status" className="border-t border-amber-100 bg-amber-50 px-5 py-4 text-center text-sm leading-6 text-amber-900">{pendingPhotoCount} fotografía(s) todavía están en proceso de almacenamiento. Se mostrarán cuando su carga quede confirmada.</section>}
            {failedPhotoCount > 0 && <section role="status" className="border-t border-amber-100 bg-amber-50 px-5 py-4 text-center text-sm leading-6 text-amber-900">{failedPhotoCount} fotografía(s) no pudieron prepararse para esta vista. El resto de tu historia sigue disponible; volvé al editor para revisar la galería e intentá actualizar la vista previa.</section>}

            <footer className="border-t border-slate-100 px-6 py-7 text-center">
              <p className="font-display text-lg italic text-slate-500">Sus historias viven para siempre.</p>
              <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">INMEMORI · HOMENAJES DIGITALES</p>
            </footer>
          </article>

          <aside aria-label="Lista de revisión del homenaje" className="space-y-4 lg:sticky lg:top-24">
            <section className="rounded-[1.75rem] border border-[#17232B]/10 bg-[#FAF9F6] p-6 shadow-[0_20px_60px_-44px_rgba(23,35,43,.5)]">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#D97706]">Tu revisión</p>
              <div className="mt-3 flex items-end justify-between gap-3">
                <p className="font-display text-3xl font-semibold tabular-nums">{completedItems}<span className="text-lg text-slate-400">/4</span></p>
                <p className="pb-1 text-xs text-slate-500">puntos de revisión</p>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label="Apartados con contenido" aria-valuemin={0} aria-valuemax={4} aria-valuenow={completedItems}>
                <div className="h-full rounded-full bg-[#D97706] transition-all" style={{ width: `${completedItems / 4 * 100}%` }} />
              </div>
              <ul className="mt-5 space-y-4">
                {reviewItems.map(item => <li key={item.label} className="flex items-start gap-3">
                  <span aria-hidden="true" className={item.complete ? "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-sm font-bold text-emerald-700" : "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm text-slate-500"}>{item.complete ? "✓" : "—"}</span>
                  <span className="min-w-0"><span className="block text-sm font-semibold">{item.label}</span><span className="mt-0.5 block text-xs leading-5 text-slate-500">{item.detail}</span></span>
                </li>)}
              </ul>
              {hasLocationDetails && <Link href={`/dashboard/memorials/${memorial.id}`} className="mt-5 inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[#B99A75] bg-white px-4 text-center text-sm font-semibold text-[#263A34] transition hover:bg-[#F0E6D7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700">
                Revisar o quitar datos de ubicación
              </Link>}
            </section>

            <section className="inmemori-share-readiness rounded-2xl border border-[#D7C5A8] bg-[#F7F1E7] p-5" aria-labelledby="share-readiness-title">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#8A6038]">Preparación para compartir</p>
              <h3 id="share-readiness-title" className="mt-2 font-display text-xl font-semibold text-[#263A34]">Primero revisá, después decidís</h3>
              <p className="mt-2 text-sm leading-6 text-[#4D5B52]">Tu historia todavía no tiene un enlace público. Esta pantalla no publica ni comparte nada.</p>
              <ul className="mt-3 space-y-2 text-xs leading-5 text-[#4D5B52]">
                <li>• Revisá nombres, fechas, textos y fotografías.</li>
                <li>• Comprobá que tenés permiso para usar las imágenes.</li>
                <li>• Evaluá si los datos de ubicación deben permanecer privados.</li>
                <li>• La publicación, si está habilitada para tu orden, requiere una acción separada y confirmación explícita.</li>
              </ul>
              <div className="mt-4 grid gap-2">
                {memorial.order_id ? <Link href={`/dashboard/create/${memorial.order_id}`} className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[#0F172A] px-4 text-center text-sm font-semibold text-white">Continuar con mi plan contratado</Link> : <>
                  <p className="text-xs font-semibold text-[#263A34]">Elegí un plan para continuar con esta misma historia</p>
                  <Link href={`/checkout/esencial?memorial=${memorial.id}`} className="inline-flex min-h-11 w-full items-center justify-center rounded-full bg-[#0F172A] px-4 text-sm font-semibold text-white">Contratar Esencial · $35.000</Link>
                  <Link href={`/checkout/homenaje?memorial=${memorial.id}`} className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[#B99A75] bg-white px-4 text-sm font-semibold text-[#263A34]">Contratar Homenaje · $50.000</Link>
                  <Link href={`/checkout/legado?memorial=${memorial.id}`} className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[#B99A75] bg-white px-4 text-sm font-semibold text-[#263A34]">Contratar Legado · $70.000</Link>
                </>}
                <Link href={`/dashboard/memorials/${memorial.id}`} className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[#B99A75] bg-white px-4 text-sm font-semibold text-[#263A34] transition hover:bg-[#F0E6D7]">Volver a revisar y editar</Link>
                <Link href="/dashboard#historias" className="inline-flex min-h-11 w-full items-center justify-center rounded-full px-4 text-sm font-semibold text-[#52615B] transition hover:bg-white">Volver a mi biblioteca</Link>
              </div>
            </section>
          </aside>
        </div>

        <div className="inmemori-preview-privacy-note mt-6 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950" role="note">
          Esta vista solo está disponible desde tu cuenta. El homenaje continúa siendo un borrador privado: no tiene una página pública y no se compartió ningún enlace. Los datos de ubicación mostrados arriba pertenecen a esta revisión privada.
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 p-3 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] backdrop-blur sm:hidden">
        <Link href={`/dashboard/memorials/${memorial.id}`} className="flex min-h-12 w-full items-center justify-center rounded-full bg-[#0F172A] px-5 text-sm font-semibold text-white">Volver al editor</Link>
      </div>
    </main>
  );
}
