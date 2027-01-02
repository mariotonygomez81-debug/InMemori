"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight, LayoutDashboard, Heart, Sparkles, CreditCard, Handshake,
  Menu, X, ShieldCheck, QrCode, MapPin, LogIn, UserPlus, CalendarClock, LockKeyhole, PenLine
} from "lucide-react";
import { InMemoriLogo } from "@/components/brand/InMemoriLogo";
import { FreePreviewForm } from "@/components/memorials/FreePreviewForm";
import { QrScanDemo } from "@/components/marketing/QrScanDemo";
import { ReferralCapture } from "@/components/marketing/ReferralCapture";
import type { CommercialCatalogPlan } from "@/lib/commercial-catalog";

type Section = "inicio" | "crear" | "experiencia" | "capsulas" | "planes" | "aliados";

const navItems = [
  { id: "inicio" as const, label: "Inicio", icon: LayoutDashboard },
  { id: "crear" as const, label: "Crear homenaje", icon: Heart },
  { id: "experiencia" as const, label: "Cómo funciona", icon: Sparkles },
  { id: "capsulas" as const, label: "Cápsulas del tiempo", icon: CalendarClock },
  { id: "planes" as const, label: "Planes", icon: CreditCard },
  { id: "aliados" as const, label: "Aliados", icon: Handshake },
];

const quickNavItems = [
  { id: "inicio" as const, label: "Inicio", icon: LayoutDashboard },
  { id: "crear" as const, label: "Crear", icon: Heart },
  { id: "capsulas" as const, label: "Cápsulas", icon: CalendarClock },
  { id: "planes" as const, label: "Planes", icon: CreditCard },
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

  return (
    <main className="inmemori-app-shell min-h-screen text-slate-900">
      <ReferralCapture />
      <div className="min-h-screen">
        <div className="min-w-0">
          <header className="inmemori-topbar relative z-10 border-b px-4 py-3 backdrop-blur-xl sm:px-7 lg:px-10">
            <div className="flex items-center justify-between gap-4">
              <button type="button" className="inmemori-brand-link" onClick={() => navigate("inicio")} aria-label="InMemori, ir al inicio"><InMemoriLogo /></button>
              <nav className="hidden items-center gap-1 xl:flex" aria-label="Navegación principal">
                {navItems.map(({ id, label }) => <button key={id} type="button" onClick={() => navigate(id)} aria-current={active === id ? "page" : undefined}
                  className={`rounded-xl px-3 py-2.5 text-xs font-semibold transition ${active === id ? "bg-[#172B29] text-[#FAF9F6]" : "text-[#53615A] hover:bg-[#EEE8DE]"}`}>{label}</button>)}
              </nav>
              <div className="ml-auto flex items-center gap-2">
                <Link href="/login" className="inmemori-account-login"><LogIn size={17} aria-hidden="true" /> <span>Ingresar</span></Link>
                <Link href="/register" className="inmemori-account-register"><UserPlus size={16} aria-hidden="true" /> Crear cuenta</Link>
                <button type="button" onClick={() => setMobileMenuOpen((open) => !open)}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-700 xl:hidden"
                  aria-label={mobileMenuOpen ? "Cerrar menú" : "Abrir menú"} aria-expanded={mobileMenuOpen}>
                  {mobileMenuOpen ? <X size={19} /> : <Menu size={19} />}
                </button>
              </div>
            </div>
            {mobileMenuOpen && <nav className="inmemori-mobile-menu grid gap-1 border-t border-slate-200 pt-3 xl:hidden" aria-label="Menú móvil">
              {navItems.map(({ id, label, icon: Icon }) => <button key={id} type="button" onClick={() => navigate(id)}
                aria-current={active === id ? "page" : undefined}
                className={`flex items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold ${active === id ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}>
                <Icon size={18} />{label}
              </button>)}
              <div className="mt-2 flex flex-wrap gap-2 border-t border-slate-200 pt-3">
                <Link href="/login" className="inmemori-account-login"><LogIn size={17} aria-hidden="true" /> Ingresar</Link>
                <Link href="/register" className="inmemori-account-register"><UserPlus size={16} aria-hidden="true" /> Crear cuenta</Link>
              </div>
            </nav>}
          </header>

          <div className="inmemori-content mx-auto w-full max-w-[1440px] px-4 py-6 pb-12 sm:px-7 sm:py-9 lg:px-10 lg:pb-10">
            {active === "inicio" && <section className="space-y-10">
              <div className="inmemori-home-hero relative isolate overflow-hidden rounded-[2rem]">
                <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 -z-10 h-[30rem] w-[30rem] rounded-full border border-[#D9B88A]/15" />
                <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 -z-10 h-[22rem] w-[22rem] rounded-full border border-[#D9B88A]/10" />
                <div aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 -z-10 h-72 w-72 rounded-full bg-[#A66B4B]/20 blur-[90px]" />
                <div className="inmemori-home-hero-layout grid min-h-[650px] items-center gap-8 p-6 sm:p-10 lg:grid-cols-[1.05fr_.95fr] lg:gap-5 lg:p-14">
                  <div className="relative z-10 max-w-2xl py-5">
                    <div className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-[.28em] text-[#805438] sm:text-xs">
                      <span className="h-px w-8 bg-[#D9B88A]" /> HOMENAJES DIGITALES · MEMORIAS QUE TRASCIENDEN
                    </div>
                    <h1 className="mt-7 font-display text-[2.85rem] font-medium leading-[1.06] tracking-[-.045em] text-[#192D29] sm:text-6xl xl:text-[4.4rem]">
                      Una vida merece <span className="italic text-[#805438]">ser contada.</span>
                    </h1>
                    <p className="mt-6 max-w-lg text-base leading-8 text-[#45554D] sm:text-lg">
                      Un espacio para celebrar historias, compartir recuerdos y mantener cerca aquello que nos une. Personas, mascotas y familias tienen un lugar para contar su historia.
                    </p>
                    <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                      <button type="button" onClick={() => navigate("crear")} className="inline-flex min-h-14 items-center justify-center rounded-full bg-[#263A34] px-7 py-4 text-sm font-bold text-[#FFFFFF] shadow-[0_12px_35px_-16px_rgba(217,184,138,.75)] transition hover:-translate-y-0.5 hover:bg-[#354D42] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D9B88A]">
                        Crear vista previa gratis <ArrowRight className="ml-3" size={17} />
                      </button>
                      <button type="button" onClick={() => navigate("experiencia")} className="inline-flex min-h-14 items-center justify-center rounded-full border border-[#A9B2A6] px-7 py-4 text-sm font-semibold text-[#263A34] transition hover:border-[#D9B88A]/70 hover:bg-[#E9E5DB] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#805438]">
                        Descubrir InMemori
                      </button>
                    </div>
                    <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-[#CFC7B9] pt-5 text-xs font-medium text-[#45554D]">
                      <span className="inline-flex items-center gap-2"><ShieldCheck size={15} className="text-[#805438]" /> Privado desde el inicio</span>
                      <span className="inline-flex items-center gap-2"><QrCode size={15} className="text-[#805438]" /> Conexión con QR</span>
                    </div>
                  </div>
                  <div className="relative mx-auto w-full max-w-[540px]">
                    <div className="absolute -inset-4 rounded-[2rem] border border-[#D9B88A]/20 sm:-inset-6" />
                    <div className="relative overflow-hidden rounded-[1.6rem] bg-[#F2EDE3] p-3 shadow-2xl shadow-black/30 sm:p-5">
                      <div className="mb-3 flex items-center justify-between px-2 pt-1 text-[9px] font-bold uppercase tracking-[.22em] text-[#66716C]">
                        <span>InMemori · legado digital</span><span>01 / 03</span>
                      </div>
                      <div className="inmemori-home-photo-pair" aria-label="Historias para personas y mascotas">
                        <figure className="inmemori-home-photo inmemori-home-photo-person">
                          <img src="https://images.unsplash.com/photo-1511895426328-dc8714191300?auto=format&fit=crop&w=900&q=85" alt="Familia compartiendo un momento al aire libre" />
                          <figcaption><span>Personas</span><strong>Momentos que nos unen</strong></figcaption>
                        </figure>
                        <figure className="inmemori-home-photo inmemori-home-photo-pet">
                          <img src="https://images.unsplash.com/photo-1548199973-03cce0bbc87b?auto=format&fit=crop&w=700&q=85" alt="Dos perros jugando juntos en el parque" />
                          <figcaption><span>Mascotas</span><strong>Vínculos que dejan huella</strong></figcaption>
                        </figure>
                      </div>
                      <QrScanDemo />
                    </div>
                    <div className="absolute -bottom-5 -left-3 hidden rounded-full border border-[#D9B88A]/30 bg-[#26343A] px-5 py-3 text-xs font-semibold tracking-wide text-[#F7F1E7] shadow-xl sm:block">
                      Una vida. Muchas historias.
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#CFC7B9] px-6 py-4 text-[10px] font-semibold uppercase tracking-[.18em] text-[#4C5B51] sm:px-10 lg:px-14">
                  <span>Memorias que trascienden</span><span>Diseñado para las familias</span><span>Buenos Aires · Argentina</span>
                </div>
              </div>

              <section className="inmemori-story-gallery" aria-labelledby="inmemori-story-heading">
                <div className="inmemori-story-heading">
                  <p className="inmemori-story-eyebrow">Cada vínculo deja una historia</p>
                  <h2 id="inmemori-story-heading">Hay momentos que merecen <em>permanecer.</em></h2>
                  <p>Una mirada, una compañía, una vida compartida. InMemori reúne esos instantes en un homenaje que puedes crear, cuidar y compartir.</p>
                </div>
                <div className="inmemori-story-grid">
                  <figure className="inmemori-story-card inmemori-story-card-main">
                    <img src="https://images.unsplash.com/photo-1511895426328-dc8714191300?auto=format&fit=crop&w=1400&q=90" alt="Familia abrazada compartiendo un momento al aire libre" loading="lazy" />
                    <figcaption><span>Personas</span><strong>Una vida llena de momentos compartidos.</strong></figcaption>
                  </figure>
                  <figure className="inmemori-story-card inmemori-story-card-pet">
                    <img src="https://images.unsplash.com/photo-1548199973-03cce0bbc87b?auto=format&fit=crop&w=1000&q=90" alt="Perros disfrutando juntos de un paseo" loading="lazy" />
                    <figcaption><span>Mascotas</span><strong>Un amor que deja huellas.</strong></figcaption>
                  </figure>
                  <div className="inmemori-story-note">
                    <span className="inmemori-story-note-mark" aria-hidden="true">“</span>
                    <p>Lo importante no es solo recordar. Es darles a nuestras historias un lugar donde seguir siendo parte de nosotros.</p>
                    <span className="inmemori-story-signature">InMemori · Personas y mascotas</span>
                  </div>
                </div>
              </section>
              <div className="grid gap-8 border-b border-[#D8D0C3] pb-9 md:grid-cols-[.8fr_1.2fr] md:items-end">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[.25em] text-[#805438]">Más que un recuerdo</p>
                  <h3 className="mt-3 max-w-sm font-display text-3xl leading-tight tracking-[-.03em] text-[#17232B] sm:text-4xl">La memoria también merece diseño.</h3>
                </div>
                <p className="max-w-2xl text-base leading-8 text-[#626A68] sm:text-lg">Cada homenaje se construye alrededor de una vida real. No es un perfil más: es un lugar propio donde las imágenes, las historias y las voces encuentran su espacio.</p>
              </div>

              <section className="inmemori-creation-showcase" aria-labelledby="inmemori-creation-heading">
                <div className="inmemori-creation-intro">
                  <div>
                    <p className="inmemori-story-eyebrow">Un lugar para cada historia</p>
                    <h2 id="inmemori-creation-heading">Lo que amas merece <em>su propio espacio.</em></h2>
                  </div>
                  <p>Elige cómo quieres comenzar. Cada recorrido te acerca a crear un recuerdo con identidad, cuidado y significado.</p>
                </div>
                <div className="inmemori-creation-grid">
                  <button type="button" onClick={() => navigate("crear")} className="inmemori-creation-card group text-left">
                    <span className="inmemori-creation-image"><img src="https://images.unsplash.com/photo-1511895426328-dc8714191300?auto=format&fit=crop&w=1100&q=90" alt="Familia compartiendo un abrazo y un momento de cercanía" loading="lazy" /><span className="inmemori-creation-number">01</span></span>
                    <span className="inmemori-creation-copy"><span className="inmemori-creation-kicker">Historias y homenajes</span><strong>Personas</strong><span>Una vida, sus momentos y todo aquello que merece ser contado.</span><span className="inmemori-creation-action">Crear una historia <ArrowRight size={15}/></span></span>
                  </button>
                  <Link href="/mascotas" className="inmemori-creation-card group">
                    <span className="inmemori-creation-image"><img src="https://images.unsplash.com/photo-1548199973-03cce0bbc87b?auto=format&fit=crop&w=1100&q=90" alt="Dos perros jugando juntos en un parque" loading="lazy" /><span className="inmemori-creation-number">02</span></span>
                    <span className="inmemori-creation-copy"><span className="inmemori-creation-kicker">Compañía y cariño</span><strong>Mascotas</strong><span>Un vínculo único también merece un lugar para permanecer.</span><span className="inmemori-creation-action">Celebrar su historia <ArrowRight size={15}/></span></span>
                  </Link>
                  <Link href="/historias-en-vida" className="inmemori-creation-card group">
                    <span className="inmemori-creation-image"><img src="https://images.unsplash.com/photo-1478131143081-80f7f84ca84d?auto=format&fit=crop&w=1100&q=90" alt="Familia reunida al aire libre durante un momento compartido" loading="lazy" /><span className="inmemori-creation-number">03</span></span>
                    <span className="inmemori-creation-copy"><span className="inmemori-creation-kicker">Memoria compartida</span><strong>Familias</strong><span>Construye hoy un legado que pueda acompañar a otras generaciones.</span><span className="inmemori-creation-action">Explorar historias <ArrowRight size={15}/></span></span>
                  </Link>
                </div>
              </section>

              <section aria-labelledby="inmemori-time-capsules-home" className="relative isolate overflow-hidden rounded-[1.8rem] bg-[#172B29] text-[#FAF9F6]">
                <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 -z-10 h-72 w-72 rounded-full border border-[#D9B88A]/20" />
                <div aria-hidden="true" className="pointer-events-none absolute -right-4 -top-8 -z-10 h-48 w-48 rounded-full border border-[#D9B88A]/15" />
                <div className="grid gap-8 p-7 sm:p-10 lg:grid-cols-[1.1fr_.9fr] lg:items-center lg:p-12">
                  <div className="max-w-2xl">
                    <span className="inline-flex items-center gap-2 rounded-full border border-[#D9B88A]/30 bg-[#D9B88A]/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.2em] text-[#E8CDA7]"><CalendarClock size={14}/> Un beneficio del plan Legado</span>
                    <h2 id="inmemori-time-capsules-home" className="mt-5 font-display text-3xl font-medium leading-tight tracking-[-.03em] sm:text-4xl lg:text-5xl">Hay palabras que merecen <em className="text-[#D9B88A]">esperar el momento indicado.</em></h2>
                    <p className="mt-4 max-w-xl text-sm leading-7 text-[#E5E7E2] sm:text-base">Creá una Cápsula del Tiempo: escribí un mensaje hoy, elegí cuándo podrá abrirse y conservá esas palabras para una fecha especial del futuro.</p>
                    <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                      <button type="button" onClick={() => navigate("capsulas")} className="inline-flex min-h-12 items-center justify-center rounded-full bg-[#D9B88A] px-6 py-3 text-sm font-bold text-[#172B29] transition hover:bg-[#E8CDA7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D9B88A]">Descubrir las cápsulas <ArrowRight className="ml-2" size={16}/></button>
                      <button type="button" onClick={() => navigate("planes")} className="inline-flex min-h-12 items-center justify-center rounded-full border border-white/25 px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">Ver plan Legado</button>
                    </div>
                    <p className="mt-5 text-xs text-[#C7D0C8]">Incluida en Legado · Hasta 10 cápsulas por homenaje · Creación y gestión desde tu espacio.</p>
                  </div>
                  <div className="mx-auto w-full max-w-md">
                    <div className="rounded-[1.6rem] border border-[#D9B88A]/25 bg-[#F7F1E7] p-5 text-[#263A34] shadow-2xl shadow-black/20 sm:p-7">
                      <div className="flex items-center justify-between gap-3"><span className="text-[10px] font-bold uppercase tracking-[.2em] text-[#805438]">Un mensaje para después</span><LockKeyhole size={20} className="text-[#805438]"/></div>
                      <div className="mt-6 rounded-xl border border-[#D8CDBD] bg-white p-5">
                        <PenLine size={22} className="text-[#805438]"/>
                        <p className="mt-4 font-display text-xl leading-snug">“Hay cosas que quiero que sepas cuando llegue ese día…”</p>
                        <p className="mt-4 text-xs text-[#68736B]">Tu mensaje · En privado hasta su apertura</p>
                      </div>
                      <div className="mt-4 flex items-center justify-between rounded-xl bg-[#E8E1D5] px-4 py-3 text-xs"><span className="inline-flex items-center gap-2 font-semibold"><CalendarClock size={15}/> Fecha elegida</span><span className="font-bold text-[#805438]">Tu momento</span></div>
                    </div>
                  </div>
                </div>
              </section>

              <div className="grid overflow-hidden rounded-[1.8rem] bg-[#E8E1D5] md:grid-cols-[1.1fr_.9fr]">
                <div className="p-7 sm:p-10">
                  <p className="text-[10px] font-bold uppercase tracking-[.24em] text-[#805438]">Tecnología con propósito</p>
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
              <div className="inmemori-section-intro mb-6"><p className="text-xs font-bold uppercase tracking-[.18em] text-[#805438]">Tu primer paso</p><h2 className="mt-2 font-display text-3xl font-semibold sm:text-4xl">Creá un homenaje con calma.</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Prepará una vista previa gratuita. Podés revisar el resultado antes de decidir cómo continuar.</p></div>
              <div className="inmemori-create-card rounded-[26px] border border-slate-200 bg-white p-4 shadow-sm sm:p-7"><FreePreviewForm /></div>
            </section>}

            {active === "experiencia" && <section className="space-y-6">
              <div className="inmemori-section-intro"><p className="text-xs font-bold uppercase tracking-[.18em] text-[#805438]">Simple, cercano y significativo</p><h2 className="mt-2 font-display text-3xl font-semibold sm:text-4xl">La memoria merece un lugar para permanecer.</h2><p className="mt-3 text-sm leading-7 text-slate-500">Una experiencia que une el homenaje físico con un espacio digital privado y accesible.</p></div>
              <div className="grid gap-4 md:grid-cols-3">
                {[{icon:QrCode,title:"Una placa, muchas historias",body:"Un código QR conecta el homenaje físico con un espacio digital dedicado."},{icon:MapPin,title:"Encontrar el lugar",body:"La ubicación de la parcela puede orientar a familiares y visitantes."},{icon:ShieldCheck,title:"Recuerdos protegidos",body:"El acceso y la privacidad se diseñan para cuidar cada historia compartida."}].map(({icon:Icon,title,body},i)=><article key={title} className="rounded-2xl border border-slate-200 bg-white p-6"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F1E7D8] text-[#805438]"><Icon size={22}/></span><p className="mt-5 text-xs font-bold text-[#58645D]">0{i+1}</p><h3 className="mt-1 font-display text-xl font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-500">{body}</p></article>)}
              </div>
              <div className="rounded-2xl bg-slate-950 p-7 text-white sm:p-9"><h3 className="font-display text-2xl font-semibold">Empezá por una vista previa.</h3><p className="mt-2 text-sm text-white/60">No necesitás contratar un plan para explorar el primer borrador.</p><button onClick={()=>navigate("crear")} className="mt-5 inline-flex items-center rounded-xl bg-[#D9B88A] px-5 py-3 text-sm font-bold text-slate-950">Crear gratis <ArrowRight className="ml-2" size={16}/></button></div>
            </section>}

            {active === "capsulas" && <section className="space-y-7">
              <div className="relative isolate overflow-hidden rounded-[2rem] bg-[#172B29] p-7 text-white sm:p-10 lg:p-12">
                <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 -z-10 h-72 w-72 rounded-full border border-[#D9B88A]/20"/>
                <span className="inline-flex items-center gap-2 rounded-full border border-[#D9B88A]/30 bg-[#D9B88A]/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.2em] text-[#E8CDA7]"><CalendarClock size={14}/> Servicio incluido en Legado</span>
                <h2 className="mt-5 max-w-3xl font-display text-3xl font-medium leading-tight sm:text-5xl">Un mensaje de hoy. Un recuerdo para el momento indicado.</h2>
                <p className="mt-4 max-w-2xl text-sm leading-7 text-[#E5E7E2] sm:text-base">Las Cápsulas del Tiempo te permiten guardar palabras en privado y programar su fecha de apertura. Una forma de dejar un mensaje para una celebración, un aniversario o un día que todavía no llegó.</p>
                <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                  <button type="button" onClick={() => navigate("planes")} className="inline-flex min-h-12 items-center justify-center rounded-full bg-[#D9B88A] px-6 py-3 text-sm font-bold text-[#172B29]">Contratar plan Legado <ArrowRight className="ml-2" size={16}/></button>
                  <button type="button" onClick={() => navigate("crear")} className="inline-flex min-h-12 items-center justify-center rounded-full border border-white/25 px-6 py-3 text-sm font-semibold text-white hover:bg-white/10">Crear una vista previa gratis</button>
                </div>
              </div>
              <div className="grid gap-4 md:grid-cols-3">
                <article className="rounded-2xl border border-slate-200 bg-white p-6"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F1E7D8] text-[#805438]"><PenLine size={22}/></span><h3 className="mt-4 font-display text-xl font-semibold">Escribí lo que querés conservar</h3><p className="mt-2 text-sm leading-6 text-slate-600">Dale un título y redactá un mensaje de hasta 5.000 caracteres.</p></article>
                <article className="rounded-2xl border border-slate-200 bg-white p-6"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F1E7D8] text-[#805438]"><CalendarClock size={22}/></span><h3 className="mt-4 font-display text-xl font-semibold">Elegí la fecha de apertura</h3><p className="mt-2 text-sm leading-6 text-slate-600">Programá el día y la hora en que querés que el mensaje pueda abrirse.</p></article>
                <article className="rounded-2xl border border-slate-200 bg-white p-6"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F1E7D8] text-[#805438]"><LockKeyhole size={22}/></span><h3 className="mt-4 font-display text-xl font-semibold">Mantenelo bajo tu control</h3><p className="mt-2 text-sm leading-6 text-slate-600">La cápsula queda privada para su titular. Publicarla requiere consentimiento explícito y que el homenaje siga publicado.</p></article>
              </div>
              <div className="rounded-2xl border border-[#D9B88A]/60 bg-[#F7F1E7] p-6 sm:p-8">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div><p className="text-xs font-bold uppercase tracking-[.18em] text-[#805438]">Cómo contratar</p><h3 className="mt-2 font-display text-2xl font-semibold text-[#172B29]">La cápsula forma parte de tu plan Legado.</h3><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Elegí Legado en Planes y completá el pago. Cuando Mercado Pago confirme la operación, creá tu homenaje y encontrá «Cápsulas del tiempo» dentro de sus etapas de edición.</p></div>
                  <Link href="/checkout/legado" className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-full bg-[#172B29] px-6 py-3 text-sm font-bold text-white hover:bg-[#263A34]">Elegir Legado <ArrowRight className="ml-2" size={16}/></Link>
                </div>
              </div>
              <p className="text-center text-xs text-[#58645D]">El plan incluye hasta 10 cápsulas por homenaje. Actualmente se crean mensajes con título y texto; no se ofrecen adjuntos ni canales de entrega externos en este servicio.</p>
            </section>}

            {active === "planes" && <section>
              <div className="inmemori-section-intro"><p className="text-xs font-bold uppercase tracking-[.18em] text-[#805438]">Planes InMemori</p><h2 className="mt-2 font-display text-3xl font-semibold sm:text-4xl">Elegí cómo contar su historia.</h2><p className="mt-3 text-sm leading-6 text-slate-500">Podés comenzar con una vista previa gratuita. El pago se confirma mediante Mercado Pago.</p></div>
              {plans.length ? <div className="mt-8 grid items-stretch gap-4 lg:grid-cols-3">
                {plans.map((plan)=><article key={plan.slug} className={`flex flex-col rounded-2xl border bg-white p-6 shadow-sm ${plan.slug==="homenaje"?"border-[#D9B88A] ring-2 ring-amber-100":"border-slate-200"}`}>
                  <div className="flex items-center justify-between gap-2"><h3 className="font-display text-2xl font-semibold">{plan.name}</h3>{plan.slug==="homenaje"&&<span className="rounded-full bg-[#F1E7D8] px-2.5 py-1 text-[10px] font-bold text-[#85543B]">DESTACADO</span>}{plan.slug==="legado"&&<span className="rounded-full bg-[#E8E1D5] px-2.5 py-1 text-[10px] font-bold text-[#805438]">INCLUYE CÁPSULAS</span>}</div>
                  <p className="mt-5 text-3xl font-bold tracking-tight">{money(plan.priceArs)}</p><p className="mt-1 text-xs text-[#58645D]">ARS · precio vigente del catálogo</p><p className="mt-4 text-sm font-semibold text-slate-700">{plan.plaques} placa(s) 3D · hasta {plan.maxPhotos} fotografías</p>
                  <ul className="mt-5 flex-1 space-y-3 text-sm text-slate-600">{plan.features.map((feature)=><li key={feature} className="flex gap-2"><span className="font-bold text-[#805438]">✓</span>{feature}</li>)}</ul>
                  <Link href={`/checkout/${plan.slug}`} className="mt-7 inline-flex min-h-11 items-center justify-center rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white hover:bg-slate-700">Elegir plan <ArrowRight className="ml-2" size={15}/></Link>
                </article>)}
              </div> : <p role="status" className="mt-8 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-center text-sm text-amber-950">El catálogo de planes no está disponible en este momento. No mostramos precios desactualizados; intentá nuevamente más tarde.</p>}
              <p className="mt-5 text-center text-xs text-[#58645D]">La vista previa gratuita no activa un plan ni genera cargos.</p>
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

            <footer className="mt-10 flex flex-col gap-2 border-t border-slate-200 pt-5 text-xs text-[#58645D] sm:flex-row sm:items-center sm:justify-between"><span>© InMemori · Sus historias viven para siempre.</span><span>Homenajes digitales · Memorias que trascienden</span></footer>
          </div>
          <nav className="inmemori-public-bottom-nav" aria-label="Navegación rápida">
            {quickNavItems.map(({ id, label, icon: Icon }) => <button key={id} type="button" onClick={() => navigate(id)}
              aria-current={active === id ? "page" : undefined}>
              <Icon size={19} aria-hidden="true" />
              <span>{label}</span>
            </button>)}
          </nav>
        </div>
      </div>
    </main>
  );
}
