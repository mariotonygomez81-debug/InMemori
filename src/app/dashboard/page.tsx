import Link from "next/link";
import { redirect } from "next/navigation";
import { InMemoriLogo } from "@/components/brand/InMemoriLogo";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { AccountProfileForm } from "@/components/auth/AccountProfileForm";
import { CreateMemorialForm } from "@/components/memorials/CreateMemorialForm";
import MemorialFamilyManager from "@/components/memorials/MemorialFamilyManager";
import MemorialTimeCapsulesManager from "@/components/memorials/MemorialTimeCapsulesManager";
import MemorialCondolencesManager from "@/components/memorials/MemorialCondolencesManager";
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

  const [{ data: profile }, { data: memorials, error: memorialsError }, { data: orders, error: ordersError }] = await Promise.all([
    supabase.from("profiles").select("full_name,email,phone,role,created_at").eq("id", user.id).maybeSingle(),
    supabase.from("memorials")
      .select("id,order_id,slug,category,full_name,birth_date,death_date,epitaph,created_at,is_preview_draft,is_public,published_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    supabase.from("orders")
      .select("id,status,amount_ars,paid_at,mp_payment_id,mp_provider_status,created_at,plans(name,slug)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
  ]);

  const { data: adminAccess } = await supabase.rpc("get_current_admin_access");

  const capsuleEligibleOrderIds = new Set((orders ?? []).filter(order => {
    const paid = ["paid","queued_render","ready_to_print","printed","shipped"].includes(order.status) && Boolean(order.paid_at && order.mp_payment_id && order.mp_provider_status === "approved");
    const plan = Array.isArray(order.plans) ? order.plans[0] : order.plans;
    return paid && plan?.slug === "legado";
  }).map(order => order.id));
  const displayName = profile?.full_name || user.user_metadata?.full_name || user.email || "Usuario";

  return (
    <main className="min-h-screen">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
        <InMemoriLogo />
        <div className="flex items-center gap-4">
          {adminAccess && <Link href="/admin" className="rounded-full border border-slate/15 px-4 py-2 text-sm font-semibold hover:bg-slate/5">Administración</Link>}
          <LogoutButton />
        </div>
      </header>
      <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold">Mi espacio</p>
        <h1 className="mt-3 font-display text-4xl font-semibold">Hola, {displayName}</h1>
        <p className="mt-3 max-w-2xl text-slate/65">Creá y conservá homenajes digitales para mantener vivas las historias de quienes amás.</p>

        <article className="mt-10 rounded-2xl border border-slate/10 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold">Mis órdenes</h2>
              <p className="mt-1 text-sm text-slate/60">El asistente de creación se habilita únicamente después de confirmar el pago.</p>
            </div>
            <span className="rounded-full bg-slate/5 px-3 py-1.5 text-xs font-semibold text-slate-600">{ordersError ? "Órdenes no disponibles" : `${orders?.length ?? 0} órdenes`}</span>
          </div>
          {ordersError ? <p className="mt-4 text-sm text-red-700">No se pudieron cargar tus órdenes.</p> : orders?.length ? (
            <ul className="mt-5 divide-y divide-slate/10">
              {orders.map((order) => {
                const paid = ["paid","queued_render","ready_to_print","printed","shipped"].includes(order.status) && Boolean(order.paid_at && order.mp_payment_id && order.mp_provider_status === "approved");
                const plan = Array.isArray(order.plans) ? order.plans[0] : order.plans;
                return <li key={order.id} className="flex flex-wrap items-center justify-between gap-4 py-4">
                  <div>
                    <p className="font-semibold">{plan?.name ?? "Orden InMemori"}</p>
                    <p className="mt-1 text-xs text-slate/55">Orden {order.id.slice(0,8)} · {new Intl.DateTimeFormat("es-AR",{dateStyle:"medium"}).format(new Date(order.created_at))} · ${Number(order.amount_ars).toLocaleString("es-AR")} ARS</p>
                    <p className={`mt-1 text-xs font-medium ${paid ? "text-emerald-700" : "text-amber-700"}`}>{paid ? "Pago verificado" : "Pago pendiente de verificación"}</p>
                  </div>
                  {paid ? <Link href={`/dashboard/create/${order.id}`} className="rounded-full bg-slate px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate/90">Crear / continuar homenaje</Link> : <span className="rounded-full bg-slate/5 px-4 py-2 text-xs text-slate-500">Asistente bloqueado</span>}
                </li>;
              })}
            </ul>
          ) : <p className="mt-4 text-sm text-slate/60">Todavía no tenés órdenes. Elegí un plan para comenzar.</p>}
        </article>

        <div className="mt-10 grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
          <article className="rounded-2xl border border-slate/10 bg-white p-6">
            <h2 className="font-display text-2xl font-semibold">Vista previa gratuita</h2>
            <p className="mb-6 mt-2 text-sm leading-6 text-slate/60">Podés probar el editor gratuito sin vincular una orden. Para iniciar la creación del homenaje contratado, usá Mis órdenes cuando el pago esté verificado.</p>
            <CreateMemorialForm />
          </article>

          <div className="space-y-5">
            <article className="rounded-2xl border border-slate/10 bg-white p-6">
              <h2 className="font-display text-2xl font-semibold">Tu cuenta</h2>
              <div className="mt-4">
                <AccountProfileForm
                  userId={user.id}
                  initialFullName={profile?.full_name ?? ""}
                  initialPhone={profile?.phone ?? ""}
                  email={user.email ?? ""}
                  role={profile?.role ?? "user"}
                />
              </div>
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
                      {memorial.is_preview_draft && <div className="mt-3 flex flex-wrap gap-4">{memorial.order_id ? <Link href={`/dashboard/create/${memorial.order_id}`} className="inline-flex text-sm font-semibold text-amber-800 hover:underline">Continuar asistente</Link> : <Link href={`/dashboard/memorials/${memorial.id}`} className="inline-flex text-sm font-semibold text-amber-800 hover:underline">Editar vista previa</Link>}<Link href={`/dashboard/memorials/${memorial.id}/preview`} className="inline-flex text-sm font-semibold text-slate-700 hover:underline">Ver vista previa</Link></div>}
                      {memorial.epitaph && <p className="mt-2 text-sm italic text-slate/65">{memorial.epitaph}</p>}
                      {memorial.is_public && !memorial.is_preview_draft && <MemorialFamilyManager memorialId={memorial.id} /> }
                      {memorial.order_id && capsuleEligibleOrderIds.has(memorial.order_id) && <MemorialTimeCapsulesManager memorialId={memorial.id} published={Boolean(memorial.is_public && !memorial.is_preview_draft && memorial.published_at)} /> }
                      <MemorialCondolencesManager memorialId={memorial.id} published={Boolean(memorial.is_public && !memorial.is_preview_draft && memorial.published_at)} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-sm leading-6 text-slate/60">Todavía no creaste vistas previas. Los homenajes vinculados a órdenes pagadas también aparecerán acá.</p>
              )}
            </article>
          </div>
        </div>
        <Link href="/" className="mt-8 inline-flex text-sm font-semibold text-amber-800 hover:underline">Volver al sitio público</Link>
      </section>
    </main>
  );
}
