"use client";

import { ChangeEvent, useCallback, useEffect, useState } from "react";
import Image from "next/image";

type Photo = { id: string; sort_order: number; created_at: string; mime_type: string | null; byte_size: number | null; url: string | null };
type GalleryState = { photos: Photo[]; limit: number; count: number; remaining: number; plan: string };

export function PaidMemorialPhotoGallery({ memorialId }: { memorialId: string }) {
  const [gallery, setGallery] = useState<GalleryState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    const response = await fetch(`/api/memorials/${memorialId}/photos`, { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "No se pudo cargar la galería.");
    setGallery(result as GalleryState);
  }, [memorialId]);

  useEffect(() => { refresh().catch(e => setError(e instanceof Error ? e.message : "Error al cargar la galería.")); }, [refresh]);

  async function upload(event: ChangeEvent<HTMLInputElement>, replaceMediaId?: string) {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const body = new FormData(); body.set("file", file);
      if (replaceMediaId) body.set("replaceMediaId", replaceMediaId);
      const response = await fetch(`/api/memorials/${memorialId}/photos`, { method: "POST", body });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "No se pudo cargar la fotografía.");
      setMessage(result.message || "Fotografía guardada."); await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo cargar la fotografía."); }
    finally { setBusy(false); event.target.value = ""; }
  }

  async function reorder(index: number, direction: -1 | 1) {
    if (!gallery) return;
    const next = [...gallery.photos]; const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/memorials/${memorialId}/photos`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ photoIds: next.map(photo => photo.id) }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "No se pudo ordenar la galería.");
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo ordenar la galería."); }
    finally { setBusy(false); }
  }

  async function remove(mediaId: string) {
    if (!window.confirm("¿Eliminar esta fotografía de la galería?")) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(`/api/memorials/${memorialId}/photos`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mediaId }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "No se pudo eliminar la fotografía.");
      setMessage("Fotografía eliminada."); await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo eliminar la fotografía."); }
    finally { setBusy(false); }
  }

  return <section className="mt-8 border-t border-slate/10 pt-7" aria-labelledby="paid-gallery-title">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-[#D97706]">Paso 2 · Recuerdos</p><h2 id="paid-gallery-title" className="mt-1 font-display text-2xl font-semibold">Galería fotográfica</h2><p className="mt-1 text-sm text-slate-600">Tus fotografías se guardan en almacenamiento privado.</p></div>
      {gallery && <p className="text-sm font-semibold text-slate-700">{gallery.count} de {gallery.limit} fotos · {gallery.remaining} disponibles</p>}
    </div>
    <label className="mt-5 inline-flex cursor-pointer items-center rounded-full bg-[#0F172A] px-5 py-3 text-sm font-semibold text-white hover:bg-slate-700">
      {busy ? "Procesando..." : "Agregar fotografía"}
      <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy || !gallery || gallery.remaining <= 0} onChange={event => upload(event)} />
    </label>
    {gallery && gallery.remaining <= 0 && <p className="mt-2 text-xs text-slate-500">Alcanzaste el cupo de tu plan. Podés reemplazar una fotografía existente.</p>}
    {message && <p role="status" className="mt-3 text-sm text-emerald-700">{message}</p>}{error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
      {gallery?.photos.map((photo,index) => <article key={photo.id} className="overflow-hidden rounded-xl border border-slate/10 bg-white">
        {photo.url ? <Image src={photo.url} width={480} height={480} unoptimized alt={`Fotografía ${index+1} del homenaje`} className="aspect-square w-full object-cover" /> : <div className="flex aspect-square items-center justify-center bg-slate-100 text-xs text-slate-500">Vista no disponible</div>}
        <div className="flex flex-wrap items-center justify-between gap-1 p-2"><div className="flex gap-1">
          <button type="button" disabled={busy || index===0} onClick={() => reorder(index,-1)} className="rounded border px-2 py-1 text-xs disabled:opacity-30" aria-label="Mover antes">↑</button>
          <button type="button" disabled={busy || index===gallery.photos.length-1} onClick={() => reorder(index,1)} className="rounded border px-2 py-1 text-xs disabled:opacity-30" aria-label="Mover después">↓</button>
        </div><button type="button" disabled={busy} onClick={() => remove(photo.id)} className="text-xs font-semibold text-red-700">Eliminar</button></div>
        <label className="block cursor-pointer border-t border-slate/10 px-3 py-2 text-center text-xs font-semibold text-slate-700">Reemplazar
          <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={event => upload(event,photo.id)} />
        </label>
      </article>)}
    </div>
    <p className="mt-4 text-xs leading-5 text-slate-500">JPG, PNG o WebP · máximo 5 MB por foto. El límite de 3 fotos de la vista previa gratuita permanece intacto.</p>
  </section>;
}
