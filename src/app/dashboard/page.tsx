import Link from "next/link";
import { redirect } from "next/navigation";
import { InMemoriLogo } from "@/components/brand/InMemoriLogo";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { createClient } from "@/lib/supabase/server";

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name,email,role,created_at")
    .eq("id", user.id)
    .maybeSingle();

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
        <p className="mt-3 max-w-2xl text-slate/65">Desde acá vas a poder crear y administrar homenajes digitales para conservar las historias de quienes amás.</p>
        <div className="mt-10 grid gap-5 md:grid-cols-2">
          <article className="rounded-2xl border border-slate/10 bg-white p-6">
            <h2 className="font-display text-2xl font-semibold">Mis homenajes</h2>
            <p className="mt-2 text-sm leading-6 text-slate/60">Todavía estamos habilitando la creación de homenajes. Este espacio mostrará tus memoriales y su estado.</p>
            <span className="mt-5 inline-flex rounded-full bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800">Próxima funcionalidad</span>
          </article>
          <article className="rounded-2xl border border-slate/10 bg-white p-6">
            <h2 className="font-display text-2xl font-semibold">Tu cuenta</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div><dt className="text-slate/50">Correo</dt><dd className="font-medium">{user.email}</dd></div>
              <div><dt className="text-slate/50">Perfil</dt><dd className="font-medium">{profile?.role ?? "user"}</dd></div>
            </dl>
          </article>
        </div>
        <Link href="/" className="mt-8 inline-flex text-sm font-semibold text-amber-800 hover:underline">Volver al sitio público</Link>
      </section>
    </main>
  );
}
