"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type MediaItem = {
  id: string;
  mime_type: string;
  byte_size: number;
  sha256: string;
  created_at: string;
  url: string;
  expires_in_seconds: number;
};

const ACCEPT = "image/jpeg,image/png,image/webp,video/mp4,video/webm,audio/mpeg,audio/mp4,audio/wav,audio/ogg,application/pdf";
const sizeLabel = (bytes: number) => bytes < 1024 * 1024
  ? `${Math.ceil(bytes / 1024)} KB`
  : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

export default function TimeCapsuleMedia({
  memorialId, capsuleId, disabled
}: { memorialId: string; capsuleId: string; disabled: boolean }) {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [deleting, setDeleting] = useState<string | null>(null);
  const refreshInFlight = useRef<Promise<boolean> | null>(null);

  const endpoint = `/api/memorials/${memorialId}/time-capsules/${capsuleId}/attachments`;
  const refresh = useCallback(async (): Promise<boolean> => {
    if (refreshInFlight.current) return refreshInFlight.current;
    const pending = (async () => {
      try {
        const response = await fetch(endpoint, { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "No se pudieron cargar los archivos.");
        setError("");
        setItems(Array.isArray(data.attachments) ? data.attachments : []);
        return true;
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "No se pudieron cargar los archivos.");
        return false;
      }
    })();
    refreshInFlight.current = pending;
    try {
      return await pending;
    } finally {
      if (refreshInFlight.current === pending) refreshInFlight.current = null;
    }
  }, [endpoint]);

  useEffect(() => { void refresh(); }, [refresh]);

  // Signed Storage URLs are short-lived. Renew the earliest expiry before it
  // lapses and refresh again when a suspended tab becomes visible.
  useEffect(() => {
    if (items.length === 0) return;
    const nextExpiry = Math.min(...items.map(item => Math.max(1, item.expires_in_seconds)));
    let timeout: number | undefined;
    let disposed = false;
    const schedule = (delaySeconds: number) => {
      timeout = window.setTimeout(async () => {
        const renewed = await refresh();
        if (!disposed && !renewed) schedule(5);
      }, Math.max(1, delaySeconds) * 1000);
    };
    schedule(Math.max(5, nextExpiry - 10));
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      if (timeout !== undefined) window.clearTimeout(timeout);
      void refresh().then(renewed => {
        if (!disposed && !renewed) schedule(5);
      });
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      disposed = true;
      if (timeout !== undefined) window.clearTimeout(timeout);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [items, refresh]);

  async function remove(item: MediaItem) {
    if (disabled || deleting) return;
    if (!window.confirm("¿Eliminar definitivamente este archivo de la cápsula?")) return;
    setError("");
    setStatus("");
    setDeleting(item.id);
    try {
      const response = await fetch(endpoint, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attachmentId: item.id }),
        cache: "no-store"
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo eliminar el archivo.");
      setItems(current => current.filter(entry => entry.id !== item.id));
      setStatus("Archivo eliminado de la cápsula.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo eliminar el archivo.");
      await refresh();
    } finally {
      setDeleting(null);
    }
  }

  async function upload(file?: File) {
    if (!file) return;
    setError("");
    setStatus("");
    if (file.size < 1 || file.size > 100 * 1024 * 1024) {
      setError("Cada archivo debe pesar como máximo 100 MB.");
      return;
    }
    if (!ACCEPT.split(",").includes(file.type)) {
      setError("Formato no admitido. Elegí una imagen, vídeo, audio o PDF compatible.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
        cache: "no-store"
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo adjuntar el archivo.");
      setStatus("Archivo agregado a la cápsula.");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo adjuntar el archivo.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="mt-4 rounded-xl border border-dashed border-amber-200 bg-amber-50/40 p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h6 className="text-sm font-semibold text-slate-800">Recuerdos multimedia</h6>
        <p className="mt-1 text-xs text-slate-500">Fotos, vídeos, audios y documentos PDF · hasta 100 MB por archivo.</p>
      </div>
      <label className={`cursor-pointer rounded-full border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-amber-900 ${disabled || busy ? "pointer-events-none opacity-50" : ""}`}>
        {busy ? "Cargando…" : "Adjuntar archivo"}
        <input className="sr-only" type="file" accept={ACCEPT} disabled={disabled || busy}
          onChange={event => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; void upload(file); }}/>
      </label>
    </div>
    {error && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
    {status && <p role="status" className="mt-2 text-xs text-emerald-800">{status}</p>}
    {items.length > 0 && <ul className="mt-3 grid gap-3 sm:grid-cols-2">
      {items.map(item => <li key={item.id} className="min-w-0 rounded-lg border border-slate-200 bg-white p-2">
        {item.mime_type.startsWith("image/") && <img src={item.url} alt="Recuerdo de la cápsula" className="max-h-56 w-full rounded-md object-contain"/>}
        {item.mime_type.startsWith("video/") && <video controls preload="none" className="max-h-56 w-full rounded-md" src={item.url}>Tu navegador no puede reproducir este vídeo.</video>}
        {item.mime_type.startsWith("audio/") && <audio controls preload="none" className="w-full" src={item.url}>Tu navegador no puede reproducir este audio.</audio>}
        {item.mime_type === "application/pdf" && <a href={item.url} target="_blank" rel="noreferrer" className="block rounded-md bg-slate-50 p-4 text-sm font-semibold text-slate-800 underline">Abrir documento PDF</a>}
        <div className="mt-2 flex items-center justify-between gap-2"><p className="min-w-0 truncate text-[11px] text-slate-500">{item.mime_type} · {sizeLabel(item.byte_size)}</p><button type="button" disabled={disabled || busy || deleting !== null} onClick={() => void remove(item)} className="shrink-0 rounded-full border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 disabled:opacity-50">{deleting === item.id ? "Eliminando…" : "Eliminar"}</button></div>
      </li>)}
    </ul>}
    {items.length === 0 && <p className="mt-3 text-xs text-slate-500">Todavía no agregaste archivos a esta cápsula.</p>}
  </div>;
}
