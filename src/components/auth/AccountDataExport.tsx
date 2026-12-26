"use client";

import { useState } from "react";

export function AccountDataExport() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function download() {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/account/export", { method: "GET", cache: "no-store", credentials: "same-origin" });
      if (!response.ok) {
        let detail = "No se pudo preparar la descarga. Intentá nuevamente.";
        try {
          const body = await response.json();
          if (typeof body.error === "string") detail = body.error;
        } catch { /* Keep the safe fallback message. */ }
        throw new Error(detail);
      }
      const blob = await response.blob();
      if (!blob.size || !blob.type.includes("application/json")) throw new Error("La exportación recibida no es válida. Volvé a intentarlo.");
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `inmemori-mis-datos-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage("La descarga de tus datos comenzó. El archivo incluye datos estructurados y metadatos de tus archivos multimedia.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo descargar la exportación.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-6 rounded-2xl border border-[#17232B]/10 bg-[#F7F3EB] p-4 sm:p-5" aria-labelledby="account-export-title">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="max-w-2xl">
          <h3 id="account-export-title" className="font-semibold text-[#17232B]">Una copia de tus datos</h3>
          <p className="mt-1 text-xs leading-5 text-slate-600">Descargá un archivo JSON con tu perfil, historias, pedidos, cápsulas, vínculos familiares, soporte e información de tus archivos. No incluye los archivos originales de fotos, audio o video.</p>
        </div>
        <button type="button" onClick={() => void download()} disabled={busy}
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-[#17232B] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#263B47] disabled:cursor-not-allowed disabled:opacity-60">
          {busy ? "Preparando copia…" : "Descargar mis datos"}
        </button>
      </div>
      {message && <p className="mt-3 text-sm text-emerald-800" role="status">{message}</p>}
      {error && <p className="mt-3 text-sm text-red-700" role="alert">{error}</p>}
    </section>
  );
}
