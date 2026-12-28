"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { isCurrentPublicationReview, publicationRecoveryNotice } from "@/lib/memorial-publication";
import { LifeStatusPublicationConsent } from "@/components/memorials/LifeStatusPublicationConsent";

type FieldKey = "showBirthDate" | "showDeathDate" | "showEpitaph" | "showBiography" | "showCemetery" | "showGps" | "showSectorNotes";
type Preview = {
  slug: string; category: string; full_name: string; birth_date: string | null; death_date: string | null;
  epitaph: string | null; biography: string | null; cemetery_name: string | null; grave_lat: number | null;
  grave_lng: number | null; grave_sector_notes: string | null;
};
type Photo = { id: string; sort_order: number; mime_type: string | null; byte_size: number | null; caption: string | null; url: string };
type PublicationState = { published: true; slug: string; url: string } | { published: false; consentVersion: string; memorial: Preview; photos: Photo[] };

function isPublicationState(value: unknown): value is PublicationState {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  if (candidate.published === true) {
    return typeof candidate.slug === "string" && typeof candidate.url === "string";
  }
  if (candidate.published !== false || typeof candidate.consentVersion !== "string" ||
      !candidate.memorial || typeof candidate.memorial !== "object" || !Array.isArray(candidate.photos)) {
    return false;
  }
  return candidate.photos.every((photo: unknown) => {
    if (!photo || typeof photo !== "object") return false;
    const item = photo as Record<string, unknown>;
    return typeof item.id === "string" && typeof item.url === "string" && item.url.length > 0;
  });
}

const fields: Array<{ key: FieldKey; label: string; value: (m: Preview) => string | null }> = [
  { key: "showBirthDate", label: "Fecha de nacimiento", value: m => m.birth_date },
  { key: "showDeathDate", label: "Fecha de fallecimiento", value: m => m.death_date },
  { key: "showEpitaph", label: "Epígrafe", value: m => m.epitaph },
  { key: "showBiography", label: "Biografía", value: m => m.biography },
  { key: "showCemetery", label: "Cementerio", value: m => m.cemetery_name },
  { key: "showGps", label: "Ubicación GPS exacta", value: m => m.grave_lat !== null && m.grave_lng !== null ? `${m.grave_lat}, ${m.grave_lng}` : null },
  { key: "showSectorNotes", label: "Sector / manzana / parcela", value: m => m.grave_sector_notes }
];

export function MemorialPublicationPanel({ memorialId }: { memorialId: string }) {
  const refreshRequest = useRef(0);
  const publicationContext = useRef(0);
  const activeOperationMemorialId = useRef<string | null>(null);
  const [state, setState] = useState<PublicationState | null>(null);
  const [reviewMemorialId, setReviewMemorialId] = useState<string | null>(null);
  const [flags, setFlags] = useState<Record<FieldKey, boolean>>({
    showBirthDate: false, showDeathDate: false, showEpitaph: false, showBiography: false,
    showCemetery: false, showGps: false, showSectorNotes: false
  });
  const [selectedPhotos, setSelectedPhotos] = useState<string[]>([]);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async (failureMessage?: string): Promise<PublicationState | null> => {
    const requestId = ++refreshRequest.current;
    setReviewMemorialId(memorialId);
    setLoading(true);
    setState(null);
    setError("");
    setNotice("");
    setSelectedPhotos([]);
    setConsent(false);
    setFlags({
      showBirthDate: false, showDeathDate: false, showEpitaph: false, showBiography: false,
      showCemetery: false, showGps: false, showSectorNotes: false
    });
    try {
      const response = await fetch(`/api/memorials/${memorialId}/publication`, { cache: "no-store" });
      const data: unknown = await response.json();
      if (requestId !== refreshRequest.current) return null;
      if (!response.ok) {
        const message = data && typeof data === "object" && "error" in data && typeof data.error === "string"
          ? data.error : "No se pudo preparar la publicación.";
        throw new Error(message);
      }
      if (!isPublicationState(data)) {
        throw new Error("La revisión de publicación está incompleta. No se puede continuar hasta recuperar todas las fotografías.");
      }
      setState(data);
      return data;
    } catch (e) {
      if (requestId !== refreshRequest.current) return null;
      setState(null);
      setError(failureMessage || (e instanceof Error ? e.message : "No se pudo cargar la publicación."));
      return null;
    } finally {
      if (requestId === refreshRequest.current) setLoading(false);
    }
  }, [memorialId]);

  useEffect(() => {
    const contextId = ++publicationContext.current;
    setBusy(false);
    void refresh();
    return () => {
      if (publicationContext.current === contextId) publicationContext.current += 1;
      refreshRequest.current += 1;
    };
  }, [refresh]);

  async function withdraw() {
    if (!state?.published) return;
    const contextId = publicationContext.current;
    if (!window.confirm("El perfil dejará de estar disponible públicamente de inmediato. La limpieza de las copias públicas de fotografías puede continuar en segundo plano; las fotos originales seguirán privadas en tu galería. ¿Querés retirar el homenaje?")) return;
    if (activeOperationMemorialId.current === memorialId) return;
    activeOperationMemorialId.current = memorialId;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/memorials/${memorialId}/publication`, { method: "DELETE" });
      const result: unknown = await response.json();
      if (contextId !== publicationContext.current) return;
      if (!response.ok) {
        const message = result && typeof result === "object" && "error" in result && typeof result.error === "string"
          ? result.error : "No se pudo retirar el perfil público.";
        throw new Error(message);
      }
      if (!result || typeof result !== "object" || !("unpublished" in result) || result.unpublished !== true ||
          !("cleanupPending" in result) || typeof result.cleanupPending !== "boolean") {
        throw new Error("El servidor no confirmó el retiro. Volvé a consultar el estado antes de continuar.");
      }
      const refreshed = await refresh("El servidor confirmó el retiro, pero no se pudo verificar el estado actualizado. Reintentá la lectura.");
      if (contextId !== publicationContext.current) return;
      if (refreshed?.published === false) {
        setNotice(result.cleanupPending
          ? "Retiro confirmado: la lectura actual muestra el homenaje privado. La limpieza de las copias públicas de fotografías continúa en segundo plano; los originales permanecen privados."
          : "Retiro confirmado: la lectura actual muestra el homenaje privado y no quedan copias públicas pendientes de limpieza.");
      } else if (refreshed?.published === true) {
        setNotice("El servidor confirmó el retiro, pero la lectura actual todavía muestra el perfil público. No compartas el enlace; volvé a actualizar el estado.");
      } else {
        setNotice("El servidor confirmó el retiro; falta verificar que el perfil ya no esté disponible públicamente.");
      }
    } catch (e) {
      if (contextId !== publicationContext.current) return;
      const failureMessage = e instanceof Error ? e.message : "No se pudo retirar el perfil público.";
      const refreshed = await refresh();
      if (contextId !== publicationContext.current) return;
      const recovered = publicationRecoveryNotice("withdraw", refreshed?.published ?? null);
      if (recovered) setNotice(recovered);
      else setError(refreshed === null
        ? `${failureMessage} No se pudo verificar el estado actual; reintentá la lectura antes de volver a operar.`
        : failureMessage);
    }
    finally {
      if (activeOperationMemorialId.current === memorialId) activeOperationMemorialId.current = null;
      if (contextId === publicationContext.current) setBusy(false);
    }
  }

  async function publish() {
    if (!state || state.published || !consent) return;
    const contextId = publicationContext.current;
    const photoCount = selectedPhotos.length;
    const visibleFields = fields.filter(f => flags[f.key] && f.value(state.memorial) !== null).map(f => f.label);
    const summary = [
      `Nombre: ${state.memorial.full_name}`,
      ...visibleFields.map(label => `Dato: ${label}`),
      `Fotografías seleccionadas: ${photoCount}`,
      "La página será accesible para cualquier persona que tenga el enlace o escanee el QR.",
      "El video generado, si existe, seguirá siendo privado y no se reproducirá públicamente."
    ].join("\n");
    if (!window.confirm(`Vas a publicar este homenaje con estos datos:\n\n${summary}\n\n¿Confirmás la publicación?`)) return;
    if (activeOperationMemorialId.current === memorialId) return;
    activeOperationMemorialId.current = memorialId;
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/memorials/${memorialId}/publication`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ consent: true, consentVersion: state.consentVersion, ...flags, photoIds: selectedPhotos })
      });
      const result: unknown = await response.json();
      if (contextId !== publicationContext.current) return;
      if (!response.ok) {
        const message = result && typeof result === "object" && "error" in result && typeof result.error === "string"
          ? result.error : "No se pudo publicar el homenaje.";
        throw new Error(message);
      }
      if (!result || typeof result !== "object" || !("published" in result) || result.published !== true ||
          !("url" in result) || typeof result.url !== "string" || !result.url.startsWith("/m/")) {
        throw new Error("El servidor no confirmó la publicación. Volvé a consultar el estado antes de continuar.");
      }
      const refreshed = await refresh("La publicación fue confirmada por el servidor, pero no se pudo verificar el estado actualizado. Reintentá la lectura.");
      if (contextId !== publicationContext.current) return;
      if (refreshed?.published === true) {
        setNotice("Publicación confirmada. El estado actualizado ya muestra el homenaje como público.");
      } else if (refreshed?.published === false) {
        setNotice("El servidor confirmó la publicación, pero la lectura actual todavía muestra el homenaje privado. Volvé a actualizar antes de compartir el enlace.");
      } else {
        setNotice("Publicación confirmada por el servidor; falta verificar el estado actualizado.");
      }
    } catch (e) {
      if (contextId !== publicationContext.current) return;
      const failureMessage = e instanceof Error ? e.message : "No se pudo publicar el homenaje.";
      const refreshed = await refresh();
      if (contextId !== publicationContext.current) return;
      const recovered = publicationRecoveryNotice("publish", refreshed?.published ?? null);
      if (recovered) setNotice(recovered);
      else setError(refreshed === null
        ? `${failureMessage} No se pudo verificar el estado actual; reintentá la lectura antes de volver a operar.`
        : failureMessage);
    }
    finally {
      if (activeOperationMemorialId.current === memorialId) activeOperationMemorialId.current = null;
      if (contextId === publicationContext.current) setBusy(false);
    }
  }

  const reviewIsCurrent = isCurrentPublicationReview(reviewMemorialId, memorialId);
  const visibleState = reviewIsCurrent ? state : null;
  const visibleLoading = !reviewIsCurrent || loading;
  const visibleBusy = reviewIsCurrent && busy;
  const visibleError = reviewIsCurrent ? error : "";
  const visibleNotice = reviewIsCurrent ? notice : "";

  return <section className="mt-9 border-t border-slate/10 pt-7" aria-labelledby="publication-title" aria-busy={visibleBusy || visibleLoading}>
    <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#D97706]">Paso final · Publicación</p>
    <h2 id="publication-title" className="mt-1 font-display text-2xl font-semibold">Perfil público del homenaje</h2>
    {visibleLoading ? <p className="mt-3 text-sm text-slate-500">Preparando la revisión de privacidad…</p> : !visibleState ? <div className="mt-3 rounded-xl border border-red-200 bg-white p-4 text-sm text-red-800" role="alert">
      <p>{visibleError || "No se pudo preparar la revisión de publicación."}</p>
      <button type="button" onClick={() => { void refresh(); }} className="mt-3 rounded-full border border-red-300 px-4 py-2 font-semibold">Reintentar lectura</button>
    </div> : visibleState.published ? <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
      <p className="font-semibold text-emerald-900">Este homenaje ya está publicado.</p>
      <Link className="mt-2 inline-flex font-semibold text-emerald-900 underline" href={visibleState.url}>Abrir perfil público /m/{visibleState.slug}</Link>
      <LifeStatusPublicationConsent memorialId={memorialId} />
      <div><button type="button" onClick={withdraw} disabled={visibleBusy} className="mt-4 rounded-full border border-red-300 px-4 py-2 text-sm font-semibold text-red-800 disabled:opacity-40">{visibleBusy ? "Retirando…" : "Retirar perfil público"}</button></div>
    </div> : <>
      <p className="mt-2 text-sm leading-6 text-slate-600">El homenaje sigue privado. Elegí qué información y fotografías autorizás a mostrar. El nombre siempre será visible; los demás datos y las fotos son opcionales. Nada se hará público hasta que confirmes al final.</p>
      <div className="mt-4 rounded-xl border border-slate/10 bg-white p-4">
        <p className="font-semibold">{visibleState.memorial.full_name}</p>
        <p className="mt-1 text-xs text-slate-500">/{visibleState.memorial.slug} · {visibleState.memorial.category === "pet" ? "Mascota" : "Persona"}</p>
        <fieldset className="mt-4 space-y-3" disabled={visibleBusy}><legend className="mb-2 text-sm font-semibold">Datos opcionales que se mostrarán</legend>
          {fields.map(field => {
            const value = field.value(visibleState.memorial);
            return <label key={field.key} className={`flex gap-3 text-sm ${value === null ? "opacity-40" : ""}`}>
              <input type="checkbox" checked={flags[field.key]} disabled={visibleBusy || value === null}
                onChange={e => setFlags(current => ({ ...current, [field.key]: e.target.checked }))} />
              <span><strong>{field.label}</strong>{value !== null && <span className="mt-0.5 block whitespace-pre-wrap text-slate-600">{value}</span>}{value === null && <span className="block text-xs text-slate-400">No disponible</span>}</span>
            </label>;
          })}
        </fieldset>
      </div>
      <div className="mt-5">
        <h3 className="font-semibold">Fotografías que pasarán a ser públicas ({selectedPhotos.length} seleccionadas)</h3>
        <p className="mt-1 text-xs text-slate-500">Solo se copiarán las fotos que selecciones. Las demás permanecerán en el bucket privado.</p>
        {visibleState.photos.length ? <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {visibleState.photos.map(photo => <label key={photo.id} className="overflow-hidden rounded-xl border border-slate/15 bg-white">
            <Image src={photo.url} alt="Vista previa de fotografía para publicar" width={480} height={480} unoptimized className="aspect-square w-full object-cover" />
            <span className="flex items-center gap-2 p-3 text-sm"><input type="checkbox" checked={selectedPhotos.includes(photo.id)} disabled={visibleBusy || !photo.url}
              onChange={e => setSelectedPhotos(current => e.target.checked ? [...current, photo.id] : current.filter(id => id !== photo.id))} /> Publicar esta foto</span>
          </label>)}
        </div> : <p className="mt-2 text-sm text-slate-500">No hay fotografías listas. Podés publicar el perfil sin galería.</p>}
      </div>
      <label className="mt-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950">
        <input type="checkbox" className="mt-1" checked={consent} disabled={visibleBusy} onChange={e => setConsent(e.target.checked)} />
        <span>Confirmo que soy titular de este homenaje y autorizo que el nombre, los campos seleccionados y las fotografías marcadas sean visibles públicamente en la página QR de InMemori. Comprendo que cualquier persona con el enlace podrá acceder a ellos y que el video, si existe, seguirá privado.</span>
      </label>
      <button type="button" onClick={publish} disabled={visibleBusy || !consent} aria-describedby="publication-confirmation-help" className="mt-4 min-h-12 w-full rounded-full bg-[#0F172A] px-6 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto">
        {visibleBusy ? "Publicando de forma segura…" : "Confirmar y publicar homenaje"}
      </button>
      <p id="publication-confirmation-help" className="mt-2 text-xs leading-5 text-slate-500">La publicación solo se solicita después de marcar el consentimiento y confirmar el resumen. Si falla la operación, el servidor informa el error y el homenaje permanece privado.</p>
    </>}
    {visibleBusy && <p className="mt-3 text-sm text-slate-600" role="status" aria-live="polite">Esperando confirmación del servidor…</p>}
    {visibleNotice && <p role="status" aria-live="polite" className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{visibleNotice}</p>}
    {visibleError && visibleState && <p role="alert" className="mt-3 text-sm text-red-700">{visibleError}</p>}
  </section>;
}
