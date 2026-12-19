import Link from "next/link";
import { ArrowRight, Heart, MapPin, ShieldCheck, Sparkles, QrCode, Handshake, PackageCheck, WifiOff } from "lucide-react";
import { InMemoriLogo } from "@/components/brand/InMemoriLogo";
import { FreePreviewForm } from "@/components/memorials/FreePreviewForm";
import { QrScanDemo } from "@/components/marketing/QrScanDemo";
import { ReferralCapture } from "@/components/marketing/ReferralCapture";
import { commercialPlans } from "@/lib/commercial";

const money = (amount: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(amount);

export default function HomePage() {
  return (
    <main className="min-h-screen overflow-hidden">
      <ReferralCapture />
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
        <InMemoriLogo />
        <nav className="hidden items-center gap-7 text-sm font-medium md:flex" aria-label="Navegación principal">
          <a href="#como-funciona" className="hover:text-gold">Cómo funciona</a>
          <a href="#planes" className="hover:text-gold">Planes</a>
          <a href="#aliados" className="hover:text-gold">Aliados</a>
        </nav>
        <a href="#vista-previa" className="rounded-full bg-gold px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-amber-700">Crear Vista Previa Gratis</a>
      </header>

      <section className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 pb-20 pt-12 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:pb-28 lg:pt-20">
        <div className="relative z-10">
          <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-gold/30 bg-white/70 px-4 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-amber-800">
            <Sparkles size={14} /> Homenajes digitales · Memorias que trascienden
          </p>
          <h1 className="max-w-3xl font-display text-5xl font-semibold leading-[1.08] tracking-tight sm:text-6xl lg:text-7xl">
            Sus historias <span className="text-gold">viven</span> para siempre.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-slate/70">Un espacio para recordar, compartir y mantener cerca las historias que forman parte de una familia.</p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <a href="#vista-previa" className="inline-flex items-center justify-center gap-2 rounded-full bg-slate px-6 py-3.5 font-semibold text-white transition hover:bg-slate/90">Crear Vista Previa Gratis <ArrowRight size={18} /></a>
            <a href="#como-funciona" className="rounded-full border border-slate/20 px-6 py-3.5 text-center font-semibold hover:border-gold hover:text-amber-800">Conocer InMemori</a>
          </div>
          <p className="mt-4 text-xs text-slate/55">Probá el diseño de tu homenaje sin registrarte, sin tarjeta y sin compromiso.</p>
          <div className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-slate/65">
            <span className="inline-flex items-center gap-2"><ShieldCheck size={15} className="text-gold" /> Fotos privadas</span>
            <span className="inline-flex items-center gap-2"><PackageCheck size={15} className="text-gold" /> Placa física 3D</span>
            <span className="inline-flex items-center gap-2"><WifiOff size={15} className="text-gold" /> Modo sin conexión planificado</span>
          </div>
        </div>
        <QrScanDemo />
      </section>

      <section id="vista-previa" className="mx-auto max-w-3xl scroll-mt-8 px-5 py-16 sm:px-8">
        <div className="mb-8 text-center"><p className="text-xs font-bold uppercase tracking-[.18em] text-gold">Empezá hoy</p><h2 className="mt-3 font-display text-3xl font-semibold">Creá el primer borrador de su homenaje</h2><p className="mt-3 text-sm text-slate/60">No necesitás registrarte. Podés conservarlo en tu cuenta después.</p></div>
        <FreePreviewForm />
      </section>

      <section id="como-funciona" className="border-y border-slate/10 bg-white/70 py-16">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="max-w-2xl"><p className="text-xs font-bold uppercase tracking-[.18em] text-gold">Una experiencia cercana</p><h2 className="mt-3 font-display text-3xl font-semibold sm:text-4xl">La memoria merece un lugar para permanecer.</h2></div>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {[
              { icon: QrCode, title: "Una placa, muchas historias", body: "Un código QR conecta el homenaje físico con un espacio digital dedicado." },
              { icon: MapPin, title: "Encontrar el lugar", body: "La ubicación GPS de la parcela puede orientar a familiares y visitantes." },
              { icon: ShieldCheck, title: "Recuerdos protegidos", body: "El acceso y la privacidad se diseñan para cuidar cada historia compartida." }
            ].map(({ icon: Icon, title, body }) => <article key={title} className="rounded-2xl border border-slate/10 bg-alabaster p-6"><Icon className="text-gold" size={25} /><h3 className="mt-5 font-display text-xl font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-slate/65">{body}</p></article>)}
          </div>
        </div>
      </section>

      <section id="planes" className="mx-auto max-w-7xl scroll-mt-8 px-5 py-20 sm:px-8">
        <div className="text-center"><p className="text-xs font-bold uppercase tracking-[.18em] text-gold">Planes InMemori</p><h2 className="mt-3 font-display text-3xl font-semibold sm:text-4xl">Elegí cómo contar su historia</h2><p className="mt-3 text-sm text-slate/60">Elegí un plan para iniciar la contratación segura. El pago se confirma mediante Mercado Pago.</p></div>
        <div className="mt-10 grid items-stretch gap-5 md:grid-cols-3">
          {commercialPlans.map((plan) => <article key={plan.slug} className={`flex flex-col rounded-2xl border bg-white p-7 shadow-sm ${plan.slug === "homenaje" ? "border-gold/60 shadow-lg shadow-amber-900/5" : "border-slate/10"}`}>
            <div className="flex items-center justify-between gap-3"><h3 className="font-display text-2xl font-semibold">{plan.name}</h3>{plan.slug === "homenaje" && <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">Más elegido</span>}</div>
            <p className="mt-4 text-4xl font-semibold tracking-tight">{money(plan.priceArs)}</p><p className="mt-1 text-xs text-slate/50">ARS · precio de referencia</p>
            <p className="mt-4 text-sm font-medium text-slate/75">{plan.plaques} placa(s) 3D · hasta {plan.maxPhotos} fotografías</p>
            <ul className="mt-5 flex-1 space-y-3 text-sm leading-6 text-slate/70">{plan.features.map((feature) => <li key={feature} className="flex gap-2"><span aria-hidden="true" className="font-bold text-gold">✓</span><span>{feature}</span></li>)}</ul>
            <Link href={`/checkout/${plan.slug}`} className="mt-7 inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-slate px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-gold">Contratar plan <ArrowRight size={16} /></Link>
          </article>)}
        </div>
        <p className="mt-6 text-center text-xs leading-5 text-slate/50">La vista previa gratuita no activa un plan ni genera cargos. Los límites de fotos de cada paquete se aplican al homenaje contratado.</p>
      </section>

      <section id="aliados" className="bg-slate px-5 py-20 text-alabaster sm:px-8">
        <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[1fr_0.9fr] lg:items-center">
          <div className="max-w-2xl"><p className="text-xs font-bold uppercase tracking-[.18em] text-gold">Programa de aliados · B2B</p><h2 className="mt-3 font-display text-3xl font-semibold sm:text-4xl">Una nueva forma de acompañar a las familias.</h2><p className="mt-4 text-base leading-7 text-white/70">Marmolerías y funerarias pueden sumar homenajes digitales a sus servicios, acercar la tecnología QR a cada familia y recibir atribución por las ventas que generen con su código de aliado.</p>
            <a href="#vista-previa" className="mt-7 inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-gold px-6 py-3 font-semibold text-white hover:bg-amber-700">Preparar un homenaje para una familia <ArrowRight size={17} /></a>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <article className="rounded-2xl border border-white/15 bg-white/5 p-6"><Handshake className="text-gold" size={26} /><h3 className="mt-4 font-display text-xl font-semibold">Marmolerías</h3><p className="mt-2 text-sm leading-6 text-white/65">Incorporá placas 3D personalizadas y un QR que conecta con el homenaje digital.</p></article>
            <article className="rounded-2xl border border-white/15 bg-white/5 p-6"><Heart className="text-gold" size={26} /><h3 className="mt-4 font-display text-xl font-semibold">Funerarias</h3><p className="mt-2 text-sm leading-6 text-white/65">Ofrecé a las familias un espacio para conservar historias, fotos y recuerdos.</p></article>
            <article className="rounded-2xl border border-white/15 bg-white/5 p-6 sm:col-span-2"><p className="text-xs font-bold uppercase tracking-[.15em] text-gold">Atribución transparente</p><p className="mt-2 text-sm leading-6 text-white/70">El código de aliado se valida en el servidor. La tasa de comisión configurada para cada cuenta determina el importe estimado; no se registra una venta ni se liquida dinero en esta etapa.</p></article>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-14 sm:px-8"><div className="grid gap-5 rounded-3xl border border-slate/10 bg-white p-7 sm:grid-cols-3 sm:p-9">
        <div><h2 className="font-display text-xl font-semibold">Materiales preparados para exterior</h2><p className="mt-2 text-sm leading-6 text-slate/60">Placas pensadas para fabricación 3D en ASA/PETG resistente a radiación UV.</p></div>
        <div><h3 className="font-semibold">Fijación confiable</h3><p className="mt-2 text-sm leading-6 text-slate/60">El blueprint contempla adhesivo 3M VHB y una instalación cuidada.</p></div>
        <div><h3 className="font-semibold">Experiencia digital</h3><p className="mt-2 text-sm leading-6 text-slate/60">QR de baja densidad, ubicación GPS y lectura offline planificada para el homenaje.</p></div>
      </div></section>

      <footer className="mx-auto flex max-w-7xl flex-col gap-2 px-5 py-8 text-xs text-slate/55 sm:px-8 md:flex-row md:items-center md:justify-between"><InMemoriLogo /><p>HOMENAJES DIGITALES • MEMORIAS QUE TRASCIENDEN</p><p>Sus historias viven para siempre.</p></footer>
    </main>
  );
}
