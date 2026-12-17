import Link from "next/link";
import { redirect } from "next/navigation";
import { InMemoriLogo } from "@/components/brand/InMemoriLogo";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { CreateMemorialForm } from "@/components/memorials/CreateMemorialForm";
import { createClient } from "@/lib/supabase/server";

const categoryLabels: Record<string, string> = {
  person: "Persona",
  pet: "Mascota",
  historical: "Figura histórica"
};

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const [{ data: profile }, { data: memorials, error: memorialsError }] = await Promise.all([
    supabase.from("profiles").select("full_name,email,role,created_at").eq("id", user.id).maybeSingle(),
    supabase.from("memorials")
      .select("id,slug,category,full_name,birth_date,death_date,epitaph,created_at,is_preview_draft,is_public")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
  ]);

  const displayName = profile?.full_name || user.user_metadata?.full_name || user.email || "Usuario";

  return (
    <main className="min-h-screen">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
        <InMemoriLogo />
        <LogoutButton />
      </header>
      <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold">Mi espacio</p>
        <h1 className="mt-3 font-display text-4xl font-semibold">Hola, {displayName}</h1>
        <p className="mt-3 max-w-2xl text-slate/65">Creá y conservá homenajes digitales para mantener vivas las historias de quienes amás.</p>

        <div className="mt-10 grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
          <article className="rounded-2xl border border-slate/10 bg-white p-6">
            <h2 className="font-display text-2xl font-semibold">Crear un homenaje</h2>
            <p className="mb-6 mt-2 text-sm leading-6 text-slate/60">Completá los datos iniciales. Tu homenaje se guardará como borrador privado y podrás continuar editándolo más adelante.</p>
            <CreateMemorialForm />
          </article>

          <div className="space-y-5">
            <article className="rounded-2xl border border-slate/10 bg-white p-6">
              <h2 className="font-display text-2xl font-semibold">Tu cuenta</h2>
              <dl className="mt-4 space-y-3 text-sm">
                <div><dt className="text-slate/50">Correo</dt><dd className="font-medium">{user.email}</dd></div>
                <div><dt className="text-slate/50">Perfil</dt><dd className="font-medium">{profile?.role ?? "user"}</dd></div>
              </dl>
            </article>
            <article className="rounded-2xl border border-slate/10 bg-white p-6">
              <h2 className="font-display text-2xl font-semibold">Mis homenajes</h2>
              {memorialsError ? (
                <p className="mt-3 text-sm text-red-700">No se pudieron cargar tus homenajes. Volvé a intentar más tarde.</p>
              ) : memorials?.length ? (
                <ul className="mt-4 space-y-3">
                  {memorials.map((memorial) => (
                    <li key={memorial.id} className="rounded-xl border border-slate/10 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-semibold">{memorial.full_name}</h3>
                        <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
                          {memorial.is_preview_draft ? "Borrador privado" : memorial.is_public ? "Publicado" : "Privado"}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate/55">{categoryLabels[memorial.category] ?? memorial.category} · /m/{memorial.slug}</p>
                      {memorial.is_preview_draft && <div className="mt-3 flex flex-wrap gap-4"><Link href={`/dashboard/memorials/${memorial.id}`} className="inline-flex text-sm font-semibold text-amber-800 hover:underline">Editar borrador</Link><Link href={`/dashboard/memorials/${memorial.id}/preview`} className="inline-flex text-sm font-semibold text-slate-700 hover:underline">Ver vista previa</Link></div>}
                      {memorial.epitaph && <p className="mt-2 text-sm italic text-slate/65">{memorial.epitaph}</p>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-sm leading-6 text-slate/60">Todavía no creaste homenajes. El primero que guardes aparecerá acá.</p>
              )}
            </article>
          </div>
        </div>
        <Link href="/" className="mt-8 inline-flex text-sm font-semibold text-amber-800 hover:underline">Volver al sitio público</Link>
      </section>
    </main>
  );
}
