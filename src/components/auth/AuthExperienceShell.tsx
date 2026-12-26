import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, Heart, LockKeyhole, ShieldCheck } from "lucide-react";
import { InMemoriLogo } from "@/components/brand/InMemoriLogo";

export function AuthExperienceShell({ children }: { children: ReactNode }) {
  return <main className="inmemori-auth-shell min-h-screen bg-[#FAF9F6] px-4 py-5 text-[#172A2B] sm:px-6 sm:py-8">
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 lg:min-h-[calc(100vh-4rem)] lg:flex-row lg:items-stretch lg:gap-8">
      <aside className="inmemori-auth-story relative hidden min-h-[620px] flex-1 flex-col justify-between overflow-hidden rounded-[32px] bg-[#172A2B] p-10 text-white lg:flex xl:p-14">
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-20 h-80 w-80 rounded-full bg-amber-500/20 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-white/5 blur-3xl" />
        <div className="relative">
          <Link href="/" aria-label="Volver al inicio de InMemori"><InMemoriLogo variant="inverted" /></Link>
          <p className="mt-20 text-xs font-bold uppercase tracking-[.2em] text-amber-300">Memorias que trascienden</p>
          <h2 className="mt-5 max-w-xl font-display text-5xl font-semibold leading-[1.12]">Las historias importantes merecen un lugar para permanecer.</h2>
          <p className="mt-6 max-w-lg text-base leading-8 text-white/65">Creá, cuidá y compartí recuerdos con una experiencia pensada para acompañar a las familias.</p>
        </div>
        <div className="relative grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4"><Heart className="text-amber-300" size={20} aria-hidden="true" /><p className="mt-3 text-sm font-semibold">Tus historias, a tu ritmo</p><p className="mt-1 text-xs leading-5 text-white/55">Guardá borradores privados y decidí cuándo compartirlos.</p></div>
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4"><LockKeyhole className="text-amber-300" size={20} aria-hidden="true" /><p className="mt-3 text-sm font-semibold">Acceso protegido</p><p className="mt-1 text-xs leading-5 text-white/55">Tu cuenta y tus contenidos se gestionan con permisos.</p></div>
        </div>
        <p className="relative mt-8 text-xs text-white/35">© InMemori · Sus historias viven para siempre.</p>
      </aside>
      <section className="inmemori-auth-main flex min-w-0 flex-1 flex-col items-center justify-center gap-5 py-3 lg:py-8">
        <div className="flex w-full max-w-md items-center justify-between lg:hidden"><Link href="/" aria-label="Volver al inicio de InMemori"><InMemoriLogo /></Link><span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-emerald-800"><ShieldCheck size={13} aria-hidden="true" /> Acceso protegido</span></div>
        {children}
        <Link href="/" className="inline-flex min-h-10 items-center gap-2 px-3 text-sm font-medium text-slate-500 transition hover:text-amber-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"><ArrowLeft size={15} aria-hidden="true" /> Volver al sitio de InMemori</Link>
      </section>
    </div>
  </main>;
}
