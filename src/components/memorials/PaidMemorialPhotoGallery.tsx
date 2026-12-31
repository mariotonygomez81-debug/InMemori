"use client";

import { ChangeEvent, useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";

type Photo = { id: string; sort_order: number; created_at: string; mime_type: string | null; byte_size: number | null; url: string | null };
type GalleryState = { photos: Photo[]; limit: number; count: number; remaining: number; plan: string; published: boolean };
type RestoredPreview = { photoId: string; blob: Blob; url: string; mimeType: string };

function isGalleryState(value: unknown): value is GalleryState {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<GalleryState>;
  return Array.isArray(candidate.photos) &&
    candidate.photos.every((photo: unknown) => {
      if (!photo || typeof photo !== "object") return false;
      const item = photo as Partial<Photo>;
      return typeof item.id === "string" && typeof item.url === "string" && item.url.length > 0 &&
        typeof item.sort_order === "number" && Number.isFinite(item.sort_order);
    }) &&
    typeof candidate.limit === "number" && Number.isFinite(candidate.limit) &&
    typeof candidate.count === "number" && candidate.count === candidate.photos.length &&
    typeof candidate.remaining === "number" && Number.isFinite(candidate.remaining) &&
    typeof candidate.plan === "string" && typeof candidate.published === "boolean";
}

export function PaidMemorialPhotoGallery({ memorialId, published = false }: { memorialId: string; published?: boolean }) {
  const galleryRequestId = useRef(0);
  const galleryContextId = useRef(0);
  const [gallery, setGallery] = useState<GalleryState | null>(null);
  const [busy, setBusy] = useState(false);
  const [restoringPhotoId, setRestoringPhotoId] = useState<string | null>(null);
  const [restorationConsent, setRestorationConsent] = useState(false);
  const [restoredPreview, setRestoredPreview] = useState<RestoredPreview | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const readOnly = published || gallery?.published === true;

  const refresh = useCallback(async () => {
    const requestId = ++galleryRequestId.current;
    const response = await fetch("/api/memorials/" + memorialId + "/photos", { cache: "no-store" });
    const result: unknown = await response.json();
    if (requestId !== galleryRequestId.current) return;
    if (!response.ok) {
      // Preserve verified photos during transient failures, but clear private media on denied or missing access.
      if ([401, 403, 404].includes(response.status)) setGallery(null);
      const message = result && typeof result === "object" && "error" in result && typeof result.error === "string"
        ? result.error : "No se pudo cargar la galería.";
      throw new Error(message);
    }
    if (!isGalleryState(result)) throw new Error("La respuesta de la galería está incompleta. Volvé a intentar.");
    if (requestId === galleryRequestId.current) setGallery(result);
  }, [memorialId]);

  useEffect(() => {
    const contextId = ++galleryContextId.current;
    galleryRequestId.current += 1;
    setGallery(null);
    setBusy(false);
    setRestoringPhotoId(null);
    setRestorationConsent(false);
    setRestoredPreview(null);
    setError("");
    setMessage("");
    void refresh().catch(e => {
      if (contextId === galleryContextId.current) {
        setError(e instanceof Error ? e.message : "Error al cargar la galería.");
      }
    });
    return () => {
      if (galleryContextId.current === contextId) galleryContextId.current += 1;
      galleryRequestId.current += 1;
    };
  }, [refresh]);
  useEffect(() => () => {
    if (restoredPreview) URL.revokeObjectURL(restoredPreview.url);
  }, [restoredPreview]);

  async function refreshAfterConfirmedMutation(successMessage: string, refreshErrorMessage: string, contextId: number) {
    if (contextId !== galleryContextId.current) return;
    setMessage(successMessage);
    try {
      await refresh();
    } catch (e) {
      if (contextId !== galleryContextId.current) return;
      const detail = e instanceof Error ? e.message : "No se pudo actualizar la lectura.";
      setError(refreshErrorMessage + " " + detail);
    }
  }

  async function uploadFile(file: File, replaceMediaId?: string) {
    const contextId = galleryContextId.current;
    const targetMemorialId = memorialId;
    setBusy(true); setError(""); setMessage("");
    try {
      const body = new FormData(); body.set("file", file);
      if (replaceMediaId) body.set("replaceMediaId", replaceMediaId);
      const response = await fetch("/api/memorials/" + targetMemorialId + "/photos", { method: "POST", body });
      const result = await response.json();
      if (contextId !== galleryContextId.current) return;
      if (!response.ok) throw new Error(result.error || "No se pudo cargar la fotografía.");
      if (replaceMediaId && restoredPreview?.photoId === replaceMediaId) setRestoredPreview(null);
      await refreshAfterConfirmedMutation(
        result.message || (replaceMediaId ? "Fotografía reemplazada. La original quedó en la cola de limpieza segura." : "Fotografía guardada."),
        "La fotografía se guardó, pero no se pudo actualizar la galería.",
        contextId
      );
    } catch (e) {
      if (contextId === galleryContextId.current) setError(e instanceof Error ? e.message : "No se pudo cargar la fotografía.");
    } finally {
      if (contextId === galleryContextId.current) setBusy(false);
    }
  }

  async function upload(event: ChangeEvent<HTMLInputElement>, replaceMediaId?: string) {
    const file = event.target.files?.[0];
    if (!file) return;
    await uploadFile(file, replaceMediaId);
    event.target.value = "";
  }

  async function restore(photo: Photo) {
    if (!restorationConsent) {
      setError("Confirmá el consentimiento antes de enviar la fotografía al servicio de IA.");
      return;
    }
    const contextId = galleryContextId.current;
    const targetMemorialId = memorialId;
    setRestoringPhotoId(photo.id); setError(""); setMessage("");
    try {
      const response = await fetch("/api/ai/restore-photo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memorialId: targetMemorialId, mediaId: photo.id, consent: true })
      });
      if (contextId !== galleryContextId.current) return;
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error || "No se pudo restaurar la fotografía.");
      }
      const blob = await response.blob();
      if (contextId !== galleryContextId.current) return;
      if (!blob.size || blob.size > 5 * 1024 * 1024) throw new Error("La imagen restaurada supera el tamaño permitido.");
      const url = URL.createObjectURL(blob);
      setRestoredPreview({ photoId: photo.id, blob, url, mimeType: blob.type });
      setMessage("Vista restaurada lista. La fotografía original todavía no fue modificada.");
    } catch (e) {
      if (contextId === galleryContextId.current) setError(e instanceof Error ? e.message : "No se pudo restaurar la fotografía.");
    } finally {
      if (contextId === galleryContextId.current) setRestoringPhotoId(null);
    }
  }

  async function saveRestored(photoId: string) {
    if (!restoredPreview || restoredPreview.photoId !== photoId) return;
    const extension = restoredPreview.mimeType === "image/jpeg" ? "jpg" :
      restoredPreview.mimeType === "image/png" ? "png" : "webp";
    const file = new File([restoredPreview.blob], "inmemori-restaurada." + extension, { type: restoredPreview.mimeType });
    await uploadFile(file, photoId);
  }

  async function reorder(index: number, direction: -1 | 1) {
    if (!gallery) return;
    const contextId = galleryContextId.current;
    const targetMemorialId = memorialId;
    const next = [...gallery.photos]; const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/memorials/" + targetMemorialId + "/photos", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ photoIds: next.map(photo => photo.id) }) });
      const result = await response.json();
      if (contextId !== galleryContextId.current) return;
      if (!response.ok) throw new Error(result.error || "No se pudo ordenar la galería.");
      await refreshAfterConfirmedMutation("Orden de fotografías guardado.", "El orden se guardó, pero no se pudo actualizar la galería.", contextId);
    } catch (e) {
      if (contextId === galleryContextId.current) setError(e instanceof Error ? e.message : "No se pudo ordenar la galería.");
    } finally {
      if (contextId === galleryContextId.current) setBusy(false);
    }
  }

  async function remove(mediaId: string) {
    if (!window.confirm("¿Eliminar esta fotografía de la galería?")) return;
    const contextId = galleryContextId.current;
    const targetMemorialId = memorialId;
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/memorials/" + targetMemorialId + "/photos", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mediaId }) });
      const result = await response.json();
      if (contextId !== galleryContextId.current) return;
      if (!response.ok) throw new Error(result.error || "No se pudo eliminar la fotografía.");
      if (restoredPreview?.photoId === mediaId) setRestoredPreview(null);
      await refreshAfterConfirmedMutation("Eliminación de fotografía programada.", "La eliminación quedó programada, pero no se pudo actualizar la galería.", contextId);
    } catch (e) {
      if (contextId === galleryContextId.current) setError(e instanceof Error ? e.message : "No se pudo eliminar la fotografía.");
    } finally {
      if (contextId === galleryContextId.current) setBusy(false);
    }
  }

  return <section className="inmemori-paid-photo-gallery mt-8 border-t border-slate/10 pt-7" aria-labelledby="paid-gallery-title" aria-busy={busy || restoringPhotoId !== null}>
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-[#D97706]">Paso 3 · Recuerdos</p><h2 id="paid-gallery-title" className="mt-1 font-display text-2xl font-semibold">Galería fotográfica</h2><p className="mt-1 text-sm text-slate-600">Tus fotografías se guardan en almacenamiento privado.</p></div>
      {gallery && <p className="text-sm font-semibold text-slate-700">{gallery.count} de {gallery.limit} fotos · {gallery.remaining} disponibles</p>}
    </div>
    {readOnly ? <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950">Esta galería pertenece a un homenaje publicado. Tus originales siguen privados y podés descargarlos desde aquí. Para agregar, reemplazar, ordenar o retirar fotografías, primero retirás la publicación en el paso «Publicación»; después de editar, tendrás que revisar y confirmar nuevamente qué imágenes serán públicas. <a href="#publicacion" className="font-semibold underline underline-offset-2">Ir a Publicación</a>.</p> : <div className="mt-4 rounded-xl border border-slate/10 bg-[#FAF9F6] p-4">
      <label className="flex items-start gap-3 text-sm leading-5 text-slate-700">
        <input type="checkbox" checked={restorationConsent} onChange={event => setRestorationConsent(event.target.checked)} className="mt-1" />
        <span><strong>Autorizo la restauración IA.</strong> Entiendo que la fotografía seleccionada se enviará al servicio externo configurado por InMemori para mejorar rostros y detalles. La original no se modifica durante la vista previa.</span>
      </label>
      <p className="mt-2 text-xs leading-5 text-slate-500">La función requiere un endpoint de restauración configurado. Si no está disponible, podés continuar usando tus fotografías originales sin cambios.</p>
    </div>}
    {!readOnly && <label className="mt-5 inline-flex cursor-pointer items-center rounded-full bg-[#0F172A] px-5 py-3 text-sm font-semibold text-white hover:bg-slate-700">
      {busy ? "Procesando..." : "Agregar fotografía"}
      <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy || !gallery || gallery.remaining <= 0} onChange={event => upload(event)} />
    </label>}
    {!readOnly && gallery && gallery.remaining <= 0 && <p className="mt-2 text-xs text-slate-500">Alcanzaste el cupo de tu plan. Podés reemplazar una fotografía existente.</p>}
    {message && <p role="status" aria-live="polite" className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</p>}{error && <p role="alert" aria-live="assertive" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
    {busy && <p className="mt-2 text-xs text-slate-500" role="status">Estamos actualizando tu galería. No cierres esta pantalla hasta recibir confirmación.</p>}
    <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
      {gallery?.photos.map((photo,index) => <article key={photo.id} aria-label={`Fotografía ${index + 1} de ${gallery?.count ?? 0}`} className="overflow-hidden rounded-xl border border-slate/10 bg-white">
        {photo.url ? <Image src={photo.url} width={480} height={480} unoptimized alt={"Fotografía " + (index+1) + " de la galería del homenaje"} className="aspect-square w-full object-cover" /> : <div className="flex aspect-square items-center justify-center bg-slate-100 text-xs text-slate-500">Vista no disponible</div>}
        {!readOnly && <div className="flex flex-wrap items-center justify-between gap-1 p-2"><div className="flex gap-1">
          <button type="button" disabled={busy || index===0} onClick={() => reorder(index,-1)} className="rounded border px-2 py-1 text-xs disabled:opacity-30" aria-label={`Mover fotografía ${index + 1} antes`}>↑</button>
          <button type="button" disabled={busy || index===gallery.photos.length-1} onClick={() => reorder(index,1)} className="rounded border px-2 py-1 text-xs disabled:opacity-30" aria-label={`Mover fotografía ${index + 1} después`}>↓</button>
        </div><button type="button" disabled={busy} onClick={() => remove(photo.id)} aria-label={`Eliminar fotografía ${index + 1}`} className="text-xs font-semibold text-red-700">Eliminar</button></div>}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate/10 px-3 py-2">
          {photo.url ? <a href={photo.url} target="_blank" rel="noreferrer" download={"inmemori-original-" + (index+1)} className="text-xs font-semibold text-slate-700 underline">Descargar original</a> : <span className="text-xs text-slate-400">Original no disponible</span>}
          {!readOnly && <button type="button" disabled={busy || !restorationConsent || restoringPhotoId !== null} onClick={() => restore(photo)} className="text-xs font-semibold text-amber-800 disabled:opacity-40">
            {restoringPhotoId === photo.id ? "Restaurando..." : "Restaurar con IA"}
          </button>}
        </div>
        {!readOnly && restoredPreview?.photoId === photo.id && <div className="border-t border-slate/10 p-3">
          <p className="mb-2 text-xs font-semibold text-slate-700">Vista restaurada · compará antes de reemplazar</p>
          <Image src={restoredPreview.url} width={480} height={480} unoptimized alt="Vista previa de la fotografía restaurada" className="aspect-square w-full rounded-lg object-cover" />
          <button type="button" disabled={busy} onClick={() => saveRestored(photo.id)} className="mt-3 w-full rounded-full bg-[#0F172A] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Guardar restaurada como reemplazo</button>
          <p className="mt-2 text-xs leading-5 text-slate-500">Al confirmar el reemplazo, la original pasa a la cola de limpieza segura. Descargala antes si querés conservar una copia separada.</p>
        </div>}
        {!readOnly && <label className="block cursor-pointer border-t border-slate/10 px-3 py-2 text-center text-xs font-semibold text-slate-700">Reemplazar manualmente
          <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={event => upload(event,photo.id)} />
        </label>}
      </article>)}
    </div>
    <p className="mt-4 text-xs leading-5 text-slate-500">JPG, PNG o WebP · máximo 5 MB por foto. El límite de 3 fotos de la vista previa gratuita permanece intacto.</p>
  </section>;
}
