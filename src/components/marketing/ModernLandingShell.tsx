"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight, LayoutDashboard, Heart, Sparkles, CreditCard, Handshake,
  Menu, X, ShieldCheck, QrCode, MapPin, Image as ImageIcon, ChevronRight
} from "lucide-react";
import { InMemoriLogo } from "@/components/brand/InMemoriLogo";
import { FreePreviewForm } from "@/components/memorials/FreePreviewForm";
import { QrScanDemo } from "@/components/marketing/QrScanDemo";
import { ReferralCapture } from "@/components/marketing/ReferralCapture";
import type { CommercialCatalogPlan } from "@/lib/commercial-catalog";

type Section = "inicio" | "crear" | "experiencia" | "planes" | "aliados";

const navItems = [
  { id: "inicio" as const, label: "Inicio", icon: LayoutDashboard },
  { id: "crear" as const, label: "Crear homenaje", icon: Heart },
  { id: "experiencia" as const, label: "Cómo funciona", icon: Sparkles },
  { id: "planes" as const, label: "Planes", icon: CreditCard },
  { id: "aliados" as const, label: "Aliados", icon: Handshake },
];

const money = (amount: number) => new Intl.NumberFormat("es-AR", {
  style: "currency", currency: "ARS", maximumFractionDigits: 0,
}).format(amount);

export function ModernLandingShell({ plans }: { plans: CommercialCatalogPlan[] }) {
  const [active, setActive] = useState<Section>("inicio");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navigate = (section: Section) => {
    setActive(section);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const activeItem = navItems.find((item) => item.id === active) ?? navItems[0];

  return (
    <main className="inmemori-app-shell min-h-screen text-slate-900">
      <ReferralCapture />
      <div className="min-h-screen lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
        <aside className="inmemori-sidebar hidden border-r px-5 py-7 lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
          <InMemoriLogo />
          <div className="mt-12">
            <p className="px-3 text-[10px] font-bold uppercase tracking-[.2em] text-slate-400">Espacio InMemori</p>
            <nav className="mt-3 space-y-1" aria-label="Menú principal">
              {navItems.map(({ id, label, icon: Icon }) => (
                <button key={id} type="button" onClick={() => navigate(id)}
                  aria-current={active === id ? "page" : undefined}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold transition ${active === id ? "bg-slate-900 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"}`}>
                  <Icon size={18} strokeWidth={1.8} />{label}
                  {active === id && <ChevronRight className="ml-auto" size={16} />}
                </button>
              ))}
            </nav>
          </div>
          <div className="mt-auto rounded-2xl bg-[#f7f3eb] p-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#A66B4B]"><ShieldCheck size={18} /></div>
            <p className="mt-3 text-sm font-semibold text-slate-800">Un espacio cuidado</p>
            <p className="mt-1 text-xs leading-5 text-slate-500">Tu historia, tus recuerdos y tus decisiones de privacidad.</p>
          </div>
          <p className="mt-5 px-2 text-[10px] font-medium tracking-wide text-slate-400">MEMORIAS QUE TRASCIENDEN</p>
        </aside>

        <div className="min-w-0">
          <header className="inmemori-topbar sticky top-0 z-30 border-b px-4 py-3 backdrop-blur-xl sm:px-7 lg:px-10">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 lg:hidden"><InMemoriLogo /></div>
              <div className="hidden lg:block">
                <p className="text-xs font-medium text-slate-400">INMEMORI / ESPACIO DIGITAL</p>
                <h1 className="mt-0.5 text-sm font-semibold text-slate-800">{activeItem.label}</h1>
              </div>
              <div className="ml-auto flex items-center gap-2">
                <span className="hidden rounded-full border border-emerald-200 bg-[#E8E7DD] px-3 py-1.5 text-xs font-semibold text-[#5F6B5D] sm:inline-flex">Vista previa gratuita</span>
                <button type="button" onClick={() => setMobileMenuOpen((open) => !open)}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-700 lg:hidden"
                  aria-label={mobileMenuOpen ? "Cerrar menú" : "Abrir menú"} aria-expanded={mobileMenuOpen}>
                  {mobileMenuOpen ? <X size={19} /> : <Menu size={19} />}
                </button>
                <button type="button" onClick={() => navigate("crear")}
                  className="hidden rounded-xl bg-[#A66B4B] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#85543B] sm:inline-flex">
                  Crear homenaje <ArrowRight className="ml-2" size={15} />
                </button>
              </div>
            </div>
            {mobileMenuOpen && <nav className="grid gap-1 border-t border-slate-100 pt-3 lg:hidden" aria-label="Menú móvil">
              {navItems.map(({ id, label, icon: Icon }) => <button key={id} type="button" onClick={() => navigate(id)}
                className={`flex items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold ${active === id ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}>
                <Icon size={18} />{label}
              </button>)}
            </nav>}
          </header>

          <nav className="inmemori-mobile-nav fixed inset-x-3 bottom-3 z-50 grid grid-cols-5 gap-1 rounded-[1.4rem] border border-white/70 bg-[#FBF9F5]/95 p-2 shadow-[0_18px_55px_-20px_rgba(25,31,29,.45)] backdrop-blur-2xl lg:hidden" aria-label="Navegación inferior">
            {navItems.map(({ id, label, icon: Icon }) => (
              <button key={id} type="button" onClick={() => navigate(id)} aria-current={active === id ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[9px] font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A66B4B] ${active === id ? "bg-[#26352F] text-[#F8E9D2] shadow-sm" : "text-[#53615A] hover:bg-[#EEE8DE]"}`}>
                <Icon size={18} strokeWidth={active === id ? 2.2 : 1.7} />
                <span className="max-w-full truncate">{label === "Crear homenaje" ? "Crear" : label === "Cómo funciona" ? "Cómo" : label}</span>
              </button>
            ))}
          </nav>
          <div className="inmemori-content mx-auto w-full max-w-[1440px] px-4 py-6 pb-28 sm:px-7 sm:py-9 sm:pb-28 lg:px-10 lg:pb-10">
            {active === "inicio" && <section className="space-y-10">
              <div className="relative isolate overflow-hidden rounded-[2rem] bg-[#17232B] text-[#F7F1E7] shadow-[0_30px_90px_-38px_rgba(23,35,43,.65)]">
                <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 -z-10 h-[30rem] w-[30rem] rounded-full border border-[#D9B88A]/15" />
                <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 -z-10 h-[22rem] w-[22rem] rounded-full border border-[#D9B88A]/10" />
                <div aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 -z-10 h-72 w-72 rounded-full bg-[#A66B4B]/20 blur-[90px]" />
                <div className="grid min-h-[650px] items-center gap-8 p-6 sm:p-10 lg:grid-cols-[1.05fr_.95fr] lg:gap-5 lg:p-14">
                  <div className="relative z-10 max-w-2xl py-5">
                    <div className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-[.28em] text-[#D9B88A] sm:text-xs">
                      <span className="h-px w-8 bg-[#D9B88A]" /> Un lugar para lo que permanece
                    </div>
                    <h2 className="mt-7 font-display text-[2.85rem] font-medium leading-[1.06] tracking-[-.045em] text-[#FBF7F0] sm:text-6xl xl:text-[4.4rem]">
                      Hay vidas que siguen <span className="italic text-[#D9B88A]">contándonos.</span>
                    </h2>
                    <p className="mt-6 max-w-lg text-base leading-8 text-[#D8D8D1] sm:text-lg">
                      Un espacio íntimo para reunir fotografías, palabras y momentos. Una historia que la familia puede visitar, cuidar y compartir.
                    </p>
                    <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                      <button type="button" onClick={() => navigate("crear")} className="inline-flex min-h-14 items-center justify-center rounded-full bg-[#D9B88A] px-7 py-4 text-sm font-bold text-[#17232B] shadow-[0_12px_35px_-16px_rgba(217,184,138,.75)] transition hover:-translate-y-0.5 hover:bg-[#E7CDA9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D9B88A]">
                        Crear un homenaje <ArrowRight className="ml-3" size={17} />
                      </button>
                      <button type="button" onClick={() => navigate("experiencia")} className="inline-flex min-h-14 items-center justify-center rounded-full border border-white/25 px-7 py-4 text-sm font-semibold text-[#F7F1E7] transition hover:border-[#D9B88A]/70 hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
                        Descubrir InMemori
                      </button>
                    </div>
                    <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-white/15 pt-5 text-xs font-medium text-[#C9CBC6]">
                      <span className="inline-flex items-center gap-2"><ShieldCheck size={15} className="text-[#D9B88A]" /> Privado desde el inicio</span>
                      <span className="inline-flex items-center gap-2"><QrCode size={15} className="text-[#D9B88A]" /> Conexión con QR</span>
                    </div>
                  </div>
                  <div className="relative mx-auto w-full max-w-[540px]">
                    <div className="absolute -inset-4 rounded-[2rem] border border-[#D9B88A]/20 sm:-inset-6" />
                    <div className="relative overflow-hidden rounded-[1.6rem] bg-[#F2EDE3] p-3 shadow-2xl shadow-black/30 sm:p-5">
                      <div className="mb-3 flex items-center justify-between px-2 pt-1 text-[9px] font-bold uppercase tracking-[.22em] text-[#66716C]">
                        <span>InMemori · legado digital</span><span>01 / 03</span>
                      </div>
                      <QrScanDemo />
                    </div>
                    <div className="absolute -bottom-5 -left-3 hidden rounded-full border border-[#D9B88A]/30 bg-[#26343A] px-5 py-3 text-xs font-semibold tracking-wide text-[#F7F1E7] shadow-xl sm:block">
                      Una vida. Muchas historias.
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-6 py-4 text-[10px] font-semibold uppercase tracking-[.18em] text-[#B8C0BA] sm:px-10 lg:px-14">
                  <span>Memorias que trascienden</span><span>Diseñado para las familias</span><span>Buenos Aires · Argentina</span>
                </div>
              </div>

              <div className="grid gap-8 border-b border-[#D8D0C3] pb-9 md:grid-cols-[.8fr_1.2fr] md:items-end">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[.25em] text-[#A66B4B]">Más que un recuerdo</p>
                  <h3 className="mt-3 max-w-sm font-display text-3xl leading-tight tracking-[-.03em] text-[#17232B] sm:text-4xl">La memoria también merece diseño.</h3>
                </div>
                <p className="max-w-2xl text-base leading-8 text-[#626A68] sm:text-lg">Cada homenaje se construye alrededor de una vida real. No es un perfil más: es un lugar propio donde las imágenes, las historias y las voces encuentran su espacio.</p>
              </div>

              <div className="grid gap-0 md:grid-cols-3">
                <button onClick={() => navigate("crear")} className="group border-b border-[#D8D0C3] py-6 text-left transition hover:bg-white/40 md:border-b-0 md:border-r md:px-6 md:first:pl-0">
                  <span className="font-display text-4xl italic text-[#B77B52]">01</span>
                  <h3 className="mt-4 font-display text-2xl text-[#17232B]">Crear su espacio</h3>
                  <p className="mt-2 max-w-xs text-sm leading-6 text-[#626A68]">Comenzá con un borrador gratuito y dale forma a su historia.</p>
                  <span className="mt-5 inline-flex items-center text-xs font-bold uppercase tracking-[.14em] text-[#A66B4B]">Comenzar <ArrowRight className="ml-2" size={14}/></span>
                </button>
                <button onClick={() => navigate("experiencia")} className="group border-b border-[#D8D0C3] py-6 text-left transition hover:bg-white/40 md:border-b-0 md:border-r md:px-6">
                  <span className="font-display text-4xl italic text-[#B77B52]">02</span>
                  <h3 className="mt-4 font-display text-2xl text-[#17232B]">Conectar generaciones</h3>
                  <p className="mt-2 max-w-xs text-sm leading-6 text-[#626A68]">Una placa QR une el recuerdo físico con su homenaje digital.</p>
                  <span className="mt-5 inline-flex items-center text-xs font-bold uppercase tracking-[.14em] text-[#A66B4B]">Ver cómo funciona <ArrowRight className="ml-2" size={14}/></span>
                </button>
                <button onClick={() => navigate("planes")} className="group py-6 text-left transition hover:bg-white/40 md:px-6 md:pr-0">
                  <span className="font-display text-4xl italic text-[#B77B52]">03</span>
                  <h3 className="mt-4 font-display text-2xl text-[#17232B]">Elegir cómo seguir</h3>
                  <p className="mt-2 max-w-xs text-sm leading-6 text-[#626A68]">Conocé las opciones cuando tu homenaje esté listo.</p>
                  <span className="mt-5 inline-flex items-center text-xs font-bold uppercase tracking-[.14em] text-[#A66B4B]">Explorar planes <ArrowRight className="ml-2" size={14}/></span>
                </button>
              </div>

              <div className="grid overflow-hidden rounded-[1.8rem] bg-[#E8E1D5] md:grid-cols-[1.1fr_.9fr]">
                <div className="p-7 sm:p-10">
                  <p className="text-[10px] font-bold uppercase tracking-[.24em] text-[#A66B4B]">Tecnología con propósito</p>
                  <h3 className="mt-4 max-w-lg font-display text-3xl leading-tight tracking-[-.03em] text-[#17232B] sm:text-4xl">Un pequeño código. Un universo de recuerdos.</h3>
                  <p className="mt-4 max-w-lg text-sm leading-7 text-[#626A68] sm:text-base">La placa con QR abre la historia desde cualquier teléfono. Así, el homenaje acompaña a la familia también fuera de la pantalla.</p>
                </div>
                <div className="relative flex min-h-64 items-center justify-center overflow-hidden bg-[#D8CDBD] p-8">
                  <div aria-hidden="true" className="absolute h-56 w-56 rounded-full border border-[#A66B4B]/25" />
                  <div aria-hidden="true" className="absolute h-44 w-44 rounded-full border border-[#A66B4B]/25" />
                  <div className="relative flex h-36 w-36 items-center justify-center rounded-[2rem] border border-[#A66B4B]/30 bg-[#F7F1E7] text-[#17232B] shadow-[0_24px_55px_-24px_rgba(23,35,43,.4)]"><QrCode size={92} strokeWidth={1.1}/></div>
                </div>
              </div>
            </section>}

            {active === "crear" && <section className="inmemori-create-stage mx-auto max-w-4xl">
              <div className="mb-6"><p className="text-xs font-bold uppercase tracking-[.18em] text-[#A66B4B]">Tu primer paso</p><h2 className="mt-2 font-display text-3xl font-semibold sm:text-4xl">Creá un homenaje con calma.</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Prepará una vista previa gratuita. Podés revisar el resultado antes de decidir cómo continuar.</p></div>
              <div className="inmemori-create-card rounded-[26px] border border-slate-200 bg-white p-4 shadow-sm sm:p-7"><FreePreviewForm /></div>
            </section>}

            {active === "experiencia" && <section className="space-y-6">
              <div className="max-w-3xl"><p className="text-xs font-bold uppercase tracking-[.18em] text-[#A66B4B]">Simple, cercano y significativo</p><h2 className="mt-2 font-display text-3xl font-semibold sm:text-4xl">La memoria merece un lugar para permanecer.</h2><p className="mt-3 text-sm leading-7 text-slate-500">Una experiencia que une el homenaje físico con un espacio digital privado y accesible.</p></div>
              <div className="grid gap-4 md:grid-cols-3">
                {[{icon:QrCode,title:"Una placa, muchas historias",body:"Un código QR conecta el homenaje físico con un espacio digital dedicado."},{icon:MapPin,title:"Encontrar el lugar",body:"La ubicación de la parcela puede orientar a familiares y visitantes."},{icon:ShieldCheck,title:"Recuerdos protegidos",body:"El acceso y la privacidad se diseñan para cuidar cada historia compartida."}].map(({icon:Icon,title,body},i)=><article key={title} className="rounded-2xl border border-slate-200 bg-white p-6"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F1E7D8] text-[#A66B4B]"><Icon size={22}/></span><p className="mt-5 text-xs font-bold text-slate-400">0{i+1}</p><h3 className="mt-1 font-display text-xl font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-500">{body}</p></article>)}
              </div>
              <div className="rounded-2xl bg-slate-950 p-7 text-white sm:p-9"><h3 className="font-display text-2xl font-semibold">Empezá por una vista previa.</h3><p className="mt-2 text-sm text-white/60">No necesitás contratar un plan para explorar el primer borrador.</p><button onClick={()=>navigate("crear")} className="mt-5 inline-flex items-center rounded-xl bg-[#D9B88A] px-5 py-3 text-sm font-bold text-slate-950">Crear gratis <ArrowRight className="ml-2" size={16}/></button></div>
            </section>}

            {active === "planes" && <section>
              <div className="mx-auto max-w-2xl text-center"><p className="text-xs font-bold uppercase tracking-[.18em] text-[#A66B4B]">Planes InMemori</p><h2 className="mt-2 font-display text-3xl font-semibold sm:text-4xl">Elegí cómo contar su historia.</h2><p className="mt-3 text-sm leading-6 text-slate-500">Podés comenzar con una vista previa gratuita. El pago se confirma mediante Mercado Pago.</p></div>
              {plans.length ? <div className="mt-8 grid items-stretch gap-4 lg:grid-cols-3">
                {plans.map((plan)=><article key={plan.slug} className={`flex flex-col rounded-2xl border bg-white p-6 shadow-sm ${plan.slug==="homenaje"?"border-[#D9B88A] ring-2 ring-amber-100":"border-slate-200"}`}>
                  <div className="flex items-center justify-between gap-2"><h3 className="font-display text-2xl font-semibold">{plan.name}</h3>{plan.slug==="homenaje"&&<span className="rounded-full bg-[#F1E7D8] px-2.5 py-1 text-[10px] font-bold text-[#85543B]">DESTACADO</span>}</div>
                  <p className="mt-5 text-3xl font-bold tracking-tight">{money(plan.priceArs)}</p><p className="mt-1 text-xs text-slate-400">ARS · precio vigente del catálogo</p><p className="mt-4 text-sm font-semibold text-slate-700">{plan.plaques} placa(s) 3D · hasta {plan.maxPhotos} fotografías</p>
                  <ul className="mt-5 flex-1 space-y-3 text-sm text-slate-600">{plan.features.map((feature)=><li key={feature} className="flex gap-2"><span className="font-bold text-[#A66B4B]">✓</span>{feature}</li>)}</ul>
                  <Link href={`/checkout/${plan.slug}`} className="mt-7 inline-flex min-h-11 items-center justify-center rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white hover:bg-slate-700">Elegir plan <ArrowRight className="ml-2" size={15}/></Link>
                </article>)}
              </div> : <p role="status" className="mt-8 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-center text-sm text-amber-950">El catálogo de planes no está disponible en este momento. No mostramos precios desactualizados; intentá nuevamente más tarde.</p>}
              <p className="mt-5 text-center text-xs text-slate-400">La vista previa gratuita no activa un plan ni genera cargos.</p>
            </section>}

            {active === "aliados" && <section className="space-y-6">
              <div className="relative isolate overflow-hidden rounded-[30px] bg-slate-950 text-white shadow-[0_24px_70px_-32px_rgba(15,23,42,.7)]">
                <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-28 -z-10 h-80 w-80 rounded-full bg-[#D9B88A]/20 blur-3xl" />
                <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 left-1/3 -z-10 h-72 w-72 rounded-full bg-sky-400/10 blur-3xl" />
                <div className="grid gap-8 p-6 sm:p-9 lg:grid-cols-[1.15fr_.85fr] lg:items-center lg:p-12">
                  <div className="max-w-2xl">
                    <span className="inline-flex items-center gap-2 rounded-full border border-amber-300/25 bg-amber-300/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[.18em] text-[#D9B88A]">
                      <Handshake size={14} /> Programa de aliados · B2B
                    </span>
                    <h2 className="mt-6 font-display text-3xl font-semibold leading-[1.12] tracking-tight text-white sm:text-4xl lg:text-5xl">
                      Tu trabajo acompaña a las familias. <span className="text-[#D9B88A]">Su historia merece permanecer.</span>
                    </h2>
                    <p className="mt-5 max-w-xl text-base leading-7 text-slate-200 sm:text-lg sm:leading-8">
                      Sumá homenajes digitales a tus servicios. Acercá a cada familia un espacio cuidado para conservar fotografías, historias y recuerdos, conectado con una placa QR.
                    </p>
                    <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                      <button onClick={() => navigate("crear")} className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[#D9B88A] px-5 py-3 text-sm font-extrabold text-slate-950 shadow-lg shadow-amber-950/20 transition hover:-translate-y-0.5 hover:bg-[#E7CDA9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300">
                        Preparar un homenaje <ArrowRight className="ml-2" size={17} />
                      </button>
                      <button onClick={() => navigate("experiencia")} className="inline-flex min-h-12 items-center justify-center rounded-xl border border-white/25 bg-white/5 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                        Conocer la experiencia
                      </button>
                    </div>
                    <div className="mt-7 flex flex-wrap gap-x-5 gap-y-3 text-xs font-medium text-slate-300">
                      <span className="inline-flex items-center gap-2"><ShieldCheck size={15} className="text-[#D9B88A]" /> Privacidad cuidada</span>
                      <span className="inline-flex items-center gap-2"><QrCode size={15} className="text-[#D9B88A]" /> Homenaje conectado por QR</span>
                      <span className="inline-flex items-center gap-2"><Heart size={15} className="text-[#D9B88A]" /> Una experiencia para las familias</span>
                    </div>
                  </div>
                  <div className="mx-auto w-full max-w-md">
                    <div className="rounded-[26px] border border-white/15 bg-white/[.07] p-4 shadow-2xl shadow-black/20 backdrop-blur-sm sm:p-5">
                      <div className="flex items-center justify-between gap-3">
                        <div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#D9B88A]">Del recuerdo al legado</p><p className="mt-1 text-sm font-semibold text-white">Una conexión que permanece</p></div>
                        <span className="rounded-full border border-emerald-300/20 bg-emerald-300/10 px-2.5 py-1 text-[10px] font-bold text-emerald-200">InMemori</span>
                      </div>
                      <div className="mt-5 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                        <div className="rounded-2xl bg-white p-3 text-center text-slate-900">
                          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-xl bg-slate-950 text-white"><QrCode size={42} strokeWidth={1.5} /></div>
                          <p className="mt-2 text-[11px] font-bold">Placa QR</p>
                          <p className="mt-0.5 text-[10px] text-slate-500">Un acceso simple</p>
                        </div>
                        <ArrowRight size={19} className="text-[#D9B88A]" />
                        <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-3 text-center">
                          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-xl bg-amber-300/10 text-[#D9B88A]"><Heart size={35} strokeWidth={1.5} /></div>
                          <p className="mt-2 text-[11px] font-bold text-white">Historia digital</p>
                          <p className="mt-0.5 text-[10px] text-slate-300">Fotos y recuerdos</p>
                        </div>
                      </div>
                      <div className="mt-4 rounded-xl border border-white/10 bg-black/15 px-4 py-3">
                        <p className="font-display text-lg text-white">“Sus historias viven para siempre.”</p>
                        <p className="mt-1 text-[11px] text-slate-300">Una experiencia InMemori para cada familia.</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-md">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F1E7D8] text-[#85543B]"><Handshake size={22} /></span>
                  <p className="mt-5 text-xs font-bold uppercase tracking-[.15em] text-[#85543B]">Para marmolerías</p>
                  <h3 className="mt-2 font-display text-xl font-semibold text-slate-950">La placa se convierte en un puente.</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">Incorporá placas 3D personalizadas y un código QR que conecta con el homenaje digital.</p>
                </article>
                <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-md">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F1E7D8] text-[#85543B]"><Heart size={22} /></span>
                  <p className="mt-5 text-xs font-bold uppercase tracking-[.15em] text-[#85543B]">Para funerarias</p>
                  <h3 className="mt-2 font-display text-xl font-semibold text-slate-950">Acompañamiento que continúa.</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">Ofrecé a las familias un lugar para reunir biografías, fotografías y recuerdos compartidos.</p>
                </article>
                <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-md">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E8E7DD] text-[#5F6B5D]"><ShieldCheck size={22} /></span>
                  <p className="mt-5 text-xs font-bold uppercase tracking-[.15em] text-[#5F6B5D]">Gestión transparente</p>
                  <h3 className="mt-2 font-display text-xl font-semibold text-slate-950">Atribución clara de cada referido.</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">El código de aliado se valida en servidor. La comisión se calcula sobre pagos verificados y según la configuración de cada cuenta.</p>
                </article>
              </div>
            </section>}

            <footer className="mt-10 flex flex-col gap-2 border-t border-slate-200 pt-5 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between"><span>© InMemori · Sus historias viven para siempre.</span><span>Homenajes digitales · Memorias que trascienden</span></footer>
          </div>
        </div>
      </div>
    </main>
  );
}
