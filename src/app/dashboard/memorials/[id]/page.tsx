import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { EditMemorialForm } from "@/components/memorials/EditMemorialForm";

export default async function EditMemorialPage({ params }: { params: { id: string } }) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: memorial, error } = await supabase.from("memorials")
    .select("id,order_id,slug,category,full_name,birth_date,death_date,epitaph,biography_raw,is_preview_draft,is_public")
    .eq("id", params.id).eq("user_id", user.id)
    .eq("is_preview_draft", true).eq("is_public", false).maybeSingle();

  if (error || !memorial) notFound();
  if (memorial.order_id) redirect(`/dashboard/create/${memorial.order_id}`);

  const { data: media } = await supabase.from("media_items")
    .select("id,storage_path").eq("memorial_id", memorial.id)
    .eq("owner_id", user.id).eq("media_type", "photo").order("sort_order");

  const initialPhotos = await Promise.all((media ?? []).map(async item => {
    const { data } = await supabase.storage.from("memorial-uploads").createSignedUrl(item.storage_path, 3600);
    return { id: item.id, storage_path: item.storage_path, signedUrl: data?.signedUrl ?? null };
  }));

  return (
    <main className="min-h-screen bg-[#FAF9F6]">
      <section className="mx-auto max-w-3xl px-5 py-10 sm:px-8">
        <Link href="/dashboard" className="text-sm font-semibold text-amber-800 hover:underline">← Volver a mis homenajes</Link>
        <p className="mt-8 text-xs font-bold uppercase tracking-[0.18em] text-gold">Borrador privado</p>
        <h1 className="mt-2 font-display text-4xl font-semibold">Editar homenaje</h1>
        <p className="mb-8 mt-3 text-sm text-slate/60">Los cambios y fotografías se guardan de forma privada en tu cuenta.</p>
        <div className="rounded-2xl border border-slate/10 bg-white p-6">
          <EditMemorialForm memorial={memorial} initialPhotos={initialPhotos} />
        </div>
      </section>
    </main>
  );
}
