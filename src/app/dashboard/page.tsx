import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, FileText, Heart, LayoutDashboard, ShoppingBag, UserRound } from "lucide-react";
import { InMemoriLogo } from "@/components/brand/InMemoriLogo";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { AccountProfileForm } from "@/components/auth/AccountProfileForm";
import { CreateMemorialForm } from "@/components/memorials/CreateMemorialForm";
import MemorialFamilyManager from "@/components/memorials/MemorialFamilyManager";
import MemorialTimeCapsulesManager from "@/components/memorials/MemorialTimeCapsulesManager";
import MemorialCondolencesManager from "@/components/memorials/MemorialCondolencesManager";
import { OwnerQrPlatePanel } from "@/components/memorials/OwnerQrPlatePanel";
import { createClient } from "@/lib/supabase/server";

const categoryLabels: Record<string, string> = {
  person: "Persona",
  pet: "Mascota",
  historical: "Figura histórica"
};

const navigation = [
  { href: "#resumen", label: "Resumen", icon: LayoutDashboard },
  { href: "#ordenes", label: "Mis órdenes", icon: ShoppingBag },
  { href: "#crear", label: "Crear homenaje", icon: Heart },
  { href: "#homenajes", label: "Mis homenajes", icon: FileText },
  { href: "#cuenta", label: "Mi cuenta", icon: UserRound }
];

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const [{ data: profile }, { data: memorials, error: memorialsError }, { data: orders, error: ordersError }] = await Promise.all([
    supabase.from("profiles").select("full_name,email,phone,role,created_at").eq("id", user.id).maybeSingle(),
    supabase.from("memorials")
      .select("id,order_id,slug,category,story_purpose,life_status,full_name,birth_date,death_date,epitaph,created_at,is_preview_draft,is_public,published_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    supabase.from("orders")
      .select("id,status,amount_ars,paid_at,mp_payment_id,mp_provider_status,created_at,plans(name,slug)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
  ]);

  const { data: adminAccess } = await supabase.rpc("get_current_admin_access");
  const isVerifiedPaid = (order: NonNullable<typeof orders>[number]) =>
    ["paid", "queued_render", "ready_to_print", "printed", "shipped"].includes(order.status) &&
    Boolean(order.paid_at && order.mp_payment_id && order.mp_provider_status === "approved");
  const capsuleEligibleOrderIds = new Set((orders ?? []).filter(order => {
    const plan = Array.isArray(order.plans) ? order.plans[0] : order.plans;
    return isVerifiedPaid(order) && plan?.slug === "legado";
  }).map(order => order.id));
  const displayName = profile?.full_name || user.user_metadata?.full_name || user.email || "Usuario";
  const firstName = displayName.trim().split(/\s+/)[0] || "bienvenido";
  const draftCount = (memorials ?? []).filter(memorial => memorial.is_preview_draft).length;
  const paidOrderCount = (orders ?? []).filter(isVerifiedPaid).length;
  const verifiedPaidOrderIds = new Set((orders ?? []).filter(isVerifiedPaid).map(order => order.id));

  return (
    <main className="min-h-screen bg-[#FAF9F6] text-[#0F172A]">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-3 sm:px-7 lg:px-10">
          <InMemoriLogo />
          <div className="flex items-center gap-2 sm:gap-3">
            {adminAccess && <Link href="/admin" className="hidden rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 sm:inline-flex">Administración</Link>}
            <LogoutButton />
          </div>
        </div>
        <nav aria-label="Navegación de Mi espacio" className="mx-auto flex max-w-[1440px] gap-1 overflow-x-auto px-4 pb-3 sm:px-7 lg:px-10">
          {navigation.map(({ href, label, icon: Icon }) => (
            <a key={href} href={href} className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl px-3 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600">
              <Icon size={15} aria-hidden="true" />{label}
            </a>
          ))}
        </nav>
      </header>

      <div className="mx-auto grid max-w-[1440px] gap-7 px-4 py-7 sm:px-7 sm:py-9 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-10 lg:px-10">
        <aside className="hidden lg:block">
          <div className="sticky top-36 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="px-3 text-[10px] font-bold uppercase tracking-[.18em] text-slate-400">Tu espacio</p>
            <nav aria-label="Secciones de tu espacio" className="mt-3 space-y-1">
              {navigation.map(({ href, label, icon: Icon }) => (
                <a key={href} href={href} className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-slate-600 transition hover:bg-amber-50 hover:text-amber-800">
                  <Icon size={17} aria-hidden="true" />{label}
                </a>
              ))}
            </nav>
            <div className="mt-5 rounded-xl bg-[#F7F3EB] p-4">
              <p className="text-xs font-semibold text-slate-800">Tus recuerdos, a tu ritmo.</p>
              <p className="mt-1 text-xs leading-5 text-slate-500">Podés guardar un borrador y continuar cuando quieras.</p>
            </div>
          </div>
        </aside>

        <div className="min-w-0">
          <section id="resumen" className="scroll-mt-36">
            <div className="relative overflow-hidden rounded-[28px] bg-[#0F172A] p-6 text-white sm:p-9">
              <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-amber-500/20 blur-3xl" />
              <div className="relative flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
                <div className="max-w-2xl">
                  <p className="text-xs font-bold uppercase tracking-[.18em] text-amber-300">Mi espacio · InMemori</p>
                  <h1 className="mt-3 font-display text-3xl font-semibold leading-tight sm:text-4xl">Hola, {firstName}.</h1>
                  <p className="mt-3 max-w-xl text-sm leading-6 text-white/65">Este es tu lugar para crear, cuidar y compartir las historias que merecen permanecer.</p>
                </div>
                <a href="#crear" className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#D97706] px-5 py-3 text-sm font-bold text-white transition hover:bg-amber-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                  Crear un homenaje <ArrowUpRight size={17} aria-hidden="true" />
                </a>
              </div>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between"><span className="text-xs font-semibold text-slate-500">Mis homenajes</span><Heart size={18} className="text-amber-700" /></div>
                <p className="mt-3 text-3xl font-semibold tabular-nums">{memorials?.length ?? 0}</p>
                <p className="mt-1 text-xs text-slate-500">{draftCount} {draftCount === 1 ? "borrador privado" : "borradores privados"}</p>
              </article>
              <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between"><span className="text-xs font-semibold text-slate-500">Mis órdenes</span><ShoppingBag size={18} className="text-amber-700" /></div>
                <p className="mt-3 text-3xl font-semibold tabular-nums">{orders?.length ?? 0}</p>
                <p className="mt-1 text-xs text-slate-500">{paidOrderCount} con pago verificado</p>
              </article>
              <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between"><span className="text-xs font-semibold text-slate-500">Tu cuenta</span><UserRound size={18} className="text-amber-700" /></div>
                <p className="mt-3 truncate text-lg font-semibold">{profile?.full_name || "Completá tu perfil"}</p>
                <p className="mt-1 text-xs text-slate-500">Datos personales y contacto</p>
              </article>
            </div>
          </section>

          <section id="ordenes" className="mt-8 scroll-mt-36 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><p className="text-xs font-bold uppercase tracking-[.16em] text-amber-700">Compras y seguimiento</p><h2 className="mt-1 font-display text-2xl font-semibold">Mis órdenes</h2><p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">El asistente de creación se habilita únicamente después de confirmar el pago.</p></div>
              <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600">{ordersError ? "Órdenes no disponibles" : `${orders?.length ?? 0} órdenes`}</span>
            </div>
            {ordersError ? <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">No se pudieron cargar tus órdenes. Volvé a intentar más tarde.</p> : orders?.length ? (
              <ul className="mt-5 divide-y divide-slate-100">
                {orders.map(order => {
                  const paid = isVerifiedPaid(order);
                  const plan = Array.isArray(order.plans) ? order.plans[0] : order.plans;
                  return <li key={order.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="font-semibold">{plan?.name ?? "Orden InMemori"}</p>
                      <p className="mt-1 text-xs text-slate-500">Orden {order.id.slice(0, 8)} · {new Intl.DateTimeFormat("es-AR", { dateStyle: "medium" }).format(new Date(order.created_at))} · {new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(Number(order.amount_ars))}</p>
                      <p className={`mt-1 text-xs font-semibold ${paid ? "text-emerald-700" : "text-amber-700"}`}>{paid ? "Pago verificado" : "Pago pendiente de verificación"}</p>
                    </div>
                    {paid ? <Link href={`/dashboard/create/${order.id}`} className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#0F172A] px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700">Crear / continuar homenaje</Link> : <span className="text-xs text-slate-500">El asistente se habilitará al verificar el pago.</span>}
                  </li>;
                })}
              </ul>
            ) : <p className="mt-4 rounded-xl bg-[#F7F3EB] p-4 text-sm text-slate-600">Todavía no tenés órdenes. Podés explorar los planes desde el sitio público cuando quieras.</p>}
          </section>

          <section id="crear" className="mt-8 scroll-mt-36 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <div className="mb-6"><p className="text-xs font-bold uppercase tracking-[.16em] text-amber-700">Empezá por una historia</p><h2 className="mt-1 font-display text-2xl font-semibold">Vista previa gratuita</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Podés probar el editor gratuito sin vincular una orden. Guardá un borrador privado y revisalo antes de decidir cómo continuar.</p></div>
            <CreateMemorialForm />
          </section>

          <section id="homenajes" className="mt-8 scroll-mt-36 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-amber-700">Tus historias</p><h2 className="mt-1 font-display text-2xl font-semibold">Mis homenajes</h2><p className="mt-1 text-sm text-slate-500">Administrá tus borradores y homenajes desde un mismo lugar.</p></div><span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600">{memorialsError ? "No disponible" : `${memorials?.length ?? 0} en total`}</span></div>
            {memorialsError ? <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">No se pudieron cargar tus homenajes. Volvé a intentar más tarde.</p> : memorials?.length ? (
              <ul className="mt-5 grid gap-3 xl:grid-cols-2">
                {memorials.map(memorial => (
                  <li key={memorial.id} className="min-w-0 rounded-xl border border-slate-200 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><h3 className="truncate font-semibold">{memorial.full_name}</h3><p className="mt-1 text-xs text-slate-500">{categoryLabels[memorial.category] ?? memorial.category} · /m/{memorial.slug}</p></div><span className="shrink-0 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">{memorial.is_preview_draft ? "Borrador privado" : memorial.is_public ? "Publicado" : "Privado"}</span></div>
                    {memorial.is_preview_draft && <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">{memorial.order_id ? <Link href={`/dashboard/create/${memorial.order_id}`} className="text-sm font-semibold text-amber-800 hover:underline">Continuar asistente</Link> : <Link href={`/dashboard/memorials/${memorial.id}`} className="text-sm font-semibold text-amber-800 hover:underline">Editar vista previa</Link>}<Link href={`/dashboard/memorials/${memorial.id}/preview`} className="text-sm font-semibold text-slate-700 hover:underline">Ver vista previa</Link></div>}
                    {memorial.is_public && !memorial.is_preview_draft && <div className="mt-3"><Link href={`/m/${memorial.slug}`} className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#0F172A] px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600">Abrir homenaje público <ArrowUpRight size={15} aria-hidden="true" className="ml-2" /></Link></div>}
                    {memorial.order_id && verifiedPaidOrderIds.has(memorial.order_id) && !memorial.is_preview_draft && <div className="mt-2"><Link href={`/dashboard/create/${memorial.order_id}`} className="inline-flex min-h-10 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600">Administrar homenaje</Link></div>}
                    {memorial.order_id && verifiedPaidOrderIds.has(memorial.order_id) && !memorial.is_preview_draft && <OwnerQrPlatePanel memorialId={memorial.id} />}
                    {memorial.epitaph && <p className="mt-3 border-l-2 border-amber-400 pl-3 text-sm italic text-slate-600">{memorial.epitaph}</p>}
                    {memorial.is_public && !memorial.is_preview_draft && <MemorialFamilyManager memorialId={memorial.id} />}
                    {memorial.order_id && capsuleEligibleOrderIds.has(memorial.order_id) && <MemorialTimeCapsulesManager memorialId={memorial.id} published={Boolean(memorial.is_public && !memorial.is_preview_draft && memorial.published_at)} />}
                    <MemorialCondolencesManager memorialId={memorial.id} published={Boolean(memorial.is_public && !memorial.is_preview_draft && memorial.published_at)} />
                  </li>
                ))}
              </ul>
            ) : <p className="mt-4 rounded-xl bg-[#F7F3EB] p-4 text-sm text-slate-600">Todavía no creaste vistas previas. Los homenajes vinculados a órdenes pagadas también aparecerán acá.</p>}
          </section>

          <section id="cuenta" className="mt-8 scroll-mt-36 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <div className="mb-5"><p className="text-xs font-bold uppercase tracking-[.16em] text-amber-700">Preferencias personales</p><h2 className="mt-1 font-display text-2xl font-semibold">Tu cuenta</h2><p className="mt-1 text-sm text-slate-500">Mantené actualizados tus datos de contacto.</p></div>
            <div className="max-w-xl"><AccountProfileForm userId={user.id} initialFullName={profile?.full_name ?? ""} initialPhone={profile?.phone ?? ""} email={user.email ?? ""} role={profile?.role ?? "user"} /></div>
          </section>

          <footer className="mt-8 flex flex-col gap-2 border-t border-slate-200 py-5 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between"><span>© InMemori · Sus historias viven para siempre.</span><Link href="/" className="font-semibold text-amber-800 hover:underline">Volver al sitio público</Link></footer>
        </div>
      </div>
    </main>
  );
}
