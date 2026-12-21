"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Downloads = { stl: string; svg: string; expiresInSeconds: number };
type Props = { memorialId: string };

export function OwnerQrPlatePanel({ memorialId }: Props) {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [downloads, setDownloads] = useState<Downloads | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const request = useRef(0);

  const refresh = useCallback(async (generate = false) => {
    const id = ++request.current;
    setBusy(generate);
    setLoading(!generate);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/memorials/${memorialId}/qr-plate`, {
        method: generate ? "POST" : "GET",
        cache: "no-store"
      });
      const result = await response.json();
      if (id !== request.current) return;
      if (!response.ok) throw new Error(result.error || "No se pudo consultar la placa.");
      if (result.generated && result.downloads?.stl && result.downloads?.svg) {
        setDownloads(result.downloads as Downloads);
        setMessage("La placa está lista. Los enlaces privados vencen en 60 segundos.");
      } else {
        setDownloads(null);
        if (generate) throw new Error("La generación no devolvió archivos descargables.");
      }
    } catch (cause) {
      if (id !== request.current) return;
      setDownloads(null);
      setError(cause instanceof Error ? cause.message : "No se pudo preparar la placa.");
    } finally {
      if (id === request.current) { setLoading(false); setBusy(false); }
    }
  }, [memorialId]);

  useEffect(() => {
    void refresh(false);
    return () => { request.current += 1; };
  }, [refresh]);

  useEffect(() => {
    if (!downloads) return;
    const timeout = window.setTimeout(() => {
      setDownloads(null);
      setMessage("Los enlaces privados vencieron. Renoválos para descargar los archivos.");
    }, downloads.expiresInSeconds * 1000);
    return () => window.clearTimeout(timeout);
  }, [downloads]);

  return (
    <section className="mt-4 rounded-xl border border-slate-200 bg-[#FAF9F6] p-3 sm:p-4" aria-labelledby={`qr-plate-${memorialId}`}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h4 id={`qr-plate-${memorialId}`} className="text-sm font-semibold">Tu placa QR 3D</h4>
          <p className="mt-1 text-xs leading-5 text-slate-600">Archivos de fabricación STL y SVG, disponibles solo para el titular mediante enlaces privados temporales.</p>
        </div>
        <button type="button" onClick={() => void refresh(true)} disabled={busy || loading}
          className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl bg-[#0F172A] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {busy ? "Preparando…" : downloads ? "Renovar descargas" : "Generar mi placa"}
        </button>
      </div>
      {loading && <p role="status" className="mt-3 text-xs text-slate-500">Consultando archivos de fabricación…</p>}
      {message && downloads && <div className="mt-3 flex flex-wrap items-center gap-3" role="status">
        <a href={downloads.stl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 underline">Descargar STL</a>
        <a href={downloads.svg} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 underline">Descargar SVG</a>
        <span className="text-xs text-slate-500">Enlaces válidos por 60 segundos.</span>
      </div>}
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    </section>
  );
}
