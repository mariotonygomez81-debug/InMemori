import Link from "next/link";
import { ArrowRight, Camera, Heart, PawPrint, ShieldCheck, Sparkles } from "lucide-react";
import { InMemoriLogo } from "@/components/brand/InMemoriLogo";

type Universe = "pets" | "living";

const content = {
  pets: {
    eyebrow: "El universo de las mascotas",
    title: "Sus huellas también cuentan una historia.",
    intro: "Compañeros de aventuras, siestas, juegos y cariño. Creá un espacio para reunir sus fotos, anécdotas y esos pequeños gestos que los hacen únicos.",
    label: "Historias de mascotas",
    icon: PawPrint,
    accent: "#D5A85E",
    panelTitle: "Una vida llena de pequeñas grandes aventuras.",
    panelCopy: "Cada paseo, cada mirada, cada momento compartido merece su lugar.",
    points: ["Fotos y momentos cotidianos", "Anécdotas y personalidad", "Un espacio privado antes de compartir"],
    cta: "Crear la historia de mi mascota"
  },
  living: {
    eyebrow: "Historias que siguen creciendo",
    title: "Tu historia no espera al mañana.",
    intro: "Guardá hoy las voces, los viajes, los aprendizajes y los momentos que te hacen ser quien sos. Una historia viva puede escribirse capítulo a capítulo.",
    label: "Historias en vida",
    icon: Heart,
    accent: "#C9784B",
    panelTitle: "Lo extraordinario también vive en lo cotidiano.",
    panelCopy: "Un álbum de instantes, personas y experiencias que forman tu camino.",
    points: ["Recuerdos y capítulos personales", "Fotografías y relatos", "Control sobre cuándo compartir"],
    cta: "Comenzar mi historia"
  }
} satisfies Record<Universe, {
  eyebrow:string; title:string; intro:string; label:string; icon:typeof Heart;
  accent:string; panelTitle:string; panelCopy:string; points:string[]; cta:string
}>;

export function StoryUniversePage({ universe }: { universe: Universe }) {
  const item = content[universe];
  const Icon = item.icon;
  return <main className="min-h-screen bg-[#F7F2E9] text-[#17232B]">
    <header className="border-b border-[#17232B]/10 bg-[#FAF9F6]/95">
      <div className="mx-auto flex min-h-[78px] max-w-7xl items-center justify-between gap-3 px-5 sm:px-8">
        <Link href="/" aria-label="InMemori, inicio"><InMemoriLogo /></Link>
        <nav className="flex items-center gap-2 sm:gap-4" aria-label="Acceso de cuenta">
          <Link href={`/login?next=${encodeURIComponent(`/dashboard?universe=${universe}`)}`} className="rounded-full px-3 py-3 text-sm font-bold text-[#17232B] hover:bg-[#17232B]/5">Ingresar</Link>
          <Link href={`/register?next=${encodeURIComponent(`/dashboard?universe=${universe}`)}`} className="rounded-full bg-[#17232B] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#31434A]">Crear cuenta</Link>
        </nav>
      </div>
    </header>

    <section className="relative isolate overflow-hidden bg-[#17232B] text-[#FAF9F6]">
      <div aria-hidden="true" className="pointer-events-none absolute -right-40 -top-48 h-[42rem] w-[42rem] rounded-full border border-white/10"/>
      <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-24 h-[30rem] w-[30rem] rounded-full border border-white/10"/>
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-[1.08fr_.92fr] lg:py-24">
        <div className="relative z-10">
          <p className="inline-flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[.25em] text-[#E8C58B]"><Sparkles size={14}/>{item.eyebrow}</p>
          <h1 className="mt-7 max-w-3xl font-display text-5xl font-medium leading-[.98] tracking-[-.055em] sm:text-7xl">{item.title}</h1>
          <p className="mt-7 max-w-xl text-base leading-8 text-[#E3E2DC] sm:text-lg">{item.intro}</p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <Link href={`/register?next=${encodeURIComponent(`/dashboard?universe=${universe}`)}`} className="inline-flex min-h-14 items-center justify-center gap-3 rounded-full bg-[#D97706] px-7 py-4 text-sm font-extrabold text-white shadow-xl transition hover:-translate-y-0.5 hover:bg-[#E58A1C]">{item.cta}<ArrowRight size={17}/></Link>
            <Link href="/" className="inline-flex min-h-14 items-center justify-center rounded-full border border-white/25 px-7 py-4 text-sm font-bold text-white hover:bg-white/5">Explorar InMemori</Link>
          </div>
          <div className="mt-9 flex flex-wrap gap-x-6 gap-y-3 border-t border-white/15 pt-6 text-xs font-semibold text-[#D6D9D5]">
            <span className="inline-flex items-center gap-2"><ShieldCheck size={15} className="text-[#E8C58B]"/> Privado desde el inicio</span>
            <span className="inline-flex items-center gap-2"><Camera size={15} className="text-[#E8C58B]"/> Fotos y relatos</span>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-[520px]">
          <div className="absolute -inset-5 rounded-[3rem] border border-[#E8C58B]/20"/>
          <div className="relative overflow-hidden rounded-[2.5rem] bg-[#E9E0D2] p-3 shadow-[0_35px_100px_-35px_rgba(0,0,0,.8)] sm:p-5">
            <div className="relative flex min-h-[440px] flex-col justify-between overflow-hidden rounded-[2rem] bg-[radial-gradient(circle_at_72%_18%,#F8D99C_0,transparent_36%),linear-gradient(145deg,#E7D8C1,#FAF6EE_60%,#D8C8B2)] p-6 text-[#17232B] sm:min-h-[500px] sm:p-9">
              <div className="flex items-center justify-between text-[9px] font-extrabold uppercase tracking-[.22em] text-[#796C5B]"><span>InMemori · {item.label}</span><span>01 / 03</span></div>
              <div className="relative mx-auto mt-8 grid h-48 w-48 place-items-center rounded-full border border-[#A66B4B]/25 bg-white/45 shadow-[0_25px_65px_-35px_rgba(23,35,43,.45)] sm:h-56 sm:w-56">
                <div className="absolute inset-4 rounded-full border border-[#A66B4B]/20"/>
                <div className="grid h-28 w-28 place-items-center rounded-[2rem] bg-[#17232B] text-[#E8C58B] shadow-2xl sm:h-32 sm:w-32"><Icon size={62} strokeWidth={1.15}/></div>
              </div>
              <div className="relative mt-9 rounded-[1.7rem] border border-[#17232B]/10 bg-white/75 p-5 shadow-xl backdrop-blur">
                <p className="text-[9px] font-extrabold uppercase tracking-[.22em] text-[#A66B4B]">{item.label}</p>
                <h2 className="mt-3 font-display text-3xl font-semibold leading-tight">{item.panelTitle}</h2>
                <p className="mt-3 text-sm leading-6 text-[#5E686C]">{item.panelCopy}</p>
                <div className="mt-5 flex items-center justify-between border-t border-[#17232B]/10 pt-4"><span className="text-[9px] font-extrabold uppercase tracking-[.2em] text-[#827767]">Historias que trascienden</span><span className="grid h-9 w-9 place-items-center rounded-full bg-[#17232B] text-[#E8C58B]"><Heart size={16}/></span></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section className="mx-auto grid max-w-7xl gap-12 px-5 py-16 sm:px-8 lg:grid-cols-[.75fr_1.25fr] lg:py-24">
      <div><p className="text-[10px] font-extrabold uppercase tracking-[.24em] text-[#A66B4B]">Un espacio hecho para recordar</p><h2 className="mt-5 font-display text-4xl leading-tight tracking-[-.04em] sm:text-5xl">La historia completa está en los detalles.</h2></div>
      <div className="divide-y divide-[#17232B]/15 border-y border-[#17232B]/15">
        {item.points.map((point,index)=><div key={point} className="flex items-center gap-5 py-6"><span className="font-display text-3xl italic text-[#C9784B]">0{index+1}</span><p className="text-base font-semibold text-[#35434A] sm:text-lg">{point}</p></div>)}
      </div>
    </section>

    <section className="bg-[#EAE3D7] px-5 py-16 sm:px-8 lg:py-20">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
        <div className="max-w-2xl"><p className="text-[10px] font-extrabold uppercase tracking-[.24em] text-[#A66B4B]">Empezá cuando quieras</p><h2 className="mt-4 font-display text-4xl leading-tight tracking-[-.04em] sm:text-5xl">Tu espacio. Tus recuerdos. Tu historia.</h2><p className="mt-4 text-base leading-7 text-[#59636A]">Podés comenzar con un borrador privado y decidir más adelante si querés compartirlo.</p></div>
        <Link href={`/register?next=${encodeURIComponent(`/dashboard?universe=${universe}`)}`} className="inline-flex min-h-14 shrink-0 items-center gap-3 rounded-full bg-[#17232B] px-7 py-4 text-sm font-extrabold text-white transition hover:bg-[#30434B]">{item.cta}<ArrowRight size={17}/></Link>
      </div>
    </section>
    <footer className="bg-[#101820] px-5 py-8 text-white sm:px-8"><div className="mx-auto flex max-w-7xl flex-col gap-5 sm:flex-row sm:items-center sm:justify-between"><InMemoriLogo variant="inverted"/><div className="flex gap-5 text-sm font-semibold text-white/75"><Link href={`/login?next=${encodeURIComponent(`/dashboard?universe=${universe}`)}`}>Ingresar</Link><Link href={`/register?next=${encodeURIComponent(`/dashboard?universe=${universe}`)}`}>Crear cuenta</Link><Link href="/">Inicio</Link></div></div></footer>
  </main>;
}
