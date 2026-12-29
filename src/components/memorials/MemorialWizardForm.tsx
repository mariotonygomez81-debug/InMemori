"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { slugifyMemorialName } from "@/lib/memorial-wizard";
import { GraveLocationCapture } from "@/components/memorials/GraveLocationCapture";

type WizardMemorial = {
  id: string; slug: string; category: "person" | "pet"; story_purpose: "memorial" | "personal_story" | "pet_profile" | "family_album" | "celebration" | "legacy"; life_status: "alive" | "deceased" | "not_specified"; full_name: string;
  birth_date: string | null; death_date: string | null; epitaph: string | null;
  biography_raw?: string | null; biography_ai_enhanced?: string | null;
  cemetery_name: string | null; grave_lat: number | null; grave_lng: number | null;
  grave_sector_notes: string | null;
};

export function MemorialWizardForm({ orderId, initialMemorial, published = false, initialBiography = "" }: {
  orderId: string; initialMemorial: WizardMemorial | null; published?: boolean; initialBiography?: string;
}) {
  const router = useRouter();
  const [memorialId, setMemorialId] = useState(initialMemorial?.id ?? null);
  const [category, setCategory] = useState<"person" | "pet">(initialMemorial?.category ?? "person");
  const [purpose, setPurpose] = useState<WizardMemorial["story_purpose"]>(initialMemorial?.story_purpose ?? "memorial");
  const [lifeStatus, setLifeStatus] = useState<WizardMemorial["life_status"]>(initialMemorial?.life_status ?? "not_specified");
  const [fullName, setFullName] = useState(initialMemorial?.full_name ?? "");
  const [slug, setSlug] = useState(initialMemorial?.slug ?? "");
  const [slugEdited, setSlugEdited] = useState(Boolean(initialMemorial));
  const [birthDate, setBirthDate] = useState(initialMemorial?.birth_date ?? "");
  const [deathDate, setDeathDate] = useState(initialMemorial?.death_date ?? "");
  const [epitaph, setEpitaph] = useState(initialMemorial?.epitaph ?? "");
  const [biography, setBiography] = useState(initialBiography);
  const [cemeteryName, setCemeteryName] = useState(initialMemorial?.cemetery_name ?? "");
  const [latitude, setLatitude] = useState(initialMemorial?.grave_lat?.toString() ?? "");
  const [longitude, setLongitude] = useState(initialMemorial?.grave_lng?.toString() ?? "");
  const [sectorNotes, setSectorNotes] = useState(initialMemorial?.grave_sector_notes ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    const details = {
      full_name: fullName,
      birth_date: birthDate || null, death_date: deathDate || null,
      epitaph: epitaph || null, cemetery_name: cemeteryName || null,
      grave_lat: latitude.trim() ? Number(latitude) : null,
      grave_lng: longitude.trim() ? Number(longitude) : null,
      grave_sector_notes: sectorNotes || null
    };
    const payload = published ? { ...details, biography: biography.trim() || null } : { category, slug, story_purpose: purpose, life_status: lifeStatus, ...details };
    try {
      const response = await fetch(
        published && memorialId ? `/api/memorials/${memorialId}/details` : memorialId ? `/api/memorials/${memorialId}/wizard` : `/api/orders/${orderId}/memorial`,
        { method: memorialId ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }
      );
      const result = await response.json();
      if (!response.ok) {
        const firstField = result.fields ? Object.values(result.fields).flat()[0] : null;
        setError(firstField ? String(firstField) : result.error || "No se pudo guardar el homenaje.");
        return;
      }
      if (result.memorialId) setMemorialId(result.memorialId);
      setMessage(published ? "Los datos del homenaje publicado se actualizaron. El enlace QR se mantuvo sin cambios." : "Los datos del homenaje se guardaron en un borrador privado. Podés continuar editándolo cuando quieras.");
      router.refresh();
    } catch {
      setError("No se pudo conectar con el servicio. Tus datos siguen en esta pantalla; intentá nuevamente.");
    } finally { setBusy(false); }
  }

  return (
    <form onSubmit={save} className="space-y-7">
      <fieldset disabled={busy} className="space-y-7">
      <div className="flex items-center gap-3 text-sm">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0F172A] font-semibold text-white">1</span>
        <div><p className="font-semibold">{published ? "Datos del homenaje" : "Identidad y recuerdo"}</p><p className="text-xs text-slate-500">{published ? "Los cambios se reflejan en el perfil público según tus permisos de publicación." : "Primer paso del asistente · borrador privado"}</p></div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block text-sm font-medium">¿A quién recordamos?
          <select value={category} disabled={published} onChange={e => { const next = e.target.value as "person" | "pet"; setCategory(next); if (next === "pet" && purpose === "personal_story") setPurpose("pet_profile"); if (next === "person" && purpose === "pet_profile") setPurpose("memorial"); }} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3 disabled:bg-slate-50 disabled:text-slate-500">
            <option value="person">Persona</option><option value="pet">Mascota</option>
          </select>
        </label>
        <label className="block text-sm font-medium">Nombre
          <input required minLength={2} maxLength={120} value={fullName} onChange={e => {
            setFullName(e.target.value); if (!slugEdited) setSlug(slugifyMemorialName(e.target.value));
          }} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3" placeholder="Nombre completo" />
        </label>
      </div>

      {!published && <div className="grid gap-5 rounded-2xl border border-slate/10 bg-[#FAF9F6] p-4 sm:grid-cols-2">
        <label className="block text-sm font-medium">Tipo de historia
          <select value={purpose} onChange={event => setPurpose(event.target.value as WizardMemorial["story_purpose"])} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3">
            <option value="memorial">Homenaje conmemorativo</option>
            {category === "person" ? <option value="personal_story">Historia personal</option> : <option value="pet_profile">Perfil de mascota</option>}
            <option value="family_album">Álbum familiar</option><option value="celebration">Celebración de vida</option><option value="legacy">Legado</option>
          </select>
        </label>
        <label className="block text-sm font-medium">Estado vital
          <select value={lifeStatus} onChange={event => setLifeStatus(event.target.value as WizardMemorial["life_status"])} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3">
            <option value="not_specified">Sin especificar</option><option value="alive">En vida</option><option value="deceased">Falleció</option>
          </select>
        </label>
        <p className="text-xs leading-5 text-slate-500 sm:col-span-2">Estos datos definen cómo se presenta la historia. No publican el contenido ni cambian su privacidad.</p>
      </div>}

      <label className="block text-sm font-medium">{published ? "Enlace QR (se conserva al editar)" : "Enlace corto del homenaje"}
        <div className="mt-2 flex items-center rounded-xl border border-slate/15 bg-white px-3">
          <span className="text-sm text-slate-400">/m/</span>
          <input required minLength={3} maxLength={80} value={slug} readOnly={published} onChange={e => {
            setSlugEdited(true); setSlug(slugifyMemorialName(e.target.value));
          }} className="min-w-0 flex-1 bg-transparent px-2 py-3 outline-none" placeholder="nombre-del-homenaje" />
        </div>
        <span className="mt-1 block text-xs text-slate-500">{published ? "El enlace existente no cambia para conservar el QR y los accesos compartidos." : "Debe ser único. Si ya está ocupado, podrás elegir otro."}</span>
      </label>

      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block text-sm font-medium">Fecha de nacimiento
          <input type="date" value={birthDate} onChange={e => setBirthDate(e.target.value)} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3" />
        </label>
        <label className="block text-sm font-medium">Fecha de fallecimiento
          <input type="date" value={deathDate} onChange={e => setDeathDate(e.target.value)} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3" />
        </label>
      </div>

      <label className="block text-sm font-medium">Epitafio o frase para recordar
        <input maxLength={180} value={epitaph} onChange={e => setEpitaph(e.target.value)} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3" placeholder="Una frase significativa (opcional)" />
      </label>

      {published && <section className="border-t border-slate/10 pt-6" aria-labelledby="published-biography-title">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#D97706]">Historia</p>
        <h2 id="published-biography-title" className="mt-1 font-display text-xl font-semibold">Actualizar la biografía</h2>
        <p className="mt-1 text-sm leading-6 text-slate-500">Podés corregir el texto que aparece en el perfil público. Esta edición no envía contenido a un proveedor de IA.</p>
        <label className="mt-4 block text-sm font-medium">Biografía visible
          <textarea rows={8} maxLength={6000} value={biography} onChange={event => setBiography(event.target.value)} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3 text-base leading-7" placeholder="Escribí la historia que querés compartir..." />
          <span className="mt-1 block text-right text-xs text-slate-500">{biography.length}/6.000 caracteres · mínimo 30 si completás el texto</span>
        </label>
      </section>}

      <div className="border-t border-slate/10 pt-6">
        <h2 className="font-display text-xl font-semibold">Ubicación de la sepultura</h2>
        <p className="mt-1 text-sm text-slate-500">Podés completar estos datos ahora o más adelante.</p>
        <label className="mt-4 block text-sm font-medium">Cementerio
          <input maxLength={180} value={cemeteryName} onChange={e => setCemeteryName(e.target.value)} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3" placeholder="Nombre del cementerio" />
        </label>
        <div className="mt-4">
          <GraveLocationCapture latitude={latitude} longitude={longitude} onChange={(nextLatitude, nextLongitude) => { setLatitude(nextLatitude); setLongitude(nextLongitude); }} disabled={busy} />
        </div>
        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          <label className="block text-sm font-medium">Latitud GPS
            <input type="number" step="any" min="-90" max="90" value={latitude} onChange={e => setLatitude(e.target.value)} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3" placeholder="-26.8241" />
          </label>
          <label className="block text-sm font-medium">Longitud GPS
            <input type="number" step="any" min="-180" max="180" value={longitude} onChange={e => setLongitude(e.target.value)} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3" placeholder="-65.2226" />
          </label>
        </div>
        <label className="mt-4 block text-sm font-medium">Sector, manzana, parcela y referencias
          <textarea rows={3} maxLength={1000} value={sectorNotes} onChange={e => setSectorNotes(e.target.value)} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3" placeholder="Indicaciones para encontrar la sepultura..." />
        </label>
      </div>

      {message && <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</p>}
      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">{published ? "Homenaje publicado · el enlace QR se conserva." : memorialId ? "Borrador vinculado a tu orden." : "Al guardar, el homenaje quedará vinculado a esta orden pagada."}</p>
        <button type="submit" disabled={busy || !fullName.trim() || !slug.trim()} className="rounded-full bg-[#0F172A] px-7 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
          {busy ? "Guardando..." : published ? "Guardar cambios publicados" : memorialId ? "Guardar cambios" : "Crear y guardar borrador"}
        </button>
      </div>
      <p className="text-xs leading-5 text-slate-500">Este paso no publica el homenaje, no genera contenido con IA y no inicia la cola de video.</p>
      </fieldset>
    </form>
  );
}
