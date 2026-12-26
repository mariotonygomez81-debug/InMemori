"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { countUploadedPreviewPhotos, pendingPreviewPhotos } from "@/lib/preview-upload-progress";

const DRAFT_STORAGE_KEY = "inmemori:pending-preview-draft";

type PreviewDraftResponse = {
  draft: {
    category: "person" | "pet";
    full_name: string;
    birth_date: string | null;
    death_date: string | null;
    epitaph: string | null;
    biography_raw: string | null;
    photos: { id: string; url: string | null; sort_order: number }[];
    pending_photo_count?: number;
  };
};

export function FreePreviewForm() {
  const router = useRouter();
  const [category, setCategory] = useState<"person" | "pet">("person");
  const [name, setName] = useState("");
  const [birth, setBirth] = useState("");
  const [death, setDeath] = useState("");
  const [epitaph, setEpitaph] = useState("");
  const [story, setStory] = useState("");
  const [photos, setPhotos] = useState<FileList | null>(null);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [uploadedPhotoCount, setUploadedPhotoCount] = useState(0);
  const [pendingPhotoCount, setPendingPhotoCount] = useState(0);
  const [recovering, setRecovering] = useState(true);
  const [recoveryFailed, setRecoveryFailed] = useState(false);
  const [recoveryAttempt, setRecoveryAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const submitInFlight = useRef(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setRecovering(true);
    let savedId: string | null = null;
    try {
      savedId = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    } catch {
      savedId = null;
    }
    if (!savedId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(savedId)) {
      try { window.localStorage.removeItem(DRAFT_STORAGE_KEY); } catch { /* storage may be unavailable */ }
      setRecovering(false);
      return () => { active = false; };
    }

    fetch(`/api/preview-drafts/${savedId}`, { cache: "no-store" })
      .then(async response => {
        const result = await response.json() as PreviewDraftResponse & { error?: string };
        if (!response.ok && response.status === 404) {
          // A missing, expired or no-longer-owned draft is definitive, not a transient read failure.
          // Clear only the stale local pointer so the visitor can start a fresh preview.
          try { window.localStorage.removeItem(DRAFT_STORAGE_KEY); } catch { /* storage may be unavailable */ }
          if (!active) return;
          setDraftId(null);
          setUploadedPhotoCount(0);
          setPendingPhotoCount(0);
          setRecoveryFailed(false);
          setError("El borrador anterior venció o ya no está disponible. Podés crear una nueva vista previa.");
          return;
        }
        if (!response.ok) throw new Error(result.error || "No se pudo recuperar el borrador.");
        if (!active) return;
        setDraftId(savedId);
        setRecoveryFailed(false);
        setCategory(result.draft.category);
        setName(result.draft.full_name);
        setBirth(result.draft.birth_date ?? "");
        setDeath(result.draft.death_date ?? "");
        setEpitaph(result.draft.epitaph ?? "");
        setStory(result.draft.biography_raw ?? "");
        setUploadedPhotoCount(countUploadedPreviewPhotos(result.draft.photos ?? []));
        setPendingPhotoCount(result.draft.pending_photo_count ?? 0);
      })
      .catch(cause => {
        if (!active) return;
        setRecoveryFailed(true);
        setError(cause instanceof Error ? cause.message : "No se pudo recuperar el borrador.");
      })
      .finally(() => { if (active) setRecovering(false); });

    return () => { active = false; };
  }, [recoveryAttempt]);

  function retryDraftRecovery() {
    setError("");
    setRecoveryFailed(false);
    setRecovering(true);
    setRecoveryAttempt(attempt => attempt + 1);
  }

  async function refreshUploadedPhotoCount(id: string) {
    try {
      const response = await fetch(`/api/preview-drafts/${id}`, { cache: "no-store" });
      if (!response.ok) return;
      const result = await response.json() as PreviewDraftResponse;
      setUploadedPhotoCount(countUploadedPreviewPhotos(result.draft.photos ?? []));
      setPendingPhotoCount(result.draft.pending_photo_count ?? 0);
    } catch {
      // Keep the last acknowledged count; the draft remains available for retry.
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (photos && photos.length > 3) { setError("Podés cargar hasta 3 fotografías."); return; }
    if (!draftId && birth && death && birth > death) { setError("La fecha de fallecimiento no puede ser anterior al nacimiento."); return; }
    if (draftId && uploadedPhotoCount > (photos?.length ?? 0)) {
      setError("Volvé a seleccionar las mismas fotografías, en el mismo orden, para continuar la carga.");
      return;
    }
    if (draftId && pendingPhotoCount > 0 && (photos?.length ?? 0) <= uploadedPhotoCount) {
      setError("Hay una fotografía pendiente. Volvé a seleccionar todas las fotografías originales y en el mismo orden para reanudarla.");
      return;
    }
    if (submitInFlight.current) return;
    submitInFlight.current = true;
    setBusy(true);
    let activeDraftId = draftId;
    let recoveryToken: string | null = null;
    let completedPhotoCount = uploadedPhotoCount;
    try {
      if (!activeDraftId) {
        const response = await fetch("/api/preview-drafts", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ category, full_name: name, birth_date: birth || null, death_date: death || null, epitaph: epitaph || null, biography_raw: story || null })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "No se pudo crear el borrador.");
        activeDraftId = result.id as string;
        recoveryToken = typeof result.recovery_token === "string" ? result.recovery_token : null;
        setDraftId(activeDraftId);
        try { window.localStorage.setItem(DRAFT_STORAGE_KEY, activeDraftId); } catch { /* in-memory retry remains available */ }
      }

      const selectedPhotos = Array.from(photos ?? []);
      const remainingPhotos = pendingPreviewPhotos(selectedPhotos, completedPhotoCount);
      for (const photo of remainingPhotos) {
        const form = new FormData(); form.append("file", photo);
        const upload = await fetch(`/api/preview-drafts/${activeDraftId}/photos`, { method: "POST", body: form });
        const uploaded = await upload.json();
        if (!upload.ok) throw new Error(uploaded.error || "No se pudo cargar una fotografía.");
        completedPhotoCount += 1;
        setUploadedPhotoCount(completedPhotoCount);
      }
      if (!recoveryToken) {
        const recovery = await fetch(`/api/preview-drafts/${activeDraftId}/recovery-link`, {
          method: "POST", cache: "no-store"
        });
        const issued = await recovery.json();
        if (!recovery.ok || typeof issued.recovery_token !== "string") {
          throw new Error(issued.error || "No se pudo preparar el enlace para recuperar el borrador.");
        }
        recoveryToken = issued.recovery_token;
      }
      try { window.localStorage.removeItem(DRAFT_STORAGE_KEY); } catch { /* no persistent session state */ }
      router.push("/preview/" + activeDraftId + "#recover=" + encodeURIComponent(recoveryToken!));
    } catch (cause) {
      if (activeDraftId) await refreshUploadedPhotoCount(activeDraftId);
      setError(cause instanceof Error ? cause.message : "No se pudo crear la vista previa.");
    } finally {
      submitInFlight.current = false;
      setBusy(false);
    }
  }

  const draftStarted = Boolean(draftId);
  return <form onSubmit={submit} className="space-y-4 rounded-3xl border border-slate/10 bg-white p-6 shadow-sm sm:p-8">
    <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-gold">Sin registro ni tarjeta</p><h2 className="mt-2 font-display text-2xl font-semibold">Crear vista previa gratis</h2><p className="mt-2 text-sm text-slate/60">Prepará un homenaje privado y mirá cómo quedaría antes de decidir.</p></div>
    {draftStarted && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">Tu borrador está guardado. Podés continuar sin crear otro; los datos originales quedan protegidos mientras terminás de cargar las fotografías.</p>}
    <label className="block text-sm font-medium">¿A quién recordamos?
      <select disabled={draftStarted || recovering || recoveryFailed} value={category} onChange={e => setCategory(e.target.value as "person" | "pet")} className="mt-1 w-full rounded-xl border border-slate/15 bg-alabaster px-3 py-3 disabled:opacity-60"><option value="person">Persona</option><option value="pet">Mascota</option></select>
    </label>
    <label className="block text-sm font-medium">Nombre
      <input disabled={draftStarted || recovering || recoveryFailed} required minLength={2} maxLength={120} value={name} onChange={e => setName(e.target.value)} className="mt-1 w-full rounded-xl border border-slate/15 bg-alabaster px-3 py-3 disabled:opacity-60" placeholder="Nombre de la persona o mascota"/>
    </label>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block text-sm font-medium">Nacimiento (opcional)<input disabled={draftStarted || recovering || recoveryFailed} type="date" value={birth} onChange={e => setBirth(e.target.value)} className="mt-1 w-full rounded-xl border border-slate/15 bg-alabaster px-3 py-3 disabled:opacity-60"/></label>
      <label className="block text-sm font-medium">Fallecimiento (opcional)<input disabled={draftStarted || recovering || recoveryFailed} type="date" value={death} onChange={e => setDeath(e.target.value)} className="mt-1 w-full rounded-xl border border-slate/15 bg-alabaster px-3 py-3 disabled:opacity-60"/></label>
    </div>
    <label className="block text-sm font-medium">Epitafio (opcional)<input disabled={draftStarted || recovering || recoveryFailed} maxLength={180} value={epitaph} onChange={e => setEpitaph(e.target.value)} className="mt-1 w-full rounded-xl border border-slate/15 bg-alabaster px-3 py-3 disabled:opacity-60" placeholder="Una frase que lo/la represente"/></label>
    <label className="block text-sm font-medium">Su historia (opcional)<textarea disabled={draftStarted || recovering || recoveryFailed} rows={4} maxLength={10000} value={story} onChange={e => setStory(e.target.value)} className="mt-1 w-full rounded-xl border border-slate/15 bg-alabaster px-3 py-3 disabled:opacity-60" placeholder="Compartí recuerdos y momentos importantes..."/></label>
    <label className="block text-sm font-medium">Fotografías (hasta 3, JPG/PNG/WebP, 5 MB cada una)
      <input type="file" disabled={recovering || recoveryFailed} accept="image/jpeg,image/png,image/webp" multiple onChange={e => setPhotos(e.target.files)} className="mt-2 block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-amber-50 file:px-4 file:py-2 file:font-semibold file:text-amber-900"/>
    </label>
    {photos && <p className="text-xs text-slate/55">{photos.length} fotografía(s) seleccionada(s).{draftStarted ? ` ${uploadedPhotoCount} ya guardada(s); seleccioná nuevamente las mismas fotos y en el mismo orden para omitirlas.` : ""}</p>}
    {draftStarted && pendingPhotoCount > 0 && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">{pendingPhotoCount} fotografía(s) tienen una carga pendiente. Volvé a seleccionar los mismos archivos y en el mismo orden; InMemori verificará el objeto existente y continuará sin crear otra reserva.</p>}
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {recoveryFailed && <button type="button" onClick={retryDraftRecovery} disabled={recovering || busy} className="w-full rounded-full border border-amber-300 px-5 py-3 font-semibold text-amber-950 disabled:opacity-50">Reintentar recuperación del borrador guardado</button>}
    <button disabled={busy || recovering || recoveryFailed || name.trim().length < 2} className="w-full rounded-full bg-slate px-5 py-3.5 font-semibold text-white disabled:opacity-50">{busy ? "Preparando tu homenaje..." : recovering ? "Recuperando borrador..." : draftStarted ? "Reintentar y abrir vista previa" : "Crear mi vista previa gratis"}</button>
    <p className="text-xs leading-5 text-slate/50">El borrador y sus fotos son privados y se eliminan automáticamente después de 48 horas si no los vinculás a una cuenta.</p>
  </form>;
}
