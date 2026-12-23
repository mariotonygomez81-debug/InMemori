"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { RenderMemorialPanel } from "@/components/memorials/RenderMemorialPanel";
import { GraveLocationCapture } from "@/components/memorials/GraveLocationCapture";

type Memorial = {
  id: string; slug: string; category: "person" | "pet" | "historical";
  story_purpose: "memorial" | "personal_story" | "pet_profile" | "family_album" | "celebration" | "legacy";
  life_status: "alive" | "deceased" | "not_specified";
  full_name: string; birth_date: string | null; death_date: string | null;
  epitaph: string | null; biography_raw: string | null; biography_ai_enhanced: string | null;
  cemetery_name: string | null; grave_lat: number | null; grave_lng: number | null;
  grave_sector_notes: string | null;
};
type Photo = { id: string; storage_path: string; signedUrl: string | null };

function toSlug(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70);
}

export function EditMemorialForm({ memorial, initialPhotos, initialPendingPhotoCount = 0 }: { memorial: Memorial; initialPhotos: Photo[]; initialPendingPhotoCount?: number }) {
  const router = useRouter();
  const [fullName, setFullName] = useState(memorial.full_name);
  const [slug, setSlug] = useState(memorial.slug);
  const [category, setCategory] = useState(memorial.category);
  const [purpose, setPurpose] = useState(memorial.story_purpose);
  const [lifeStatus, setLifeStatus] = useState(memorial.life_status);
  const [birthDate, setBirthDate] = useState(memorial.birth_date ?? "");
  const [deathDate, setDeathDate] = useState(memorial.death_date ?? "");
  const [epitaph, setEpitaph] = useState(memorial.epitaph ?? "");
  const [biography, setBiography] = useState(memorial.biography_ai_enhanced ?? memorial.biography_raw ?? "");
  const [cemeteryName, setCemeteryName] = useState(memorial.cemetery_name ?? "");
  const [latitude, setLatitude] = useState(memorial.grave_lat?.toString() ?? "");
  const [longitude, setLongitude] = useState(memorial.grave_lng?.toString() ?? "");
  const [sectorNotes, setSectorNotes] = useState(memorial.grave_sector_notes ?? "");
  const [photos, setPhotos] = useState(initialPhotos);
  const [pendingPhotoCount, setPendingPhotoCount] = useState(initialPendingPhotoCount);
  useEffect(() => {
    setPhotos(initialPhotos);
    setPendingPhotoCount(initialPendingPhotoCount);
  }, [initialPhotos, initialPendingPhotoCount]);
  const [file, setFile] = useState<File | null>(null);
  const [fileInputVersion, setFileInputVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  useEffect(() => {
    if (!hasUnsavedChanges && !file && !busy) return;
    const warnBeforeLeave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const guardInternalNavigation = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement) || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const destination = new URL(anchor.href, window.location.href);
      if (destination.origin !== window.location.origin || destination.href === window.location.href) return;
      if (busy) {
        event.preventDefault();
        setError("Esperá a que termine la operación actual antes de salir del editor.");
        return;
      }
      if ((hasUnsavedChanges || file) && !window.confirm("Tenés cambios sin guardar o una fotografía seleccionada. ¿Querés salir y descartarlos?")) event.preventDefault();
    };
    window.addEventListener("beforeunload", warnBeforeLeave);
    document.addEventListener("click", guardInternalNavigation, true);
    return () => {
      window.removeEventListener("beforeunload", warnBeforeLeave);
      document.removeEventListener("click", guardInternalNavigation, true);
    };
  }, [hasUnsavedChanges, file, busy]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/memorials/" + memorial.id, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName, slug, category, story_purpose: purpose, life_status: lifeStatus,
          birth_date: birthDate || null, death_date: deathDate || null,
          epitaph: epitaph || null, biography: biography.trim() || null,
          cemetery_name: cemeteryName.trim() || null,
          grave_lat: latitude.trim() ? Number(latitude) : null,
          grave_lng: longitude.trim() ? Number(longitude) : null,
          grave_sector_notes: sectorNotes.trim() || null
        })
      });
      let result: { error?: string; memorial?: Partial<Memorial> & { is_preview_draft?: boolean; is_public?: boolean } };
      try { result = await response.json(); }
      catch {
        setError("La respuesta del servidor está incompleta. No podemos confirmar el guardado; tus cambios siguen pendientes.");
        return;
      }
      if (!response.ok) { setError(result.error || "No se pudo guardar. Tus cambios siguen pendientes."); return; }
      const saved = result.memorial;
      if (!saved || saved.id !== memorial.id || saved.is_preview_draft !== true || saved.is_public !== false ||
          typeof saved.full_name !== "string" || typeof saved.slug !== "string" || !saved.category ||
          !saved.story_purpose || !saved.life_status) {
        setError("El servidor no devolvió una confirmación válida del borrador. No se actualizaron los datos mostrados; volvé a consultar la historia antes de continuar.");
        return;
      }
      setFullName(saved.full_name);
      setSlug(saved.slug);
      setCategory(saved.category);
      setPurpose(saved.story_purpose);
      setLifeStatus(saved.life_status);
      setBirthDate(saved.birth_date ?? "");
      setDeathDate(saved.death_date ?? "");
      setEpitaph(saved.epitaph ?? "");
      setBiography(saved.biography_ai_enhanced ?? saved.biography_raw ?? "");
      setCemeteryName(saved.cemetery_name ?? "");
      setLatitude(saved.grave_lat === null ? "" : String(saved.grave_lat));
      setLongitude(saved.grave_lng === null ? "" : String(saved.grave_lng));
      setSectorNotes(saved.grave_sector_notes ?? "");
      setHasUnsavedChanges(false);
      setMessage("Cambios guardados y confirmados por el servidor. La vista muestra la versión persistida.");
      router.refresh();
    } catch { setError("No se pudo conectar con el servicio."); }
    finally { setBusy(false); }
  }

  async function uploadPhoto(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) { setError("Seleccioná una fotografía."); return; }
    if (photos.length >= 3) { setError("El máximo es de 3 fotografías."); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      const data = new FormData(); data.set("file", file);
      const response = await fetch("/api/memorials/" + memorial.id + "/photos", { method: "POST", body: data });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "No se pudo cargar la fotografía."); return; }
      if (!result || typeof result !== "object" || !result.media || typeof result.media.id !== "string") {
        setError("La respuesta no confirmó la fotografía. La galería no se marcará como actualizada; volvé a consultarla.");
        return;
      }
      setMessage("Fotografía recibida por el servidor. Actualizando la galería privada…"); setFile(null);
      setFileInputVersion(version => version + 1);
      router.refresh();
    } catch { setError("No se pudo conectar con el servicio de fotografías."); }
    finally { setBusy(false); }
  }

  const datesInvalid = Boolean(birthDate && deathDate && birthDate > deathDate);
  const gpsIncomplete = Boolean(latitude.trim()) !== Boolean(longitude.trim());
  const isRestingPlaceContext = lifeStatus === "deceased" && purpose === "memorial";
  const locationSectionTitle = isRestingPlaceContext ? "Lugar de descanso" : "Ubicación y referencias";
  const locationFieldLabel = isRestingPlaceContext ? "Cementerio" : "Lugar o espacio";
  const locationFieldPlaceholder = isRestingPlaceContext ? "Nombre del cementerio" : "Nombre del lugar (opcional)";
  const locationNotesLabel = isRestingPlaceContext ? "Sector, manzana y parcela" : "Zona, sector o indicaciones";
  const locationNotesPlaceholder = isRestingPlaceContext ? "Indicaciones para encontrar la sepultura..." : "Referencias para encontrar este lugar...";
  const isPet = category === "pet";
  const isLivingStory = lifeStatus === "alive";
  const birthDateLabel = isPet ? "Fecha de llegada o nacimiento" : "Fecha de nacimiento";
  const epitaphLabel = isLivingStory ? "Frase que lo/la representa" : isPet ? "Una frase sobre su huella" : "Frase o dedicatoria";
  const biographyLabel = isPet ? "Su personalidad y aventuras" : isLivingStory ? "Su historia en vida" : "Historia para compartir";
  const storySectionTitle = isPet ? "Su mundo y sus aventuras" : isLivingStory ? "Una vida en palabras" : "Palabras que permanecen";

  return (
    <div className="space-y-6 text-[#0F172A]">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <div>
              <p className="text-sm font-semibold text-amber-950">Tu historia, siempre privada</p>
              <p className="mt-1 text-xs leading-5 text-amber-900/80">Podés revisar los cambios antes de compartirlo. Nada se publica desde esta pantalla.</p>
              {hasUnsavedChanges && <p role="status" className="mt-2 text-xs font-semibold text-amber-950">Tenés cambios pendientes. Guardalos antes de abrir la vista previa.</p>}
            </div>
            <Link href={`/dashboard/memorials/${memorial.id}/preview`} onClick={event => { if (hasUnsavedChanges || file || busy) { event.preventDefault(); setError(busy ? "Esperá a que termine la operación actual antes de abrir la vista previa." : "Guardá los cambios pendientes o cargá la fotografía seleccionada antes de abrir la vista previa."); } }} className="inline-flex min-h-11 items-center rounded-full bg-[#0F172A] px-5 text-sm font-semibold text-white transition hover:bg-slate-700">Ver vista previa</Link>
          </div>

          <form onSubmit={save} onChange={() => setHasUnsavedChanges(true)} className="space-y-5">\n            <fieldset disabled={busy} className="contents">
            <section id="identidad" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#D97706]">01 · Identidad</p>
              <h2 className="mt-1 font-display text-2xl font-semibold">{isPet ? "¿Quién es este compañero?" : "¿De quién es esta historia?"}</h2>
              <div className="mt-5 space-y-4">
                <label className="block text-sm font-semibold">Nombre
                  <input required minLength={2} maxLength={120} value={fullName} onChange={e => setFullName(e.target.value)} className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base outline-none transition focus:border-[#D97706] focus:ring-2 focus:ring-amber-100" />
                </label>
                <label className="block text-sm font-semibold">Enlace de la historia
                  <span className="mt-1 block text-xs font-normal text-slate-500">Será parte de la dirección de tu homenaje.</span>
                  <div className="mt-2 flex min-h-12 items-center overflow-hidden rounded-xl border border-slate-300 focus-within:border-[#D97706]">
                    <span className="whitespace-nowrap bg-slate-50 px-3 py-3 text-xs text-slate-500">/m/</span>
                    <input required minLength={3} maxLength={80} value={slug} onChange={e => setSlug(toSlug(e.target.value))} className="min-w-0 flex-1 px-3 py-3 text-base outline-none" />
                  </div>
                </label>
                <label className="block text-sm font-semibold">Tipo de historia
                  <select value={purpose} onChange={e => setPurpose(e.target.value as Memorial["story_purpose"])} className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base"><option value="memorial">Homenaje</option><option value="personal_story">Historia personal</option><option value="pet_profile">Perfil de mascota</option><option value="family_album">Álbum familiar</option><option value="celebration">Celebración</option><option value="legacy">Legado</option></select>
                </label>
                <label className="block text-sm font-semibold">Estado vital
                  <select value={lifeStatus} onChange={e => setLifeStatus(e.target.value as Memorial["life_status"])} className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base"><option value="alive">Vivo/a</option><option value="deceased">Fallecido/a</option><option value="not_specified">Prefiero no indicarlo</option></select>
                  <span className="mt-1 block text-xs font-normal text-slate-500">Este dato permanece privado y no se publica en el perfil público.</span>
                </label>
                <label className="block text-sm font-semibold">Categoría
                  <select value={category} onChange={e => setCategory(e.target.value as Memorial["category"])} className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base">
                    <option value="person">Persona</option><option value="pet">Mascota</option><option value="historical">Figura histórica</option>
                  </select>
                </label>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label htmlFor="story-birth-date" className="block text-sm font-semibold">{birthDateLabel}
                    <input id="story-birth-date" type="date" value={birthDate} max={deathDate || undefined} aria-invalid={datesInvalid} aria-describedby={datesInvalid ? "story-date-order-error" : undefined} onChange={e => setBirthDate(e.target.value)} className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base" />
                  </label>
                  <label htmlFor="story-death-date" className="block text-sm font-semibold">Fallecimiento
                    <input id="story-death-date" type="date" value={deathDate} min={birthDate || undefined} aria-invalid={datesInvalid} aria-describedby={datesInvalid ? "story-date-order-error" : undefined} onChange={e => setDeathDate(e.target.value)} className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base" />
                  </label>
                </div>
                {datesInvalid && <p id="story-date-order-error" role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">La fecha de fallecimiento no puede ser anterior al nacimiento. Corregí cualquiera de las dos fechas para continuar.</p>}
              </div>
            </section>

            <section id="historia" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#D97706]">02 · Palabras que permanecen</p>
              <h2 className="mt-1 font-display text-2xl font-semibold">{storySectionTitle}</h2>
              <div className="mt-5 space-y-4">
                <label className="block text-sm font-semibold">{epitaphLabel}
                  <input id="story-epitaph" aria-describedby="story-epitaph-count" maxLength={180} value={epitaph} onChange={e => setEpitaph(e.target.value)} placeholder={isPet ? "Una frase sobre su huella" : isLivingStory ? "Una frase que lo/la representa" : "Una frase o dedicatoria"} className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 px-4 text-base" />
                  <span id="story-epitaph-count" aria-live="polite" className="mt-1 block text-right text-xs font-normal text-slate-500">{epitaph.length}/180 caracteres</span>
                </label>
                <label className="block text-sm font-semibold">{biographyLabel}
                  <span id="story-biography-help" className="mt-1 block text-xs font-normal leading-5 text-slate-500">Se muestra la versión actual de tu homenaje. Podés corregirla o ampliarla cuando quieras.</span>
                  <textarea id="story-biography" aria-describedby="story-biography-help story-biography-count" rows={8} maxLength={10000} value={biography} onChange={e => setBiography(e.target.value)} placeholder={isPet ? "Compartí sus costumbres, juegos, personalidad y aventuras..." : isLivingStory ? "Compartí momentos, aprendizajes y aquello que querés dejar registrado..." : "Compartí recuerdos, momentos y aquello que merece permanecer..."} className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-base leading-7" />
                  <span id="story-biography-count" aria-live="polite" className="mt-1 block text-right text-xs font-normal text-slate-500">{biography.length}/10.000 caracteres</span>
                </label>
              </div>
            </section>

            <section id="ubicacion" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#D97706]">03 · Ubicación</p>
              <h2 className="mt-1 font-display text-2xl font-semibold">{locationSectionTitle}</h2>
              <p className="mt-2 text-sm leading-6 text-slate-500">{isRestingPlaceContext ? "Si querés, indicá dónde se encuentra el lugar de descanso. Estos datos permanecen en el borrador privado." : "Podés agregar un lugar significativo o referencias para esta historia. La ubicación es opcional y permanece en el borrador privado."}</p>
              <div className="mt-5 space-y-4">
                <label className="block text-sm font-semibold">{locationFieldLabel}
                  <input maxLength={180} value={cemeteryName} onChange={e => setCemeteryName(e.target.value)} placeholder={locationFieldPlaceholder} className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 px-4 text-base" />
                </label>
                <GraveLocationCapture latitude={latitude} longitude={longitude} onChange={(nextLatitude, nextLongitude) => { setLatitude(nextLatitude); setLongitude(nextLongitude); }} disabled={busy} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block text-sm font-semibold">Latitud GPS
                    <input type="number" step="any" min="-90" max="90" value={latitude} onChange={e => setLatitude(e.target.value)} placeholder="-26.8241" className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 px-4 text-base" />
                  </label>
                  <label className="block text-sm font-semibold">Longitud GPS
                    <input type="number" step="any" min="-180" max="180" value={longitude} onChange={e => setLongitude(e.target.value)} placeholder="-65.2226" className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 px-4 text-base" />
                  </label>
                </div>
                {gpsIncomplete && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">Completá latitud y longitud juntas, o dejá ambas vacías.</p>}
                <label className="block text-sm font-semibold">{locationNotesLabel}
                  <textarea rows={3} maxLength={1000} value={sectorNotes} onChange={e => setSectorNotes(e.target.value)} placeholder={locationNotesPlaceholder} className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-base" />
                </label>
              </div>
            </section>

            <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur">
              <p className="hidden text-xs text-slate-500 sm:block">Tu borrador sigue siendo privado.</p>
              <button type="submit" disabled={busy || datesInvalid || gpsIncomplete} className="ml-auto inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[#0F172A] px-7 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto">{busy ? "Guardando cambios..." : "Guardar cambios"}</button>
            </div>
            </fieldset>\n          </form>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-4 py-3">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#D97706]">Vista rápida</p>
              <p className="mt-1 text-xs text-slate-500">Se actualiza mientras editás</p>
            </div>
            <div className="px-5 py-7 text-center">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#D97706]">{category === "pet" ? "En recuerdo de" : category === "historical" ? "Homenaje a" : "En memoria de"}</p>
              <h3 className="mt-3 break-words font-display text-2xl font-semibold">{fullName || "Nombre del homenaje"}</h3>
              {(birthDate || deathDate) && <p className="mt-3 text-xs text-slate-500">{birthDate || " "} {birthDate && deathDate ? "—" : ""} {deathDate || " "}</p>}
              {epitaph && <p className="mt-5 font-display text-base italic leading-7 text-slate-600">“{epitaph}”</p>}
              {biography && <p className="mt-5 line-clamp-5 whitespace-pre-wrap text-left text-sm leading-6 text-slate-600">{biography}</p>}
              {!biography && !epitaph && <p className="mt-5 text-sm text-slate-400">Tu historia aparecerá aquí.</p>}
            </div>
            <div className="border-t border-slate-100 px-4 py-3 text-center">
              <Link href={`/dashboard/memorials/${memorial.id}/preview`} onClick={event => { if (hasUnsavedChanges || file || busy) { event.preventDefault(); setError(busy ? "Esperá a que termine la operación actual antes de abrir la vista previa." : "Guardá los cambios pendientes o cargá la fotografía seleccionada antes de abrir la vista previa."); } }} className="text-sm font-semibold text-amber-800 hover:underline">Abrir vista previa completa →</Link>
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <h3 className="text-sm font-semibold">Contenido del borrador</h3>
            <div className="mt-3 flex items-center justify-between text-sm text-slate-600"><span>Fotografías listas</span><span className="font-semibold tabular-nums">{photos.length}/3</span></div>
            {pendingPhotoCount > 0 && <p className="mt-2 text-xs text-amber-800">{pendingPhotoCount} fotografía(s) en proceso.</p>}
          </div>
        </aside>
      </div>

      <section id="fotografias" aria-labelledby="photo-gallery-title" className="inmemori-photo-manager scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-[#D97706]">04 · Galería</p><h2 id="photo-gallery-title" className="mt-1 font-display text-2xl font-semibold">Fotografías</h2></div>
          <span className="text-sm text-slate-500">{photos.length} listas de 3{pendingPhotoCount > 0 ? ` · ${pendingPhotoCount} pendiente(s)` : ""}</span>
        </div>
        {pendingPhotoCount > 0 && <p role="status" className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{pendingPhotoCount} fotografía(s) todavía están en proceso. No se muestran como cargadas hasta que su almacenamiento quede confirmado. Actualizá esta página en unos minutos para consultar el estado.</p>}
        {photos.length > 0 && <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {photos.map(photo => <div key={photo.id} className="overflow-hidden rounded-xl border border-slate-200">
            {photo.signedUrl ? <img src={photo.signedUrl} alt="Fotografía del homenaje" className="aspect-square w-full object-cover" /> : <p className="p-3 text-xs">Imagen privada</p>}
          </div>)}
        </div>}
        {photos.length + pendingPhotoCount < 3 && <form onSubmit={uploadPhoto} className="mt-5 space-y-3 rounded-xl border border-dashed border-slate-300 p-4">
          <label className="block text-sm font-semibold">Agregar fotografía
            <span className="mt-1 block text-xs font-normal text-slate-500">JPG, PNG o WebP · máximo 5 MB</span>
            <input key={fileInputVersion} type="file" accept="image/jpeg,image/png,image/webp" aria-describedby="photo-upload-help" onChange={e => setFile(e.target.files?.[0] ?? null)} className="mt-3 block min-h-11 w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-slate-100 file:px-4 file:py-2 file:text-sm file:font-semibold" />\n            <span id="photo-upload-help" className="block text-xs leading-5 text-slate-600">La imagen se guarda en el espacio privado de esta historia. No se publica al cargarla.</span>\n            {file && <p role="status" className="rounded-lg bg-[#F1E8DA] px-3 py-2 text-xs font-medium text-[#34483D]">Archivo seleccionado: {file.name} · {(file.size / 1024 / 1024).toFixed(2)} MB. Todavía no se cargó; si salís, se descarta.</p>}
          </label>
          <button disabled={busy || !file} className="min-h-11 rounded-full border border-slate-300 px-5 text-sm font-semibold disabled:opacity-50">{busy ? "Procesando..." : "Cargar fotografía"}</button>
        </form>}
      </section>

      <RenderMemorialPanel memorialId={memorial.id} slug={memorial.slug} />
      {message && <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</p>}
      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
    </div>
  );
}
