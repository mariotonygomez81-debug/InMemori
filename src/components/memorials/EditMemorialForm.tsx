"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { RenderMemorialPanel } from "@/components/memorials/RenderMemorialPanel";

type Memorial = {
  id: string; slug: string; category: "person" | "pet" | "historical";
  full_name: string; birth_date: string | null; death_date: string | null;
  epitaph: string | null; biography_raw: string | null;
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
  const [birthDate, setBirthDate] = useState(memorial.birth_date ?? "");
  const [deathDate, setDeathDate] = useState(memorial.death_date ?? "");
  const [epitaph, setEpitaph] = useState(memorial.epitaph ?? "");
  const [biography, setBiography] = useState(memorial.biography_raw ?? "");
  const [photos] = useState(initialPhotos);
  const [pendingPhotoCount] = useState(initialPendingPhotoCount);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/memorials/" + memorial.id, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName, slug, category,
          birth_date: birthDate || null, death_date: deathDate || null,
          epitaph: epitaph || null, biography_raw: biography || null
        })
      });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "No se pudo guardar."); return; }
      setMessage("Cambios guardados correctamente."); router.refresh();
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
      setMessage("Fotografía cargada correctamente."); setFile(null);
      router.refresh();
      window.location.reload();
    } catch { setError("No se pudo conectar con el servicio de fotografías."); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 p-4">
        <p className="text-sm text-amber-950">Revisá cómo se verá tu homenaje sin publicarlo.</p>
        <Link href={`/dashboard/memorials/${memorial.id}/preview`} className="rounded-full bg-slate px-5 py-2.5 text-sm font-semibold text-white">Ver vista previa</Link>
      </div>
      <form onSubmit={save} className="space-y-5">
        <label className="block text-sm font-medium">Nombre
          <input required minLength={2} maxLength={120} value={fullName} onChange={e => setFullName(e.target.value)} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3" />
        </label>
        <label className="block text-sm font-medium">Enlace
          <input required minLength={3} maxLength={80} value={slug} onChange={e => setSlug(toSlug(e.target.value))} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3" />
        </label>
        <label className="block text-sm font-medium">Categoría
          <select value={category} onChange={e => setCategory(e.target.value as Memorial["category"])} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3">
            <option value="person">Persona</option><option value="pet">Mascota</option><option value="historical">Figura histórica</option>
          </select>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">Nacimiento
            <input type="date" value={birthDate} onChange={e => setBirthDate(e.target.value)} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3" />
          </label>
          <label className="block text-sm font-medium">Fallecimiento
            <input type="date" value={deathDate} onChange={e => setDeathDate(e.target.value)} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3" />
          </label>
        </div>
        <label className="block text-sm font-medium">Epitafio
          <input maxLength={180} value={epitaph} onChange={e => setEpitaph(e.target.value)} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3" />
        </label>
        <label className="block text-sm font-medium">Historia
          <textarea rows={6} maxLength={10000} value={biography} onChange={e => setBiography(e.target.value)} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3" />
        </label>
        <button disabled={busy} className="rounded-full bg-slate px-6 py-3 font-semibold text-white disabled:opacity-50">{busy ? "Guardando..." : "Guardar cambios"}</button>
      </form>

      <section className="border-t border-slate/10 pt-7">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-semibold">Fotografías</h2>
          <span className="text-sm text-slate/60">{photos.length} listas de 3{pendingPhotoCount > 0 ? ` · ${pendingPhotoCount} pendiente(s)` : ""}</span>
        </div>
        {pendingPhotoCount > 0 && <p role="status" className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{pendingPhotoCount} fotografía(s) todavía están en proceso. No se muestran como cargadas hasta que su almacenamiento quede confirmado. Actualizá esta página en unos minutos para consultar el estado.</p>}
        {photos.length > 0 && <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {photos.map(photo => <div key={photo.id} className="overflow-hidden rounded-xl border border-slate/10">
            {photo.signedUrl ? <img src={photo.signedUrl} alt="Fotografía del homenaje" className="aspect-square w-full object-cover" /> : <p className="p-3 text-xs">Imagen privada</p>}
          </div>)}
        </div>}
        {photos.length + pendingPhotoCount < 3 && <form onSubmit={uploadPhoto} className="mt-5 space-y-3">
          <label className="block text-sm font-medium">Agregar fotografía (JPG, PNG o WebP; máximo 5 MB)
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => setFile(e.target.files?.[0] ?? null)} className="mt-2 block w-full text-sm" />
          </label>
          <button disabled={busy || !file} className="rounded-full border border-slate/20 px-5 py-2.5 text-sm font-semibold disabled:opacity-50">{busy ? "Procesando..." : "Cargar fotografía"}</button>
        </form>}
      </section>
      <RenderMemorialPanel memorialId={memorial.id} />
      {message && <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</p>}
      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
    </div>
  );
}
