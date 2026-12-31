export const dynamic = "force-dynamic";

import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, Bell, FileText, Heart, Headset, LayoutDashboard, ShoppingBag, UserRound } from "lucide-react";
import { InMemoriLogo } from "@/components/brand/InMemoriLogo";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { AccountProfileForm } from "@/components/auth/AccountProfileForm";
import { AccountDataExport } from "@/components/auth/AccountDataExport";
import { AccountDeletionRequest } from "@/components/auth/AccountDeletionRequest";
import { CreateMemorialForm } from "@/components/memorials/CreateMemorialForm";
import { StoryCollection } from "@/components/dashboard/StoryCollection";
import { OrderCollection } from "@/components/dashboard/OrderCollection";
import { SupportCenter } from "@/components/dashboard/SupportCenter";
import { NotificationCenter } from "@/components/dashboard/NotificationCenter";
import { createClient } from "@/lib/supabase/server";

const navigationGroups = [
  { label: "Tu espacio", items: [
    { href: "/dashboard?section=resumen", label: "Resumen", icon: LayoutDashboard },
    { href: "/dashboard?section=avisos", label: "Avisos", icon: Bell },
    { href: "/dashboard?section=ordenes", label: "Mis órdenes", icon: ShoppingBag }
  ] },
  { label: "Tus historias", items: [
    { href: "/dashboard?section=crear", label: "Crear una historia", icon: Heart },
    { href: "/dashboard?section=historias", label: "Mis historias", icon: FileText }
  ] },
  { label: "Cuenta", items: [
    { href: "/dashboard?section=cuenta", label: "Mi cuenta", icon: UserRound },
    { href: "/dashboard?section=soporte", label: "Soporte", icon: Headset }
  ] }
];

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ section?: string }> }) {
  const params = await searchParams;
  const sectionIds = ["resumen", "avisos", "ordenes", "crear", "historias", "soporte", "cuenta"] as const;
  const selectedSection = sectionIds.includes(params.section as typeof sectionIds[number]) ? params.section as typeof sectionIds[number] : "resumen";
  const sectionTitles = { resumen: "Resumen", avisos: "Avisos", ordenes: "Mis órdenes", crear: "Crear una historia", historias: "Mis historias", soporte: "Soporte", cuenta: "Mi cuenta" } as const;
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const [{ data: profile }, { data: memorials, error: memorialsError, count: memorialsCount }, { count: initialReviewCount }, { count: draftStoriesCount }, { count: publishedStoriesCount }, { count: verifiedPaidOrdersCount }, { data: orders, error: ordersError, count: ordersCount }] = await Promise.all([
    supabase.from("profiles").select("full_name,email,phone,role,created_at").eq("id", user.id).maybeSingle(),
    supabase.from("memorials")
      .select("id,order_id,slug,category,story_purpose,life_status,full_name,birth_date,death_date,epitaph,created_at,archived_at,is_preview_draft,is_public,published_at", { count: "exact" })
      .eq("user_id", user.id)
      .is("archived_at", null)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(0, 50),
    supabase.from("memorials").select("id", { count: "exact", head: true })
      .eq("user_id", user.id).is("archived_at", null)
      .eq("is_preview_draft", true).eq("is_public", true),
    supabase.from("memorials").select("id", { count: "exact", head: true })
      .eq("user_id", user.id).is("archived_at", null)
      .eq("is_preview_draft", true).eq("is_public", false),
    supabase.from("memorials").select("id", { count: "exact", head: true })
      .eq("user_id", user.id).is("archived_at", null)
      .eq("is_preview_draft", false).eq("is_public", true),
    supabase.from("orders").select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .in("status", ["paid", "queued_render", "ready_to_print", "printed", "shipped"])
      .not("paid_at", "is", null)
      .not("mp_payment_id", "is", null)
      .eq("mp_provider_status", "approved"),
    supabase.from("orders")
      .select("id,status,amount_ars,paid_at,mp_payment_id,mp_provider_status,tracking_code,tracking_carrier,tracking_url,created_at,plans(name,slug)", { count: "exact" })
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(0, 50)
  ]);

  const storiesHasMore = (memorials ?? []).length > 50;
  const initialStories = (memorials ?? []).slice(0, 50);
  const initialOrders = (orders ?? []).slice(0, 50);
  const ordersHasMore = (orders ?? []).length > 50;
  const storyOrderIds = Array.from(new Set(initialStories.map(story => story.order_id).filter((id): id is string => Boolean(id))));
  const { data: storyOrders } = storyOrderIds.length
    ? await supabase.from("orders")
      .select("id,status,paid_at,mp_payment_id,mp_provider_status,plans(name,slug)")
      .eq("user_id", user.id)
      .in("id", storyOrderIds)
    : { data: [] };
  const entitlementOrders = [...initialOrders, ...(storyOrders ?? [])];
  const { data: adminAccess } = await supabase.rpc("get_current_admin_access");
  const isVerifiedPaid = (order: { status: string; paid_at: string | null; mp_payment_id: string | null; mp_provider_status: string | null }) =>
    ["paid", "queued_render", "ready_to_print", "printed", "shipped"].includes(order.status) &&
    Boolean(order.paid_at && order.mp_payment_id && order.mp_provider_status === "approved");
  const capsuleEligibleOrderIds = new Set(entitlementOrders.filter(order => {
    const plan = Array.isArray(order.plans) ? order.plans[0] : order.plans;
    return isVerifiedPaid(order) && plan?.slug === "legado";
  }).map(order => order.id));
  const displayName = profile?.full_name || user.user_metadata?.full_name || user.email || "Usuario";
  const firstName = displayName.trim().split(/\s+/)[0] || "bienvenido";
  const draftCount = initialStories.filter(memorial => memorial.is_preview_draft && !memorial.archived_at).length;
  const publishedStoryCount = initialStories.filter(memorial => memorial.is_public && !memorial.is_preview_draft).length;
  const paidOrderCount = initialOrders.filter(isVerifiedPaid).length;
  const verifiedPaidOrderIds = new Set(entitlementOrders.filter(isVerifiedPaid).map(order => order.id));

  return (
    <>
      <a href="#contenido-principal" className="inmemori-skip-link">Saltar al contenido principal</a>
    <main className="inmemori-workspace min-h-screen bg-[#F2EEE6] pb-24 text-[#17232B] lg:pb-0">
      <header className="inmemori-workspace-header sticky top-0 z-30 border-b border-[#17232B]/10 bg-[#FAF9F6]/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-3 sm:px-7 lg:px-10">
          <div className="lg:hidden"><InMemoriLogo /></div>
          <div className="hidden lg:block"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#A66B4B]">MI ESPACIO / {sectionTitles[selectedSection].toUpperCase()}</p><p className="mt-1 text-sm font-semibold text-[#172B29]">Tus historias, siempre cerca</p></div>
          <div className="flex items-center gap-2 sm:gap-3">
            {adminAccess && <Link href="/admin" className="inline-flex min-h-10 items-center rounded-xl border border-[#4A5D4E]/20 bg-[#F8F6F1] px-3 py-2 text-xs font-semibold text-[#263A34] transition hover:border-[#B88655]/50 hover:bg-[#EEEAE2] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B6845]" aria-label="Abrir Centro de Administración">Administración</Link>}
            <LogoutButton />
          </div>
        </div>
      </header>
      <div className="mx-auto flex max-w-[1480px] items-center justify-between gap-3 px-4 pb-2 pt-3 sm:px-7 lg:hidden" aria-label="Sección actual" aria-live="polite" aria-atomic="true">
        <div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#8B6845]">Mi espacio · Sección {sectionIds.indexOf(selectedSection) + 1} de {sectionIds.length}</p><h1 className="mt-0.5 truncate font-display text-xl font-semibold text-[#17232B]">{sectionTitles[selectedSection]}</h1><div className="mt-2 flex max-w-36 gap-1" aria-hidden="true">{sectionIds.map((section,index)=><span key={section} className={index <= sectionIds.indexOf(selectedSection) ? "h-1 flex-1 rounded-full bg-[#8B6845]" : "h-1 flex-1 rounded-full bg-[#D8D2C7]"}/>)}</div></div>
        <span className="shrink-0 rounded-full border border-[#4A5D4E]/15 bg-[#FAF9F6] px-3 py-1.5 text-[10px] font-semibold text-[#53615A]">Privado</span>
      </div>

      <div className="inmemori-workspace-layout mx-auto grid max-w-[1480px] gap-7 px-4 py-7 sm:px-7 sm:py-9 lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-10 lg:px-10">
        <aside className="hidden lg:block">
          <div className="inmemori-workspace-sidebar sticky top-28 rounded-[1.75rem] border border-[#17232B]/10 p-4 shadow-[0_18px_60px_-42px_rgba(23,35,43,.45)]">
            <div className="px-3 pb-6"><InMemoriLogo variant="inverted" /></div>
            <p className="px-3 text-[10px] font-bold uppercase tracking-[.18em] text-[#D9B88A]">Tu espacio</p>
            <nav aria-label="Secciones de tu espacio" className="mt-3 space-y-4">
              {navigationGroups.map(group => <div key={group.label}>
                <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-[.14em] text-slate-400">{group.label}</p>
                <div className="space-y-1">{group.items.map(({ href, label, icon: Icon }) => (
                  <Link key={href} href={href} aria-current={href.endsWith("section=" + selectedSection) ? "page" : undefined} className={href.endsWith("section=" + selectedSection) ? "flex min-h-10 items-center gap-3 rounded-xl bg-[#263A34] px-3 py-2.5 text-sm font-semibold text-[#FAF8F5] shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B6845]" : "flex min-h-10 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-amber-50 hover:text-amber-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700"}>
                    <Icon size={17} aria-hidden="true" />{label}
                  </Link>
                ))}</div>
              </div>)}
            </nav>
            <div className="mt-5 rounded-xl bg-[#F7F3EB] p-4">
              <p className="text-xs font-semibold text-slate-800">Tus recuerdos, a tu ritmo.</p>
              <p className="mt-1 text-xs leading-5 text-slate-500">Podés guardar un borrador y continuar cuando quieras.</p>
            </div>
          </div>
        </aside>

        <div id="contenido-principal" tabIndex={-1} className="min-w-0 scroll-mt-28">
          {selectedSection === "resumen" && <section id="resumen" className="scroll-mt-36">
            <div className="inmemori-workspace-hero relative isolate overflow-hidden rounded-[2.25rem] bg-[#17232B] p-7 text-[#FAF9F6] shadow-[0_28px_80px_-38px_rgba(23,35,43,.75)] sm:p-11">
              <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 h-80 w-80 rounded-full border border-[#D9B88A]/25 bg-[#D9B88A]/10 blur-3xl" />
              <div className="relative flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
                <div className="max-w-2xl">
                  <p className="text-xs font-bold uppercase tracking-[.24em] text-[#D9B88A]">Mi espacio · InMemori</p>
                  <h1 className="mt-4 font-display text-4xl font-medium leading-[1.02] tracking-[-.04em] sm:text-5xl">Tus historias, siempre cerca.</h1>
                  <p className="mt-4 max-w-xl text-base leading-8 text-[#E7E0D5] sm:text-lg">Hola, {firstName}. Este es tu lugar privado para crear, cuidar y compartir las historias que merecen permanecer.</p>
                </div>
                <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:min-w-48">
                  <a href="/dashboard?section=crear" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#D97706] px-6 py-3.5 text-sm font-extrabold text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-[#B85F05] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                    Crear una historia <ArrowUpRight size={17} aria-hidden="true" />
                  </a>
                  <a href="/dashboard?section=historias" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 py-3 text-sm font-semibold text-[#FAF9F6] transition hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                    Ver mis historias <FileText size={16} aria-hidden="true" />
                  </a>
                </div>
              </div>
            </div>

            <section aria-labelledby="workspace-actions-title" className="inmemori-workspace-actions mt-6">
              <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#8B6845]">Un espacio para cada recuerdo</p>
                  <h2 id="workspace-actions-title" className="mt-1 font-display text-xl font-semibold tracking-tight text-[#20352E] sm:text-2xl">¿Qué te gustaría hacer hoy?</h2>
                </div>
                <span className="text-xs text-[#68736B]">Tus próximos pasos, siempre a mano</span>
              </div>
              <div className="inmemori-workspace-action-grid">
                <Link href="/dashboard?section=crear" className="inmemori-workspace-action-card group">
                  <span className="inmemori-workspace-action-icon"><Heart size={19} aria-hidden="true"/></span>
                  <span className="inmemori-workspace-action-copy">
                    <span className="inmemori-workspace-action-kicker">01 · COMENZAR</span>
                    <span className="inmemori-workspace-action-title">Crear una historia</span>
                    <span className="inmemori-workspace-action-description">Personas, mascotas y familias: cada vínculo tiene su lugar.</span>
                  </span>
                  <ArrowUpRight className="inmemori-workspace-action-arrow" size={19} aria-hidden="true"/>
                </Link>
                <Link href="/dashboard?section=historias" className="inmemori-workspace-action-card group">
                  <span className="inmemori-workspace-action-icon"><FileText size={19} aria-hidden="true"/></span>
                  <span className="inmemori-workspace-action-copy">
                    <span className="inmemori-workspace-action-kicker">02 · CONSERVAR</span>
                    <span className="inmemori-workspace-action-title">Volver a tus historias</span>
                    <span className="inmemori-workspace-action-description">Revisá tus borradores y encontrá tus publicaciones.</span>
                  </span>
                  <ArrowUpRight className="inmemori-workspace-action-arrow" size={19} aria-hidden="true"/>
                </Link>
                <Link href="/dashboard?section=ordenes" className="inmemori-workspace-action-card group">
                  <span className="inmemori-workspace-action-icon"><ShoppingBag size={19} aria-hidden="true"/></span>
                  <span className="inmemori-workspace-action-copy">
                    <span className="inmemori-workspace-action-kicker">03 · ACOMPAÑAR</span>
                    <span className="inmemori-workspace-action-title">Seguir tus órdenes</span>
                    <span className="inmemori-workspace-action-description">Consultá el estado de tus compras y entregas.</span>
                  </span>
                  <ArrowUpRight className="inmemori-workspace-action-arrow" size={19} aria-hidden="true"/>
                </Link>
              </div>
            </section>

            <div className="mt-6 grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
              <article className="inmemori-workspace-stat flex min-w-0 flex-col rounded-[1.5rem] border border-[#17232B]/10 bg-[#FAF9F6] p-5 shadow-[0_16px_50px_-40px_rgba(23,35,43,.5)]">
                <div className="flex items-center justify-between"><span className="text-xs font-semibold text-slate-500">Mis historias</span><Heart size={18} className="text-amber-700" aria-hidden="true" /></div>
                <p className="mt-3 text-3xl font-semibold tabular-nums">{memorialsError ? "—" : memorialsCount ?? initialStories.length}</p>
                <p className="mt-1 text-xs leading-5 text-slate-500">{memorialsError ? "Estado no disponible; actualizá para volver a consultar" : `${draftStoriesCount ?? draftCount} borradores y ${publishedStoriesCount ?? publishedStoryCount} publicaciones`}</p>
                <Link href="/dashboard?section=historias" className="mt-4 inline-flex min-h-10 items-center gap-2 self-start text-xs font-bold text-[#76502F] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B6845]">Abrir biblioteca <ArrowUpRight size={14} aria-hidden="true" /></Link>
              </article>
              <article className="inmemori-workspace-stat flex min-w-0 flex-col rounded-[1.5rem] border border-[#17232B]/10 bg-[#FAF9F6] p-5 shadow-[0_16px_50px_-40px_rgba(23,35,43,.5)]">
                <div className="flex items-center justify-between"><span className="text-xs font-semibold text-slate-500">Mis órdenes</span><ShoppingBag size={18} className="text-amber-700" aria-hidden="true" /></div>
                <p className="mt-3 text-3xl font-semibold tabular-nums">{ordersError ? "—" : ordersCount !== null ? ordersCount : ordersHasMore ? `${initialOrders.length}+` : initialOrders.length}</p>
                <p className="mt-1 text-xs leading-5 text-slate-500">{ordersError ? "Estado no disponible; actualizá para volver a consultar" : `${verifiedPaidOrdersCount ?? paidOrderCount} pagos verificados${verifiedPaidOrdersCount === null ? " entre las primeras órdenes cargadas" : " en total"}`}</p>
                <Link href="/dashboard?section=ordenes" className="mt-4 inline-flex min-h-10 items-center gap-2 self-start text-xs font-bold text-[#76502F] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B6845]">Ver seguimiento <ArrowUpRight size={14} aria-hidden="true" /></Link>
              </article>
              <article className="inmemori-workspace-stat flex min-w-0 flex-col rounded-[1.5rem] border border-[#17232B]/10 bg-[#FAF9F6] p-5 shadow-[0_16px_50px_-40px_rgba(23,35,43,.5)] sm:col-span-2 2xl:col-span-1">
                <div className="flex items-center justify-between"><span className="text-xs font-semibold text-slate-500">Tu cuenta</span><UserRound size={18} className="text-amber-700" aria-hidden="true" /></div>
                <p className="mt-3 truncate text-lg font-semibold">{profile?.full_name || "Completá tu perfil"}</p>
                <p className="mt-1 text-xs leading-5 text-slate-500">Datos personales y contacto</p>
                <Link href="/dashboard?section=cuenta" className="mt-4 inline-flex min-h-10 items-center gap-2 self-start text-xs font-bold text-[#76502F] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B6845]">Gestionar cuenta <ArrowUpRight size={14} aria-hidden="true" /></Link>
              </article>
            </div>
          </section>}

          {selectedSection === "avisos" && <section id="avisos" aria-labelledby="avisos-heading" className="scroll-mt-36"><h1 id="avisos-heading" className="sr-only">Avisos</h1><NotificationCenter /></section>}

          {selectedSection === "ordenes" && <section id="ordenes" className="inmemori-workspace-panel mt-8 scroll-mt-36 rounded-[2rem] border border-[#17232B]/10 bg-[#FAF9F6] p-6 shadow-[0_18px_60px_-44px_rgba(23,35,43,.5)] sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><p className="text-xs font-bold uppercase tracking-[.16em] text-amber-700">Compras y seguimiento</p><h1 className="mt-1 font-display text-2xl font-semibold">Mis órdenes</h1><p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">Podés crear una vista previa privada sin pagar; las herramientas completas de tu plan se habilitan al confirmar el pago.</p></div>
              <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600">{ordersError ? "Órdenes no disponibles" : `${initialOrders.length} órdenes cargadas`}</span>
            </div>
            {ordersError ? <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">No se pudieron cargar tus órdenes. Volvé a intentar más tarde.</p> : (
              <OrderCollection orders={initialOrders} initialHasMore={ordersHasMore} />
            )}
          </section>}

          {selectedSection === "crear" && <section id="crear" className="inmemori-workspace-panel inmemori-workspace-create mt-8 scroll-mt-36 rounded-[2rem] border border-[#17232B]/10 bg-[#FAF9F6] p-6 shadow-[0_18px_60px_-44px_rgba(23,35,43,.5)] sm:p-8">
            <div className="mb-6"><p className="text-xs font-bold uppercase tracking-[.16em] text-amber-700">Empezá por una historia</p><h1 className="mt-1 font-display text-2xl font-semibold">Crear una historia</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Elegí el propósito de tu historia y guardá una vista previa privada. Podés revisar y editar antes de decidir si querés publicarla.</p></div>
            <CreateMemorialForm />
          </section>}

          {selectedSection === "historias" && <section id="historias" className="inmemori-workspace-panel mt-8 scroll-mt-36 rounded-[2rem] border border-[#17232B]/10 bg-[#FAF9F6] p-6 shadow-[0_18px_60px_-44px_rgba(23,35,43,.5)] sm:p-8">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div><p className="text-xs font-bold uppercase tracking-[.16em] text-amber-700">Tu biblioteca personal</p><h1 className="mt-1 font-display text-2xl font-semibold">Mis historias</h1><p className="mt-1 text-sm text-slate-500">Encontrá, filtrá y administrá tus borradores y publicaciones.</p></div>
              <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600">{memorialsError ? "No disponible" : `${memorials?.length ?? 0} historias`}</span>
            </div>
            {memorialsError ? <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">No se pudieron cargar tus historias. Volvé a intentar más tarde.</p> : (
              <StoryCollection stories={initialStories} initialHasMore={storiesHasMore} initialTotalCount={memorialsCount ?? null} initialReviewCount={initialReviewCount ?? null} verifiedPaidOrderIds={Array.from(verifiedPaidOrderIds)} capsuleEligibleOrderIds={Array.from(capsuleEligibleOrderIds)} />
            )}
          </section>}

          {selectedSection === "soporte" && <section id="soporte" className="inmemori-workspace-panel mt-8 scroll-mt-36 p-6 sm:p-8"><h1 className="mb-5 font-display text-3xl font-semibold">Soporte</h1><SupportCenter /></section>}

          {selectedSection === "cuenta" && <section id="cuenta" className="inmemori-workspace-panel mt-8 scroll-mt-36 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <div className="mb-5"><p className="text-xs font-bold uppercase tracking-[.16em] text-amber-700">Preferencias personales</p><h1 className="mt-1 font-display text-2xl font-semibold">Tu cuenta</h1><p className="mt-1 text-sm text-slate-500">Mantené actualizados tus datos de contacto.</p></div>
            <div className="max-w-xl"><AccountProfileForm userId={user.id} initialFullName={profile?.full_name ?? ""} initialPhone={profile?.phone ?? ""} email={user.email ?? ""} role={profile?.role ?? "user"} /></div>
            <AccountDataExport />
            <AccountDeletionRequest email={user.email ?? ""} />
          </section>}

          <footer className="mt-8 flex flex-col gap-2 border-t border-slate-200 py-5 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between"><span>© InMemori · Sus historias viven para siempre.</span><Link href="/" className="font-semibold text-amber-800 hover:underline">Volver al sitio público</Link></footer>
        </div>
      </div>
      <nav aria-label="Accesos rápidos" className="inmemori-workspace-bottom-nav fixed inset-x-2 bottom-3 z-40 flex min-w-0 gap-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden rounded-[1.4rem] border border-white/80 bg-[#FBF9F5]/95 p-2 pb-[max(.5rem,env(safe-area-inset-bottom))] shadow-[0_18px_55px_-20px_rgba(25,31,29,.45)] backdrop-blur-2xl lg:hidden">
        <Link href="/dashboard?section=resumen" aria-current={selectedSection === "resumen" ? "page" : undefined} className={selectedSection === "resumen" ? "flex flex-[1_0_3.25rem] min-h-14 flex-col items-center justify-center gap-1 rounded-xl bg-[#26352F] text-[9px] font-bold text-[#F8E9D2] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B6845]" : "flex flex-[1_0_3.25rem] min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[9px] font-bold text-[#53615A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B6845]"}><LayoutDashboard size={18} aria-hidden="true"/>Inicio</Link>
        <Link href="/dashboard?section=historias" aria-current={selectedSection === "historias" ? "page" : undefined} className={selectedSection === "historias" ? "flex flex-[1_0_3.25rem] min-h-14 flex-col items-center justify-center gap-1 rounded-xl bg-[#26352F] text-[9px] font-bold text-[#F8E9D2] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B6845]" : "flex flex-[1_0_3.25rem] min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[9px] font-bold text-[#53615A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B6845]"}><FileText size={18} aria-hidden="true"/>Historias</Link>
        <Link href="/dashboard?section=ordenes" aria-current={selectedSection === "ordenes" ? "page" : undefined} className={selectedSection === "ordenes" ? "flex flex-[1_0_3.25rem] min-h-14 flex-col items-center justify-center gap-1 rounded-xl bg-[#26352F] text-[9px] font-bold text-[#F8E9D2] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B6845]" : "flex flex-[1_0_3.25rem] min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[9px] font-bold text-[#53615A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B6845]"}><ShoppingBag size={18} aria-hidden="true"/>Órdenes</Link>
        <Link href="/dashboard?section=crear" aria-current={selectedSection === "crear" ? "page" : undefined} className={selectedSection === "crear" ? "flex flex-[1_0_3.25rem] min-h-14 flex-col items-center justify-center gap-1 rounded-xl bg-[#26352F] text-[9px] font-bold text-[#F8E9D2] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B6845]" : "flex flex-[1_0_3.25rem] min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[9px] font-bold text-[#53615A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B6845]"}><Heart size={18} aria-hidden="true"/>Crear</Link>
        <Link href="/dashboard?section=avisos" aria-current={selectedSection === "avisos" ? "page" : undefined} className={selectedSection === "avisos" ? "flex flex-[1_0_3.25rem] min-h-14 flex-col items-center justify-center gap-1 rounded-xl bg-[#26352F] text-[9px] font-bold text-[#F8E9D2] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B6845]" : "flex flex-[1_0_3.25rem] min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[9px] font-bold text-[#53615A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B6845]"}><Bell size={18} aria-hidden="true"/>Avisos</Link>
        <Link href="/dashboard?section=soporte" aria-current={selectedSection === "soporte" ? "page" : undefined} className={selectedSection === "soporte" ? "flex flex-[1_0_3.25rem] min-h-14 flex-col items-center justify-center gap-1 rounded-xl bg-[#26352F] text-[9px] font-bold text-[#F8E9D2] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B6845]" : "flex flex-[1_0_3.25rem] min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[9px] font-bold text-[#53615A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B6845]"}><Headset size={18} aria-hidden="true"/>Ayuda</Link>
        <Link href="/dashboard?section=cuenta" aria-current={selectedSection === "cuenta" ? "page" : undefined} className={selectedSection === "cuenta" ? "flex flex-[1_0_3.25rem] min-h-14 flex-col items-center justify-center gap-1 rounded-xl bg-[#26352F] text-[9px] font-bold text-[#F8E9D2] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B6845]" : "flex flex-[1_0_3.25rem] min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[9px] font-bold text-[#53615A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B6845]"}><UserRound size={18} aria-hidden="true"/>Cuenta</Link>
      </nav>
    </main>
    </>
  );
}
