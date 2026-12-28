"use client";

import { useState } from "react";
import { copyMemorialLink, shareMemorialLink } from "@/lib/memorial-share";

export default function MemorialShareActions({ title, shareLabel = "homenaje" }: { title: string; shareLabel?: "homenaje" | "historia" }) {
  const [status, setStatus] = useState("");
  const [manualCopy, setManualCopy] = useState(false);
  const [busy, setBusy] = useState(false);

  const url = typeof window === "undefined" ? "" : window.location.href;

  async function share() {
    if (!url || busy) return;
    setBusy(true);
    setStatus("");
    try {
      const result = await shareMemorialLink(url, title, navigator, shareLabel);
      if (result === "shared") setStatus("El menú para compartir se abrió correctamente.");
      if (result === "copied") setStatus("Enlace copiado. Ya podés compartirlo.");
      if (result === "cancelled") setStatus("No se compartió el enlace.");
      if (result === "manual") {
        setManualCopy(true);
        setStatus("Tu navegador no permite copiar automáticamente. Seleccioná el enlace para copiarlo.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!url || busy) return;
    setBusy(true);
    setStatus("");
    try {
      const copied = await copyMemorialLink(url, navigator);
      if (copied) {
        setManualCopy(false);
        setStatus("Enlace copiado. Ya podés compartirlo.");
      } else {
        setManualCopy(true);
        setStatus("No pudimos copiarlo automáticamente. Seleccioná el enlace para copiarlo.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-7 flex flex-col items-center gap-3" aria-label={shareLabel === "homenaje" ? "Compartir homenaje" : "Compartir historia"}>
      <div className="flex w-full flex-col justify-center gap-2 sm:w-auto sm:flex-row">
        <button type="button" onClick={() => void share()} disabled={busy}
          className="min-h-11 rounded-full bg-[#0F172A] px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-wait disabled:opacity-60">
          {busy ? "Preparando enlace…" : shareLabel === "homenaje" ? "Compartir homenaje" : "Compartir historia"}
        </button>
        <button type="button" onClick={() => void copy()} disabled={busy}
          className="min-h-11 rounded-full border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition hover:border-amber-500 disabled:cursor-wait disabled:opacity-60">
          Copiar enlace
        </button>
      </div>
      {manualCopy && <input aria-label={shareLabel === "homenaje" ? "Enlace público del homenaje" : "Enlace público de la historia"} readOnly value={url}
        onFocus={event => event.currentTarget.select()}
        className="w-full max-w-md rounded-lg border border-slate-300 bg-white px-3 py-2 text-center text-xs text-slate-600" />}
      {status && <p role="status" aria-live="polite" className="max-w-md text-center text-xs leading-5 text-slate-600">{status}</p>}
    </div>
  );
}
