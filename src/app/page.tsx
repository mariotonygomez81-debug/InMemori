import Link from "next/link";
import { ArrowRight, Heart, MapPin, QrCode, ShieldCheck, Sparkles } from "lucide-react";
import { InMemoriLogo } from "@/components/brand/InMemoriLogo";
import { FreePreviewForm } from "@/components/memorials/FreePreviewForm";

const plans = [
  { name: "Esencial", price: "$35.000", detail: "Placa 3D, hasta 15 fotos y biografía asistida por IA." },
  { name: "Homenaje", price: "$50.000", detail: "Placa 3D, video conmemorativo y ubicación GPS." },
  { name: "Legado", price: "$70.000", detail: "Dos placas, voz, árbol familiar y cápsula del tiempo." }
];

export default function HomePage() {
  return (
    <main className="min-h-screen overflow-hidden">
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
        <InMemoriLogo />
        <nav className="hidden items-center gap-7 text-sm font-medium md:flex" aria-label="Navegación principal">
          <a href="#como-funciona" className="hover:text-gold">Cómo funciona</a>
          <a href="#planes" className="hover:text-gold">Planes</a>
          <a href="#aliados" className="hover:text-gold">Aliados</a>
        </nav>
        <a href="#vista-previa" className="rounded-full bg-gold px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-amber-700">
          Crear Vista Previa Gratis
        </a>
      </header>

      <section className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 pb-20 pt-12 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:pb-28 lg:pt-20">
        <div className="relative z-10">
          <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-gold/30 bg-white/70 px-4 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-amber-800">
            <Sparkles size={14} /> Homenajes digitales que perduran
          </p>
          <h1 className="max-w-3xl font-display text-5xl font-semibold leading-[1.08] tracking-tight sm:text-6xl lg:text-7xl">
            Sus historias <span className="text-gold">viven</span> para siempre.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-slate/70">
            Un espacio para recordar, compartir y mantener cerca las historias que forman parte de una familia.
          </p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <a href="#vista-previa" className="inline-flex items-center justify-center gap-2 rounded-full bg-slate px-6 py-3.5 font-semibold text-white transition hover:bg-slate/90">Crear Vista Previa Gratis <ArrowRight size={18} /></a>
            <a href="#como-funciona" className="rounded-full border border-slate/20 px-6 py-3.5 text-center font-semibold hover:border-gold hover:text-amber-800">
              Conocer InMemori
            </a>
          </div>
          <p className="mt-4 text-xs text-slate/55">Probá el diseño de tu homenaje sin registrarte, sin tarjeta y sin compromiso.</p>
        </div>

        <div className="relative mx-auto w-full max-w-md">
          <div className="absolute -inset-8 rounded-[3rem] bg-gradient-to-br from-amber-200/40 to-slate-200/30 blur-2xl" />
          <div className="relative rounded-[2rem] border border-slate/10 bg-white p-5 shadow-2xl shadow-slate/10">
            <div className="rounded-[1.5rem] bg-slate p-7 text-center text-alabaster">
              <div className="mx-auto mb-5 grid h-32 w-32 place-items-center rounded-2xl border border-white/20 bg-white/5">
                <QrCode size={94} strokeWidth={1.15} className="text-alabaster" />
              </div>
              <p className="font-display text-3xl">Una vida. Muchas historias.</p>
              <p className="mt-2 text-sm text-white/65">Escaneá, recordá y volvé a sentir.</p>
              <div className="mx-auto mt-6 h-px w-16 bg-gold" />
              <p className="mt-5 text-xs tracking-[0.2em] text-white/60">INMEMORI</p>
            </div>
            <div className="flex items-center gap-3 px-2 py-5">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-amber-50 text-gold"><Heart size={19} /></span>
              <div><p className="font-semibold">Un homenaje que trasciende</p><p className="text-xs text-slate/55">Memoria, historia y conexión familiar.</p></div>
            </div>
          </div>
        </div>
      </section>

      <section id="vista-previa" className="mx-auto max-w-3xl scroll-mt-8 px-5 py-16 sm:px-8"><FreePreviewForm /></section>

      <section id="como-funciona" className="border-y border-slate/10 bg-white/70 py-16">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold">Una experiencia cercana</p>
            <h2 className="mt-3 font-display text-3xl font-semibold sm:text-4xl">La memoria merece un lugar para permanecer.</h2>
          </div>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {[
              { icon: QrCode, title: "Una placa, muchas historias", body: "Un código QR conecta el homenaje físico con un espacio digital dedicado." },
              { icon: MapPin, title: "Encontrar el lugar", body: "La ubicación de la parcela puede orientar a familiares y visitantes." },
              { icon: ShieldCheck, title: "Recuerdos protegidos", body: "Diseñamos el acceso y la privacidad para cuidar cada historia compartida." }
            ].map(({ icon: Icon, title, body }) => (
              <article key={title} className="rounded-2xl border border-slate/10 bg-alabaster p-6">
                <Icon className="text-gold" size={25} />
                <h3 className="mt-5 font-display text-xl font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate/65">{body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="planes" className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
        <div className="text-center">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold">Planes InMemori</p>
          <h2 className="mt-3 font-display text-3xl font-semibold sm:text-4xl">Elegí cómo contar su historia</h2>
          <p className="mt-3 text-sm text-slate/60">Valores de referencia indicados en el blueprint v6.</p>
        </div>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {plans.map((plan) => (
            <article key={plan.name} className="rounded-2xl border border-slate/10 bg-white p-7 shadow-sm">
              <h3 className="font-display text-2xl font-semibold">{plan.name}</h3>
              <p className="mt-4 text-4xl font-semibold tracking-tight">{plan.price}</p>
              <p className="mt-4 min-h-14 text-sm leading-6 text-slate/65">{plan.detail}</p>
              <a href="#como-funciona" className="mt-7 inline-flex items-center gap-2 font-semibold text-amber-800">Conocer la experiencia <ArrowRight size={16} /></a>
            </article>
          ))}
        </div>
      </section>

      <section id="aliados" className="bg-slate px-5 py-16 text-alabaster sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-8 md:flex-row md:items-center">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold">Red de aliados</p>
            <h2 className="mt-3 font-display text-3xl font-semibold">Un nuevo servicio para marmolerías y funerarias.</h2>
            <p className="mt-3 text-sm leading-6 text-white/65">Un portal B2B permitirá acompañar a las familias y gestionar referidos y pedidos desde el mismo lugar.</p>
          </div>
          <a href="#como-funciona" className="inline-flex shrink-0 items-center justify-center rounded-full border border-white/30 px-6 py-3 font-semibold hover:border-gold hover:text-gold">Conocer InMemori</a>
        </div>
      </section>

      <footer className="mx-auto flex max-w-7xl flex-col gap-2 px-5 py-8 text-xs text-slate/55 sm:px-8 md:flex-row md:items-center md:justify-between">
        <InMemoriLogo />
        <p>Homenajes Digitales • Memorias que Trascienden</p>
      </footer>
    </main>
  );
}
