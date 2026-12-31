"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Heart, PawPrint, UsersRound, Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { countUploadedPreviewPhotos, pendingPreviewPhotos } from "@/lib/preview-upload-progress";
import { movePreviewPhoto, validatePreviewPhotoSelection } from "@/lib/preview-photo-selection";
import { PreviewPhotoOrganizer } from "./PreviewPhotoOrganizer";
import { createPreviewDraftRequest, uploadPreviewPhotoRequest } from "@/lib/preview-requests";

const DRAFT_STORAGE_KEY = "inmemori:pending-preview-draft";
type StoryPurpose = "memorial" | "personal_story" | "pet_profile" | "family_album" | "celebration" | "legacy";
type LifeStatus = "alive" | "deceased" | "not_specified";

type PreviewDraftResponse = {
  draft: {
    category: "person" | "pet";
    story_purpose: StoryPurpose;
    life_status: LifeStatus;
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
  const [storyPurpose, setStoryPurpose] = useState<StoryPurpose>("memorial");
  const [lifeStatus, setLifeStatus] = useState<LifeStatus>("not_specified");
  const [name, setName] = useState("");
  const [birth, setBirth] = useState("");
  const [death, setDeath] = useState("");
  const [epitaph, setEpitaph] = useState("");
  const [story, setStory] = useState("");
  const [photos, setPhotos] = useState<File[] | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ completed: number; total: number; label: string } | null>(null);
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
        setStoryPurpose(result.draft.story_purpose ?? "memorial");
        setLifeStatus(result.draft.life_status ?? "not_specified");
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
    const selectionError = validatePreviewPhotoSelection(Array.from(photos ?? []));
    if (selectionError) { setPhotoError(selectionError); return; }
    if (!draftId && birth && death && birth > death) { setError("La fecha de fallecimiento no puede ser anterior al nacimiento."); return; }
    if (!draftId && lifeStatus === "alive" && death) { setError("Una historia marcada como viva no puede incluir fecha de fallecimiento."); return; }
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
    const totalSteps = 2 + (photos?.length ?? 0);
    setProgress({ completed: activeDraftId ? 1 + completedPhotoCount : 0, total: totalSteps, label: activeDraftId ? "Reanudando la carga…" : "Creando tu borrador…" });
    try {
      if (!activeDraftId) {
        const response = await createPreviewDraftRequest(JSON.stringify({
          category, story_purpose: storyPurpose, life_status: lifeStatus, full_name: name,
          birth_date: birth || null, death_date: death || null, epitaph: epitaph || null, biography_raw: story || null
        }));
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "No se pudo crear el borrador.");
        activeDraftId = result.id as string;
        recoveryToken = typeof result.recovery_token === "string" ? result.recovery_token : null;
        setDraftId(activeDraftId);
        setProgress({ completed: 1, total: totalSteps, label: "Preparando las fotografías…" });
        try { window.localStorage.setItem(DRAFT_STORAGE_KEY, activeDraftId); } catch { /* in-memory retry remains available */ }
      }

      const selectedPhotos = Array.from(photos ?? []);
      const remainingPhotos = pendingPreviewPhotos(selectedPhotos, completedPhotoCount);
      for (const photo of remainingPhotos) {
        setProgress({ completed: 1 + completedPhotoCount, total: totalSteps, label: `Cargando fotografía ${completedPhotoCount + 1} de ${selectedPhotos.length}…` });
        const upload = await uploadPreviewPhotoRequest(activeDraftId, photo);
        const uploaded = await upload.json();
        if (!upload.ok) throw new Error(uploaded.error || "No se pudo cargar una fotografía.");
        completedPhotoCount += 1;
        setUploadedPhotoCount(completedPhotoCount);
      }
      setProgress({ completed: totalSteps - 1, total: totalSteps, label: "Preparando tu vista previa…" });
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
      setError(cause instanceof TypeError ? "Se interrumpió la conexión. Tu formulario se conserva; intentá nuevamente." : cause instanceof Error ? cause.message : "No se pudo crear la vista previa.");
    } finally {
      submitInFlight.current = false;
      setBusy(false);
      setProgress(null);
    }
  }

  const draftStarted = Boolean(draftId);
  return <form onSubmit={submit} className="inmemori-preview-form space-y-4 rounded-3xl border border-slate/10 bg-white p-6 shadow-sm sm:p-8">
    <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-gold">Sin registro ni tarjeta</p><h2 className="mt-2 font-display text-2xl font-semibold">Crear vista previa gratis</h2><p className="mt-2 text-sm text-slate/60">Creá una historia privada para una persona o mascota, esté viva o sea un recuerdo, y mirá cómo quedaría antes de decidir.</p></div>
    {draftStarted && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">Tu borrador está guardado. Podés continuar sin crear otro; los datos originales quedan protegidos mientras terminás de cargar las fotografías.</p>}
    <fieldset className="inmemori-preview-category" disabled={draftStarted || recovering || recoveryFailed}>
      <legend className="inmemori-preview-category-legend">¿Qué historia querés comenzar?</legend>
      <p className="inmemori-preview-category-help">Elegí el vínculo que querés celebrar. Podés preparar una historia personal, un homenaje o un recuerdo familiar.</p>
      <div className="inmemori-preview-category-grid">
        <button type="button" aria-pressed={category === "person" && storyPurpose !== "family_album"} onClick={() => { setCategory("person"); setStoryPurpose("memorial"); }} className="inmemori-preview-category-card">
          <span className="inmemori-preview-category-icon"><Heart size={21} aria-hidden="true" /></span>
          <span className="inmemori-preview-category-copy"><strong>Personas</strong><span>Una vida, sus momentos y su historia.</span></span>
          <Check className="inmemori-preview-category-check" size={18} aria-hidden="true" />
        </button>
        <button type="button" aria-pressed={category === "pet"} onClick={() => { setCategory("pet"); setStoryPurpose("pet_profile"); }} className="inmemori-preview-category-card">
          <span className="inmemori-preview-category-icon"><PawPrint size={21} aria-hidden="true" /></span>
          <span className="inmemori-preview-category-copy"><strong>Mascotas</strong><span>Ese amor y compañía que dejan huella.</span></span>
          <Check className="inmemori-preview-category-check" size={18} aria-hidden="true" />
        </button>
        <button type="button" aria-pressed={category === "person" && storyPurpose === "family_album"} onClick={() => { setCategory("person"); setStoryPurpose("family_album"); }} className="inmemori-preview-category-card">
          <span className="inmemori-preview-category-icon"><UsersRound size={21} aria-hidden="true" /></span>
          <span className="inmemori-preview-category-copy"><strong>Familias</strong><span>Recuerdos que conectan generaciones.</span></span>
          <Check className="inmemori-preview-category-check" size={18} aria-hidden="true" />
        </button>
      </div>
    </fieldset>
    <nav className="inmemori-preview-stage-nav" aria-label="Secciones del formulario">
      <a href="#preview-details-title"><span>01</span><span>Datos principales</span></a>
      <a href="#preview-dates-title"><span>02</span><span>Momentos</span></a>
      <a href="#preview-story-title"><span>03</span><span>Recuerdos</span></a>
      <a href="#preview-gallery-title"><span>04</span><span>Galería</span></a>
    </nav>
    <section className="inmemori-preview-section" aria-labelledby="preview-details-title">
      <div className="inmemori-preview-section-heading"><span>01 · DATOS PRINCIPALES</span><h3 id="preview-details-title">Dale identidad a la historia</h3><p>Definí el propósito y contanos a quién querés recordar o celebrar.</p></div>
    <label className="block text-sm font-medium">¿Qué tipo de historia querés crear?
      <select disabled={draftStarted || recovering || recoveryFailed} value={storyPurpose} onChange={e => setStoryPurpose(e.target.value as StoryPurpose)} className="mt-1 w-full rounded-xl border border-slate/15 bg-alabaster px-3 py-3 disabled:opacity-60">
        <option value="memorial">Homenaje</option>{category === "person" ? <option value="personal_story">Historia personal</option> : <option value="pet_profile">Perfil de mascota</option>}
        <option value="family_album">Álbum familiar</option><option value="celebration">Celebración</option><option value="legacy">Legado</option>
      </select>
    </label>
    <label className="block text-sm font-medium">Estado vital (opcional)
      <select disabled={draftStarted || recovering || recoveryFailed} value={lifeStatus} onChange={e => { const next = e.target.value as LifeStatus; setLifeStatus(next); if (next === "alive") setDeath(""); }} className="mt-1 w-full rounded-xl border border-slate/15 bg-alabaster px-3 py-3 disabled:opacity-60">
        <option value="not_specified">Prefiero no indicarlo</option><option value="alive">Está viva/o</option><option value="deceased">Falleció</option>
      </select>
    </label>
    <label className="block text-sm font-medium">Nombre
      <input disabled={draftStarted || recovering || recoveryFailed} required minLength={2} maxLength={120} value={name} onChange={e => setName(e.target.value)} className="mt-1 w-full rounded-xl border border-slate/15 bg-alabaster px-3 py-3 disabled:opacity-60" placeholder="Nombre de la persona o mascota"/>
    </label>
    </section>
    <section className="inmemori-preview-section" aria-labelledby="preview-dates-title">
      <div className="inmemori-preview-section-heading"><span>02 · MOMENTOS</span><h3 id="preview-dates-title">Fechas que forman parte de su vida</h3><p>Podés completarlas ahora o dejarlas para más adelante.</p></div>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block text-sm font-medium">{category === "pet" ? "Nacimiento o llegada (opcional)" : "Nacimiento (opcional)"}<input disabled={draftStarted || recovering || recoveryFailed} type="date" value={birth} onChange={e => setBirth(e.target.value)} className="mt-1 w-full rounded-xl border border-slate/15 bg-alabaster px-3 py-3 disabled:opacity-60"/></label>
      <label className="block text-sm font-medium">Fallecimiento (opcional)<input disabled={draftStarted || recovering || recoveryFailed || lifeStatus === "alive"} type="date" value={death} onChange={e => setDeath(e.target.value)} className="mt-1 w-full rounded-xl border border-slate/15 bg-alabaster px-3 py-3 disabled:opacity-60"/></label>
    </div>
    </section>
    <section className="inmemori-preview-section" aria-labelledby="preview-story-title">
      <div className="inmemori-preview-section-heading"><span>03 · PALABRAS Y RECUERDOS</span><h3 id="preview-story-title">Lo que querés conservar</h3><p>Una frase, una anécdota o esos pequeños detalles que hacen única cada historia.</p></div>
    <label className="block text-sm font-medium">{lifeStatus === "deceased" ? "Frase o dedicatoria (opcional)" : "Frase que la representa (opcional)"}<input disabled={draftStarted || recovering || recoveryFailed} maxLength={180} value={epitaph} onChange={e => setEpitaph(e.target.value)} className="mt-1 w-full rounded-xl border border-slate/15 bg-alabaster px-3 py-3 disabled:opacity-60" placeholder="Una frase significativa"/></label>
    <label className="block text-sm font-medium">{category === "pet" ? "Su personalidad y aventuras (opcional)" : lifeStatus === "alive" ? "Su historia en vida (opcional)" : "Su historia (opcional)"}<textarea disabled={draftStarted || recovering || recoveryFailed} rows={4} maxLength={10000} value={story} onChange={e => setStory(e.target.value)} className="mt-1 w-full rounded-xl border border-slate/15 bg-alabaster px-3 py-3 disabled:opacity-60" placeholder={category === "pet" ? "Compartí su personalidad, costumbres y aventuras..." : lifeStatus === "alive" ? "Compartí momentos, aprendizajes y aquello que querés dejar registrado..." : "Compartí recuerdos y momentos importantes..."}/></label>
    </section>
    <section className="inmemori-preview-section" aria-labelledby="preview-gallery-title">
      <div className="inmemori-preview-section-heading"><span>04 · GALERÍA</span><h3 id="preview-gallery-title">Elegí las imágenes que cuentan su historia</h3><p>Podés sumar hasta tres fotografías. Tus archivos se mantienen privados durante la vista previa.</p></div>
    <label className="block text-sm font-medium">Fotografías (hasta 3, JPG/PNG/WebP, 5 MB cada una)
      <input ref={photoInput} type="file" disabled={busy || recovering || recoveryFailed} accept="image/jpeg,image/png,image/webp" multiple onChange={e => { const files = Array.from(e.target.files ?? []); setPhotos(files); setPhotoError(validatePreviewPhotoSelection(files)); }} className="mt-2 block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-amber-50 file:px-4 file:py-2 file:font-semibold file:text-amber-900"/>
    </label>
    {photos && photos.length > 0 && !photoError && <PreviewPhotoOrganizer files={photos} canReorder={!draftStarted && !busy} onMove={(index, destination) => setPhotos(current => current ? movePreviewPhoto(current, index, destination) : current)} />}
    {photoError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{photoError}</p>}
    {photos && photos.length > 0 && <button type="button" disabled={busy} onClick={() => { if (photoInput.current) photoInput.current.value = ""; setPhotos(null); setPhotoError(null); }} className="text-sm font-semibold text-amber-900 underline underline-offset-4 disabled:opacity-50">Quitar selección de fotos</button>}
    {photos && <p className="text-xs text-slate/55">{photos.length} fotografía(s) seleccionada(s).{draftStarted ? ` ${uploadedPhotoCount} ya guardada(s); seleccioná nuevamente las mismas fotos y en el mismo orden para omitirlas.` : ""}</p>}
    {draftStarted && pendingPhotoCount > 0 && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">{pendingPhotoCount} fotografía(s) tienen una carga pendiente. Volvé a seleccionar los mismos archivos y en el mismo orden; InMemori verificará el objeto existente y continuará sin crear otra reserva.</p>}
    </section>
    {progress && <div role="status" aria-live="polite" className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950"><p>{progress.label}</p><progress aria-label="Progreso de creación de vista previa" value={progress.completed} max={progress.total} className="h-2 w-full accent-amber-800"/><p className="text-xs">Paso {progress.completed} de {progress.total} completados</p></div>}
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {recoveryFailed && <button type="button" onClick={retryDraftRecovery} disabled={recovering || busy} className="w-full rounded-full border border-amber-300 px-5 py-3 font-semibold text-amber-950 disabled:opacity-50">Reintentar recuperación del borrador guardado</button>}
    <button disabled={busy || recovering || recoveryFailed || Boolean(photoError) || name.trim().length < 2} className="w-full rounded-full bg-slate px-5 py-3.5 font-semibold text-white disabled:opacity-50">{busy ? "Preparando tu homenaje..." : recovering ? "Recuperando borrador..." : draftStarted ? "Reintentar y abrir vista previa" : "Crear mi vista previa gratis"}</button>
    <p className="text-xs leading-5 text-slate/50">El borrador y sus fotos son privados y se eliminan automáticamente después de 48 horas si no los vinculás a una cuenta.</p>
  </form>;
}
