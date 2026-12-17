"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function FreePreviewForm() {
  const router = useRouter();
  const [category, setCategory] = useState<"person" | "pet">("person");
  const [name, setName] = useState("");
  const [birth, setBirth] = useState("");
  const [death, setDeath] = useState("");
  const [epitaph, setEpitaph] = useState("");
  const [story, setStory] = useState("");
  const [photos, setPhotos] = useState<FileList | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (photos && photos.length > 3) { setError("Podés cargar hasta 3 fotografías."); return; }
    if (birth && death && birth > death) { setError("La fecha de fallecimiento no puede ser anterior al nacimiento."); return; }
    setBusy(true);
    try {
      const response = await fetch("/api/preview-drafts", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category, full_name: name, birth_date: birth || null, death_date: death || null, epitaph: epitaph || null, biography_raw: story || null })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "No se pudo crear el borrador.");
      for (const photo of Array.from(photos ?? [])) {
        const form = new FormData(); form.append("file", photo);
        const upload = await fetch(`/api/preview-drafts/${result.id}/photos`, { method: "POST", body: form });
        const uploaded = await upload.json();
        if (!upload.ok) throw new Error(uploaded.error || "No se pudo cargar una fotografía.");
      }
      router.push(`/preview/${result.id}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo crear la vista previa.");
    } finally { setBusy(false); }
  }

  return <form onSubmit={submit} className="space-y-4 rounded-3xl border border-slate/10 bg-white p-6 shadow-sm sm:p-8">
    <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-gold">Sin registro ni tarjeta</p><h2 className="mt-2 font-display text-2xl font-semibold">Crear vista previa gratis</h2><p className="mt-2 text-sm text-slate/60">Prepará un homenaje privado y mirá cómo quedaría antes de decidir.</p></div>
    <label className="block text-sm font-medium">¿A quién recordamos?
      <select value={category} onChange={e => setCategory(e.target.value as "person" | "pet")} className="mt-1 w-full rounded-xl border border-slate/15 bg-alabaster px-3 py-3"><option value="person">Persona</option><option value="pet">Mascota</option></select>
    </label>
    <label className="block text-sm font-medium">Nombre
      <input required minLength={2} maxLength={120} value={name} onChange={e => setName(e.target.value)} className="mt-1 w-full rounded-xl border border-slate/15 bg-alabaster px-3 py-3" placeholder="Nombre de la persona o mascota"/>
    </label>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block text-sm font-medium">Nacimiento (opcional)<input type="date" value={birth} onChange={e => setBirth(e.target.value)} className="mt-1 w-full rounded-xl border border-slate/15 bg-alabaster px-3 py-3"/></label>
      <label className="block text-sm font-medium">Fallecimiento (opcional)<input type="date" value={death} onChange={e => setDeath(e.target.value)} className="mt-1 w-full rounded-xl border border-slate/15 bg-alabaster px-3 py-3"/></label>
    </div>
    <label className="block text-sm font-medium">Epitafio (opcional)<input maxLength={180} value={epitaph} onChange={e => setEpitaph(e.target.value)} className="mt-1 w-full rounded-xl border border-slate/15 bg-alabaster px-3 py-3" placeholder="Una frase que lo/la represente"/></label>
    <label className="block text-sm font-medium">Su historia (opcional)<textarea rows={4} maxLength={10000} value={story} onChange={e => setStory(e.target.value)} className="mt-1 w-full rounded-xl border border-slate/15 bg-alabaster px-3 py-3" placeholder="Compartí recuerdos y momentos importantes..."/></label>
    <label className="block text-sm font-medium">Fotografías (hasta 3, JPG/PNG/WebP, 5 MB cada una)
      <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={e => setPhotos(e.target.files)} className="mt-2 block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-amber-50 file:px-4 file:py-2 file:font-semibold file:text-amber-900"/>
    </label>
    {photos && <p className="text-xs text-slate/55">{photos.length} fotografía(s) seleccionada(s).</p>}
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    <button disabled={busy || name.trim().length < 2} className="w-full rounded-full bg-slate px-5 py-3.5 font-semibold text-white disabled:opacity-50">{busy ? "Preparando tu homenaje..." : "Crear mi vista previa gratis"}</button>
    <p className="text-xs leading-5 text-slate/50">El borrador y sus fotos son privados y se eliminan automáticamente después de 48 horas si no los vinculás a una cuenta.</p>
  </form>;
}
