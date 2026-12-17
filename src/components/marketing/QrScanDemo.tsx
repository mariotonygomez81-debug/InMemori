"use client";

import { useState } from "react";
import { CheckCircle2, QrCode, ScanLine, Smartphone } from "lucide-react";

export function QrScanDemo() {
  const [scanned, setScanned] = useState(false);
  return (
    <div className="relative mx-auto w-full max-w-md">
      <div className="absolute -inset-8 rounded-[3rem] bg-gradient-to-br from-amber-200/45 to-slate-200/35 blur-2xl" aria-hidden="true" />
      <div className="relative rounded-[2rem] border border-slate/10 bg-white p-5 shadow-2xl shadow-slate/15">
        <div className="memorial-plaque mx-auto max-w-[290px] rounded-[1.4rem] border border-white/70 bg-gradient-to-br from-[#e9e7e1] via-[#faf9f6] to-[#cbc9c2] p-4 shadow-[inset_0_2px_5px_rgba(255,255,255,.9),0_18px_30px_rgba(15,23,42,.22)]">
          <div className="rounded-[1rem] border border-slate-300/80 bg-[#f7f5ef] px-5 py-6 text-center shadow-inner">
            <p className="text-[10px] font-bold uppercase tracking-[.24em] text-slate-500">InMemori · placa conmemorativa</p>
            <p className="mt-3 font-display text-2xl font-semibold text-slate">Una vida, muchas historias</p>
            <div className="relative mx-auto mt-5 grid h-32 w-32 place-items-center rounded-xl border border-slate-300 bg-white p-2 text-slate shadow-sm">
              <QrCode size={108} strokeWidth={1.45} aria-label="Ilustración de código QR" />
              {scanned && <span className="qr-scan-line" aria-hidden="true" />}
            </div>
            <div className="mx-auto mt-5 h-px w-14 bg-gold" />
            <p className="mt-3 text-[9px] font-semibold tracking-[.3em] text-slate-500">INMEMORI.AR</p>
          </div>
        </div>
        <div className="mt-6 flex items-center gap-3 rounded-2xl bg-alabaster p-4">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-amber-50 text-gold"><Smartphone size={21} /></span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Acercá tu teléfono a la placa</p>
            <p className="text-xs text-slate/60">La cámara reconoce el QR y abre el homenaje.</p>
          </div>
        </div>
        <button type="button" onClick={() => setScanned((value) => !value)} aria-pressed={scanned}
          className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-slate px-5 py-3 font-semibold text-white transition hover:bg-slate/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-gold">
          {scanned ? <CheckCircle2 size={18} /> : <ScanLine size={18} />}
          {scanned ? "Volver a mostrar la placa" : "Simular escaneo QR"}
        </button>
        {scanned && <div role="status" aria-live="polite" className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
          <p className="font-semibold">¡Homenaje abierto!</p>
          <p className="mt-1">La experiencia digital muestra su historia, fotografías y recuerdos. Esta es una simulación visual; todavía no abre un QR real.</p>
        </div>}
      </div>
    </div>
  );
}
