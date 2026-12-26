"use client";

import Link from "next/link";
import { ArrowDown, ArrowRight, BookHeart, Camera, Heart, Leaf, LockKeyhole, PawPrint, QrCode, Sparkles, Users, Volume2, Menu, X, LayoutDashboard } from "lucide-react";
import { useState } from "react";
import { InMemoriLogo } from "@/components/brand/InMemoriLogo";
import { FreePreviewForm } from "@/components/memorials/FreePreviewForm";
import { ReferralCapture } from "@/components/marketing/ReferralCapture";

const stories = [
  { icon: Heart, number: "01", title: "Personas", href: undefined, copy: "Una vida entera merece ser contada: sus comienzos, pasiones, logros y momentos cotidianos." },
  { icon: PawPrint, number: "02", title: "Mascotas", href: "/mascotas", copy: "Porque también dejan huellas imborrables. Guardá sus fotos, aventuras y esa personalidad única." },
  { icon: Leaf, number: "03", title: "Historias en vida", href: "/historias-en-vida", copy: "Empezá hoy. Conservá recuerdos, voces y capítulos mientras todavía se siguen escribiendo." },
  { icon: Users, number: "04", title: "Legado familiar", href: undefined, copy: "Un lugar para reunir generaciones, relatos, fotografías y vínculos que forman una familia." },
];

export function LifeFirstLanding() {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <main className="min-h-screen overflow-hidden bg-[#FAF9F6] text-[#17212B]">
      <ReferralCapture />
      <header className="sticky top-0 z-40 border-b border-[#17212B]/10 bg-[#FAF9F6]/95 backdrop-blur-xl">
        <div className="mx-auto flex min-h-[82px] max-w-[1440px] items-center justify-between gap-4 px-5 sm:px-8 lg:px-12">
          <Link href="/" aria-label="InMemori, inicio"><InMemoriLogo /></Link>
          <nav className="hidden items-center gap-7 lg:flex" aria-label="Navegación principal">
            <a href="#universo" className="text-sm font-semibold text-[#46515A] transition hover:text-[#D97706]">Nuestro universo</a>
            <a href="#experiencia" className="text-sm font-semibold text-[#46515A] transition hover:text-[#D97706]">Cómo funciona</a>
            <a href="#recuerdos" className="text-sm font-semibold text-[#46515A] transition hover:text-[#D97706]">Lo que podés guardar</a>
          </nav>
          <div className="flex items-center gap-2 sm:gap-3">
            <Link href="/dashboard" aria-label="Mi espacio" className="hidden items-center gap-2 rounded-full border border-[#17212B]/15 px-4 py-3 text-sm font-bold text-[#17212B] transition hover:border-[#D97706] md:inline-flex"><LayoutDashboard size={16}/> Mi espacio</Link>
            <Link href="/login" className="hidden rounded-full px-4 py-3 text-sm font-bold text-[#17212B] transition hover:bg-[#17212B]/5 sm:inline-flex">Ingresar</Link>
            <Link href="/register" className="hidden rounded-full border border-[#17212B]/20 px-4 py-3 text-sm font-bold text-[#17212B] transition hover:border-[#D97706] hover:text-[#A65318] sm:inline-flex">Crear cuenta</Link>
            <a href="#crear" className="hidden min-h-11 items-center gap-2 rounded-full bg-[#D97706] px-5 py-3 text-sm font-bold text-white shadow-[0_8px_24px_-12px_rgba(217,119,6,.75)] transition hover:-translate-y-0.5 hover:bg-[#B85F05] sm:inline-flex">Comenzar <ArrowRight size={16}/></a>
            <button type="button" aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)} className="grid h-11 w-11 place-items-center rounded-full border border-[#17212B]/15 text-[#17212B] sm:hidden">{menuOpen ? <X size={21}/> : <Menu size={21}/>}</button>
          </div>
        </div>
        <div className="border-t border-[#17212B]/[.08] bg-white/70 px-4 py-2.5 sm:hidden">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 text-xs font-bold text-[#34414A]">
            <a href="#universo" onClick={() => setMenuOpen(false)}>Universos</a><a href="#experiencia" onClick={() => setMenuOpen(false)}>Experiencia</a><a href="#recuerdos" onClick={() => setMenuOpen(false)}>Recuerdos</a>
          </div>
          {menuOpen && <div className="mx-auto grid max-w-5xl gap-2 border-t border-[#17212B]/10 py-4">
            <Link href="/dashboard" className="flex items-center gap-3 rounded-xl bg-[#17212B] px-4 py-3 font-bold text-white"><LayoutDashboard size={17}/> Mi espacio</Link>
            <Link href="/login" className="rounded-xl border border-[#17212B]/10 px-4 py-3 font-bold">Ingresar a mi cuenta</Link>
            <Link href="/register" className="rounded-xl border border-[#17212B]/10 px-4 py-3 font-bold">Crear una cuenta</Link>
            <a href="#crear" onClick={() => setMenuOpen(false)} className="rounded-xl bg-[#D97706] px-4 py-3 font-bold text-white">Crear vista previa gratuita</a>
          </div>}
        </div>
      </header>

      <section className="relative isolate overflow-hidden bg-[#17212B] text-[#FAF9F6]">
        <div aria-hidden="true" className="pointer-events-none absolute -right-48 -top-44 -z-10 h-[42rem] w-[42rem] rounded-full border border-[#D97706]/25"/>
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-20 -z-10 h-[30rem] w-[30rem] rounded-full border border-[#D97706]/20"/>
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-52 left-[22%] -z-10 h-[34rem] w-[34rem] rounded-full bg-[#D97706]/10 blur-3xl"/>
        <div className="mx-auto grid min-h-[690px] max-w-[1440px] items-center gap-10 px-5 py-16 sm:px-8 lg:grid-cols-[1.02fr_.98fr] lg:px-12 lg:py-20">
          <div className="relative z-10 max-w-2xl">
            <div className="inline-flex items-center gap-3 rounded-full border border-[#D97706]/35 bg-white/[.04] px-4 py-2 text-[10px] font-extrabold uppercase tracking-[.22em] text-[#F3C47C] sm:text-xs"><Sparkles size={14}/> Celebrar la vida. Guardar lo que importa.</div>
            <h1 className="mt-8 font-display text-[3.3rem] font-medium leading-[.99] tracking-[-.055em] sm:text-7xl xl:text-[5.8rem]">Cada vida deja <span className="italic text-[#F2B85E]">una huella.</span></h1>
            <p className="mt-7 max-w-xl text-base leading-8 text-[#E0E3E2] sm:text-xl sm:leading-9">InMemori es el lugar donde las historias se encuentran: las que estás viviendo, las de quienes amás y las que querés mantener cerca para siempre.</p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <a href="#crear" className="inline-flex min-h-14 items-center justify-center gap-3 rounded-full bg-[#D97706] px-7 py-4 text-sm font-extrabold text-white shadow-[0_16px_40px_-18px_rgba(217,119,6,.8)] transition hover:-translate-y-1 hover:bg-[#EA8B1A]">Crear mi espacio <ArrowRight size={17}/></a>
              <a href="#universo" className="inline-flex min-h-14 items-center justify-center gap-3 rounded-full border border-white/25 px-7 py-4 text-sm font-bold text-white transition hover:border-[#F2B85E] hover:bg-white/5">Descubrir InMemori <ArrowDown size={16}/></a>
            </div>
            <div className="mt-10 flex flex-wrap gap-x-7 gap-y-3 border-t border-white/15 pt-6 text-xs font-semibold text-[#C7D0D0]">
              <span className="inline-flex items-center gap-2"><LockKeyhole size={15} className="text-[#F2B85E]"/> Privado desde el inicio</span>
              <span className="inline-flex items-center gap-2"><PawPrint size={15} className="text-[#F2B85E]"/> Personas y mascotas</span>
              <span className="inline-flex items-center gap-2"><QrCode size={15} className="text-[#F2B85E]"/> Recuerdos que se comparten</span>
            </div>
          </div>
          <div className="relative mx-auto w-full max-w-[590px]">
            <div className="absolute -inset-5 rounded-[3rem] border border-[#F2B85E]/20"/>
            <div className="relative overflow-hidden rounded-[2.5rem] bg-[#F0E8D9] p-3 shadow-[0_35px_100px_-35px_rgba(0,0,0,.75)] sm:p-5">
              <div className="relative min-h-[490px] overflow-hidden rounded-[2rem] bg-[radial-gradient(circle_at_70%_20%,#F8D99C_0,transparent_36%),linear-gradient(145deg,#E8D9C3,#F8F3E9_58%,#D9C9B1)] p-6 text-[#17212B] sm:min-h-[540px] sm:p-8">
                <div className="flex items-center justify-between text-[9px] font-extrabold uppercase tracking-[.22em] text-[#786C5C]"><span>Un universo de historias</span><span>INMEMORI · 01</span></div>
                <div className="absolute -right-12 top-16 h-56 w-56 rounded-full border border-[#A66B4B]/25"/>
                <div className="absolute -right-1 top-28 h-40 w-40 rounded-full border border-[#A66B4B]/25"/>
                <div className="relative mt-10 flex items-center gap-4">
                  <div className="grid h-16 w-16 place-items-center rounded-[1.35rem] bg-[#17212B] text-[#F2B85E] shadow-xl"><BookHeart size={34} strokeWidth={1.4}/></div>
                  <div><p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-[#8B6845]">Tu historia merece un lugar</p><p className="mt-1 font-display text-2xl font-semibold">Una vida, mil momentos.</p></div>
                </div>
                <div className="relative mt-9 grid grid-cols-[1fr_.78fr] gap-3">
                  <div className="flex min-h-[235px] flex-col justify-between rounded-[1.6rem] bg-[#C9784B] p-5 text-white shadow-xl">
                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white/20"><Heart size={22}/></div>
                    <div><p className="font-display text-3xl leading-tight">Lo vivido<br/>nos conecta.</p><p className="mt-3 text-[10px] font-semibold uppercase tracking-[.18em] text-white/80">Personas · familias</p></div>
                  </div>
                  <div className="flex min-h-[235px] flex-col justify-between rounded-[1.6rem] bg-[#D9B96D] p-4 text-[#17212B] shadow-xl">
                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white/40"><PawPrint size={23}/></div>
                    <div><p className="font-display text-2xl leading-tight">Pequeñas patas.<br/>Grandes huellas.</p><p className="mt-3 text-[9px] font-bold uppercase tracking-[.14em]">Mascotas</p></div>
                  </div>
                </div>
                <div className="relative mt-4 flex items-center justify-between rounded-2xl border border-[#17212B]/10 bg-white/65 p-4 backdrop-blur">
                  <div className="flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-[#17212B] text-[#F2B85E]"><QrCode size={22}/></div><div><p className="text-xs font-extrabold">Un recuerdo, siempre cerca</p><p className="mt-1 text-[10px] text-[#746D63]">Tu espacio. Tus recuerdos. Tu historia.</p></div></div>
                  <ArrowRight size={18}/>
                </div>
                <div aria-hidden="true" className="absolute -bottom-20 -left-12 h-48 w-48 rounded-full bg-[#C9784B]/20 blur-3xl"/>
              </div>
            </div>
            <div className="absolute -bottom-7 -left-4 hidden items-center gap-3 rounded-2xl border border-[#17212B]/10 bg-[#FAF9F6] px-5 py-4 text-[#17212B] shadow-2xl sm:flex"><div className="grid h-10 w-10 place-items-center rounded-full bg-[#F5E5C7] text-[#A65318]"><Volume2 size={19}/></div><div><p className="text-xs font-extrabold">Voces, fotos y momentos</p><p className="mt-1 text-[10px] text-[#6A7478]">Una historia que se siente.</p></div></div>
          </div>
        </div>
      </section>

      <section id="universo" className="scroll-mt-32 mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
        <div className="grid gap-8 lg:grid-cols-[.8fr_1.2fr] lg:items-end">
          <div><p className="text-[11px] font-extrabold uppercase tracking-[.25em] text-[#B76523]">Un lugar para cada historia</p><h2 className="mt-5 max-w-xl font-display text-4xl leading-[1.05] tracking-[-.04em] sm:text-6xl">La vida no es una sola historia.</h2></div>
          <p className="max-w-2xl text-base leading-8 text-[#59636A] sm:text-lg">Hay historias que recién empiezan, otras que siguen creciendo y otras que queremos abrazar cada vez que volvemos a ellas. Todas merecen un espacio propio.</p>
        </div>
        <div className="mt-14 grid gap-px overflow-hidden rounded-[2rem] border border-[#17212B]/10 bg-[#17212B]/10 sm:grid-cols-2 xl:grid-cols-4">
          {stories.map(({icon:Icon,number,title,copy,href})=><article key={number} className="group min-h-[285px] bg-[#FAF9F6] p-7 transition duration-300 hover:bg-[#F4E8D7] sm:p-8">
            <div className="flex items-center justify-between"><span className="font-display text-3xl italic text-[#C9784B]">{number}</span><Icon size={26} strokeWidth={1.5} className="text-[#A65318] transition group-hover:-translate-y-1"/></div>
            <h3 className="mt-12 font-display text-2xl font-semibold">{title}</h3><p className="mt-3 text-sm leading-7 text-[#647078]">{copy}</p>{href && <Link href={href} className="mt-5 inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-[.16em] text-[#A65318]">Explorar este universo <ArrowRight size={14}/></Link>}
          </article>)}
        </div>
      </section>

      <section id="experiencia" className="scroll-mt-32 bg-[#EAE3D7]">
        <div className="mx-auto grid max-w-[1440px] gap-12 px-5 py-20 sm:px-8 lg:grid-cols-2 lg:items-center lg:px-12 lg:py-24">
          <div><p className="text-[11px] font-extrabold uppercase tracking-[.25em] text-[#A65318]">Tecnología al servicio de la memoria</p><h2 className="mt-5 font-display text-4xl leading-tight tracking-[-.04em] sm:text-5xl">Un espacio que crece con vos.</h2><p className="mt-5 max-w-xl text-base leading-8 text-[#59636A]">Guardá fotografías, relatos y momentos en un entorno cuidado. Cuando quieras compartir una historia, un enlace o un código QR puede acercarla a quienes más querés.</p>
            <div className="mt-8 space-y-5">
              <div className="flex gap-4"><span className="font-display text-2xl italic text-[#B76523]">01</span><div><h3 className="font-bold">Creá a tu manera</h3><p className="mt-1 text-sm leading-6 text-[#647078]">Empezá con una vista previa gratuita y completala a tu ritmo.</p></div></div>
              <div className="flex gap-4"><span className="font-display text-2xl italic text-[#B76523]">02</span><div><h3 className="font-bold">Reuní lo importante</h3><p className="mt-1 text-sm leading-6 text-[#647078]">Fotos, biografía, mensajes y recuerdos en un solo lugar.</p></div></div>
              <div className="flex gap-4"><span className="font-display text-2xl italic text-[#B76523]">03</span><div><h3 className="font-bold">Elegí cómo compartir</h3><p className="mt-1 text-sm leading-6 text-[#647078]">Mantené tu espacio privado o compartilo cuando estés listo.</p></div></div>
            </div>
          </div>
          <div className="relative overflow-hidden rounded-[2rem] bg-[#17212B] p-8 text-white shadow-2xl sm:p-12">
            <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full border border-[#D97706]/30"/>
            <div className="relative"><div className="grid h-16 w-16 place-items-center rounded-2xl bg-[#D97706] text-white"><QrCode size={32}/></div><p className="mt-10 text-[10px] font-extrabold uppercase tracking-[.25em] text-[#F2B85E]">Un puente entre lo físico y lo digital</p><h3 className="mt-4 font-display text-4xl leading-tight">Un pequeño gesto. Un mundo de recuerdos.</h3><p className="mt-5 text-sm leading-7 text-[#D6DDDE]">El QR puede acompañar una placa, un marco, un objeto querido o un recuerdo familiar. La historia siempre está en el centro.</p><a href="#crear" className="mt-8 inline-flex items-center gap-3 rounded-full bg-[#F2B85E] px-6 py-3 text-sm font-extrabold text-[#17212B]">Crear una vista previa <ArrowRight size={16}/></a></div>
          </div>
        </div>
      </section>

      <section id="recuerdos" className="scroll-mt-32 mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-12 lg:py-24">
        <div className="max-w-2xl"><p className="text-[11px] font-extrabold uppercase tracking-[.25em] text-[#B76523]">Lo que importa, reunido</p><h2 className="mt-4 font-display text-4xl leading-tight sm:text-5xl">No guardes solo fechas. Guardá la vida.</h2><p className="mt-4 text-base leading-8 text-[#59636A]">Una colección de momentos puede convertirse en un legado compartido.</p></div>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {[{icon:Camera,title:"Fotografías y videos",copy:"Imágenes de todos los días, celebraciones y momentos que merecen volver."},{icon:BookHeart,title:"Historias y biografías",copy:"Relatos, anécdotas, hitos y palabras que ayudan a contar quiénes somos."},{icon:Users,title:"Familia y comunidad",copy:"Un espacio para conectar generaciones y reunir recuerdos compartidos."}].map(({icon:Icon,title,copy})=><article key={title} className="border-t-2 border-[#D97706] py-6"><Icon size={24} className="text-[#A65318]"/><h3 className="mt-5 font-display text-2xl">{title}</h3><p className="mt-2 text-sm leading-7 text-[#647078]">{copy}</p></article>)}
        </div>
      </section>

      <section id="crear" className="scroll-mt-24 bg-[#17212B] px-5 py-20 text-[#FAF9F6] sm:px-8 lg:px-12 lg:py-24">
        <div className="mx-auto grid max-w-[1240px] gap-12 lg:grid-cols-[.8fr_1.2fr] lg:items-start">
          <div className="pt-3"><p className="text-[11px] font-extrabold uppercase tracking-[.25em] text-[#F2B85E]">Tu historia empieza acá</p><h2 className="mt-5 font-display text-4xl leading-tight sm:text-5xl">Dale un lugar a eso que no querés perder.</h2><p className="mt-5 text-base leading-8 text-[#D6DDDE]">Empezá gratis, sin tarjeta y sin apuro. Tu borrador es privado desde el inicio.</p><div className="mt-8 flex items-center gap-3 text-sm font-semibold text-[#F2B85E]"><LockKeyhole size={17}/> Tus recuerdos son tuyos.</div></div>
          <div className="rounded-[2rem] bg-[#FAF9F6] p-3 text-[#17212B] shadow-2xl sm:p-5"><FreePreviewForm /></div>
        </div>
      </section>

      <footer className="bg-[#101820] px-5 py-10 text-[#E8E5DE] sm:px-8 lg:px-12">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-7 sm:flex-row sm:items-center sm:justify-between">
          <div><InMemoriLogo variant="inverted"/><p className="mt-3 text-xs text-white/55">Celebrar la vida. Conservar las historias.</p></div>
          <div className="flex flex-wrap gap-x-6 gap-y-3 text-sm font-semibold text-white/75"><Link href="/login" className="hover:text-[#F2B85E]">Ingresar</Link><Link href="/register" className="hover:text-[#F2B85E]">Crear cuenta</Link><a href="#universo" className="hover:text-[#F2B85E]">Nuestro universo</a></div>
          <p className="text-xs text-white/40">© InMemori · Sus historias viven para siempre.</p>
        </div>
      </footer>
    </main>
  );
}
