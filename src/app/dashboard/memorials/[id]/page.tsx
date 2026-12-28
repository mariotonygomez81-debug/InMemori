export const dynamic = "force-dynamic";

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { EditMemorialForm } from "@/components/memorials/EditMemorialForm";

export default async function EditMemorialPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: memorial, error } = await supabase.from("memorials")
    .select("id,order_id,slug,category,story_purpose,life_status,full_name,birth_date,death_date,epitaph,biography_raw,biography_ai_enhanced,cemetery_name,grave_lat,grave_lng,grave_sector_notes,is_preview_draft,is_public")
    .eq("id", id).eq("user_id", user.id)
    .eq("is_preview_draft", true).eq("is_public", false).is("archived_at", null).maybeSingle();

  if (error || !memorial) notFound();
  if (memorial.order_id) redirect(`/dashboard/create/${memorial.order_id}`);

  const { data: media, error: mediaError } = await supabase.from("media_items")
    .select("id,storage_path,upload_status").eq("memorial_id", memorial.id)
    .eq("owner_id", user.id).eq("media_type", "photo").order("sort_order");
  if (mediaError || !media) throw new Error("No se pudo recuperar la galería privada del homenaje.");

  const readyPhotos = media.filter(item => item.upload_status === "ready");
  const pendingPhotoCount = media.filter(item => item.upload_status === "pending").length;
  const initialPhotos = await Promise.all(readyPhotos.map(async item => {
    const { data, error: signedError } = await supabase.storage.from("memorial-uploads").createSignedUrl(item.storage_path, 3600);
    if (signedError || !data?.signedUrl) throw new Error("No se pudo preparar la galería privada del homenaje.");
    return { id: item.id, storage_path: item.storage_path, signedUrl: data.signedUrl };
  }));

  return (
    <main className="inmemori-story-editor min-h-screen bg-[#F2EEE6] text-[#17232B]">
      <section className="mx-auto max-w-5xl px-5 py-10 sm:px-8">
        <Link href="/dashboard" className="text-sm font-semibold text-amber-800 hover:underline">← Volver a mis historias</Link>
        <p className="mt-10 text-xs font-extrabold uppercase tracking-[0.24em] text-[#A66B4B]">Borrador privado</p>
        <h1 className="mt-3 font-display text-5xl font-medium tracking-[-.04em] text-[#17232B] sm:text-6xl">Editar historia</h1>
        <p className="mb-9 mt-4 max-w-2xl text-base leading-8 text-[#687078]">Los cambios y fotografías se guardan de forma privada en tu cuenta.</p>
        <div className="rounded-[2rem] border border-[#17232B]/10 bg-[#FAF9F6] p-5 shadow-[0_24px_70px_-48px_rgba(23,35,43,.5)] sm:p-8">
          <EditMemorialForm memorial={memorial} initialPhotos={initialPhotos} initialPendingPhotoCount={pendingPhotoCount} />
        </div>
      </section>
    </main>
  );
}
