"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, QrCode, ScanLine, Smartphone } from "lucide-react";

type DemoStage = "plate" | "scanning" | "preview";

function MemorialScene() {
  return <svg viewBox="0 0 320 160" className="inmemori-demo-landscape" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="demo-sky" x2="0" y2="1"><stop stopColor="#384E53"/><stop offset=".58" stopColor="#AD8469"/><stop offset="1" stopColor="#F0D2A0"/></linearGradient>
      <linearGradient id="demo-hills" x2="1" y2="1"><stop stopColor="#536A5E"/><stop offset="1" stopColor="#253D36"/></linearGradient>
      <radialGradient id="demo-sun"><stop stopColor="#FFF0C7"/><stop offset="1" stopColor="#E8B879"/></radialGradient>
    </defs>
    <path fill="url(#demo-sky)" d="M0 0h320v160H0z"/>
    <circle cx="222" cy="53" r="25" fill="url(#demo-sun)"/>
    <path d="M0 102 38 68 70 85 118 48 160 83 201 68 263 97 320 73v87H0z" fill="#778278"/>
    <path d="M0 111c42-27 73-29 110-9s65 11 98-8 76-14 112 6v60H0z" fill="url(#demo-hills)"/>
    <path d="M0 133c48-25 92-17 134 1s85-25 124-22 52 10 62 15v33H0z" fill="#263D35"/>
    <path d="M125 160c34-13 52-21 76-34-13 12-24 24-39 34z" fill="#C8AA80" opacity=".8"/>
  </svg>;
}

export function QrScanDemo() {
  const [stage, setStage] = useState<DemoStage>("plate");

  useEffect(() => {
    if (stage !== "scanning") return;
    const timer = window.setTimeout(() => setStage("preview"), 1600);
    return () => window.clearTimeout(timer);
  }, [stage]);

  function toggleDemo() {
    if (stage === "preview") { setStage("plate"); return; }
    if (stage === "scanning") return;
    setStage(window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "preview" : "scanning");
  }

  return <div className="inmemori-qr-demo relative mx-auto w-full max-w-md">
    <div className="absolute -inset-8 rounded-[3rem] bg-gradient-to-br from-amber-200/45 to-slate-200/35 blur-2xl" aria-hidden="true"/>
    <div className="relative rounded-[2rem] border border-slate/10 bg-white p-5 shadow-2xl shadow-slate/15">
      {stage === "preview" ? <div className="inmemori-demo-preview">
        <div className="overflow-hidden rounded-[1.4rem] border border-[#D7CBB8] bg-[#FAF8F3]">
          <MemorialScene/>
          <div className="p-5">
            <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#805438]">Ejemplo de homenaje digital</p>
            <p className="mt-2 font-display text-2xl font-semibold text-[#23372E]">Una vida, muchas historias</p>
            <p className="mt-2 text-sm leading-6 text-[#45554D]">Un espacio para reunir fotografías, relatos y recuerdos.</p>
            <div className="mt-4 flex gap-2" aria-hidden="true">
              <span className="h-1.5 w-8 rounded-full bg-[#805438]"/>
              <span className="h-1.5 w-3 rounded-full bg-[#CFC7B9]"/>
              <span className="h-1.5 w-3 rounded-full bg-[#CFC7B9]"/>
            </div>
          </div>
        </div>
      </div> : <div className="memorial-plaque mx-auto max-w-[290px] rounded-[1.4rem] border border-white/70 bg-gradient-to-br from-[#e9e7e1] via-[#faf9f6] to-[#cbc9c2] p-4 shadow-[inset_0_2px_5px_rgba(255,255,255,.9),0_18px_30px_rgba(15,23,42,.22)]">
        <div className="rounded-[1rem] border border-slate-300/80 bg-[#f7f5ef] px-5 py-6 text-center shadow-inner">
          <p className="text-[10px] font-bold uppercase tracking-[.24em] text-slate-500">InMemori · placa conmemorativa</p>
          <p className="mt-3 font-display text-2xl font-semibold text-slate">Una vida, muchas historias</p>
          <div className="relative mx-auto mt-5 grid h-32 w-32 place-items-center overflow-hidden rounded-xl border border-slate-300 bg-white p-2 text-slate shadow-sm">
            <QrCode size={108} strokeWidth={1.45} aria-label="Ilustración de código QR"/>
            {stage === "scanning" && <span className="qr-scan-line" aria-hidden="true"/>}
          </div>
          <div className="mx-auto mt-5 h-px w-14 bg-gold"/>
          <p className="mt-3 text-[9px] font-semibold tracking-[.3em] text-slate-500">INMEMORI.AR</p>
        </div>
      </div>}
      <div className="mt-5 flex items-center gap-3 rounded-2xl bg-alabaster p-4" role="status" aria-live="polite">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-amber-50 text-[#805438]" aria-hidden="true">
          {stage === "preview" ? <CheckCircle2 size={21}/> : <Smartphone size={21}/>}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[#23372E]">{stage === "preview" ? "Homenaje abierto" : stage === "scanning" ? "Escaneando la placa…" : "Acercá tu teléfono a la placa"}</p>
          <p className="text-xs leading-5 text-[#45554D]">{stage === "preview" ? "Esta es una simulación visual del recorrido." : "Simulá cómo el QR abre un homenaje digital."}</p>
        </div>
      </div>
      <button type="button" onClick={toggleDemo} disabled={stage === "scanning"}
        className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#263A34] px-5 py-3 font-semibold text-white transition hover:bg-[#354D42] disabled:opacity-70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#805438]">
        {stage === "preview" ? <ArrowLeft size={18} aria-hidden="true"/> : <ScanLine size={18} aria-hidden="true"/>}
        {stage === "preview" ? "Volver a mostrar la placa" : stage === "scanning" ? "Escaneando…" : "Simular escaneo QR"}
      </button>
    </div>
  </div>;
}
