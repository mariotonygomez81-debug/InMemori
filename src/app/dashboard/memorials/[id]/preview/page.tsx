import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const categoryLabels: Record<string, string> = {
  person: "En memoria de",
  pet: "En recuerdo de",
  historical: "Homenaje a"
};

export default async function PrivateMemorialPreview({ params }: { params: { id: string } }) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: memorial, error } = await supabase.from("memorials")
    .select("id,slug,category,full_name,birth_date,death_date,epitaph,biography_raw,biography_ai_enhanced,is_public,is_preview_draft,created_at")
    .eq("id", params.id).eq("user_id", user.id)
    .eq("is_preview_draft", true).eq("is_public", false)
    .maybeSingle();

  if (error || !memorial) notFound();

  const { data: media, error: mediaError } = await supabase.from("media_items")
    .select("id,storage_path,caption,sort_order,upload_status")
    .eq("memorial_id", memorial.id).eq("owner_id", user.id)
    .eq("media_type", "photo").order("sort_order", { ascending: true });

  if (mediaError || !media) throw new Error("No se pudo recuperar la galería privada del homenaje.");

  const readyMedia = media.filter(item => item.upload_status === "ready");
  const pendingPhotoCount = media.filter(item => item.upload_status === "pending").length;
  const photos = await Promise.all(readyMedia.map(async item => {
    const { data, error: signedError } = await supabase.storage.from("memorial-uploads").createSignedUrl(item.storage_path, 900);
    if (signedError || !data?.signedUrl) throw new Error("No se pudo preparar la galería privada del homenaje.");
    return { id: item.id, url: data.signedUrl, caption: item.caption };
  }));

  const biography = memorial.biography_ai_enhanced || memorial.biography_raw;
  const dateFormat = (value: string | null) => value
    ? new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(value + "T00:00:00Z"))
    : null;
  const birth = dateFormat(memorial.birth_date);
  const death = dateFormat(memorial.death_date);

  return (
    <main className="min-h-screen bg-[#FAF9F6] text-[#0F172A]">
      <div className="mx-auto max-w-5xl px-4 py-5 sm:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link href={`/dashboard/memorials/${memorial.id}`} className="text-sm font-semibold text-amber-800 hover:underline">← Volver a editar</Link>
          <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900">VISTA PREVIA PRIVADA · NO PUBLICADA</span>
        </div>

        <article className="overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-sm">
          <header className="relative px-6 py-14 text-center sm:px-16 sm:py-20">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#D97706]">{categoryLabels[memorial.category] ?? "En memoria de"}</p>
            <h1 className="mx-auto mt-5 max-w-3xl font-display text-4xl font-semibold leading-tight sm:text-6xl">{memorial.full_name}</h1>
            {(birth || death) && <p className="mt-5 text-sm tracking-wide text-slate-500 sm:text-base">{birth ?? " "} {birth && death ? "—" : ""} {death ?? " "}</p>}
            {memorial.epitaph && <p className="mx-auto mt-8 max-w-2xl font-display text-xl italic leading-relaxed text-slate-600 sm:text-2xl">“{memorial.epitaph}”</p>}
            <div className="mx-auto mt-10 h-px w-20 bg-[#D97706]/50" />
          </header>

          {photos.length > 0 && <section aria-label="Galería de fotografías" className="border-t border-slate-100 px-5 py-8 sm:px-10">
            <h2 className="mb-5 text-center font-display text-2xl font-semibold">Recuerdos</h2>
            <div className={photos.length === 1 ? "mx-auto max-w-xl" : "grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5"}>
              {photos.map((photo, index) => <figure key={photo.id} className="overflow-hidden rounded-2xl bg-slate-100">
                {photo.url ? <img src={photo.url} alt={photo.caption || `Fotografía ${index + 1} de ${memorial.full_name}`} className="aspect-[4/3] w-full object-cover" /> : <div className="flex aspect-[4/3] items-center justify-center text-sm text-slate-500">Fotografía no disponible</div>}
                {photo.caption && <figcaption className="px-3 py-2 text-sm text-slate-600">{photo.caption}</figcaption>}
              </figure>)}
            </div>
          </section>}

          {biography && <section className="border-t border-slate-100 px-6 py-10 sm:px-16 sm:py-14">
            <h2 className="text-center font-display text-3xl font-semibold">Su historia</h2>
            <div className="mx-auto mt-7 max-w-2xl whitespace-pre-wrap text-base leading-8 text-slate-700">{biography}</div>
          </section>}

          {!biography && photos.length === 0 && pendingPhotoCount === 0 && <section className="px-6 py-12 text-center text-sm text-slate-500">Este homenaje todavía no tiene fotografías ni historia. Podés agregarlas desde el editor.</section>}
          {pendingPhotoCount > 0 && <section role="status" className="border-t border-amber-100 bg-amber-50 px-6 py-4 text-center text-sm text-amber-900">{pendingPhotoCount} fotografía(s) todavía están en proceso de almacenamiento. Se mostrarán cuando su carga quede confirmada.</section>}

          <footer className="border-t border-slate-100 px-6 py-7 text-center">
            <p className="font-display text-lg italic text-slate-500">Sus historias viven para siempre.</p>
            <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">INMEMORI · HOMENAJES DIGITALES</p>
          </footer>
        </article>

        <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950">
          Esta vista solo está disponible desde tu cuenta. El homenaje continúa siendo un borrador privado: no tiene una página pública ni se ha iniciado ningún pago.
          {mediaError && <span className="block">No se pudieron recuperar todas las fotografías.</span>}
        </div>
      </div>
    </main>
  );
}
