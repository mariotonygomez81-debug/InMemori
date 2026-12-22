"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

type Category = "person" | "pet" | "historical";
type StoryPurpose = "memorial" | "personal_story" | "pet_profile" | "family_album" | "celebration" | "legacy";
type LifeStatus = "alive" | "deceased" | "not_specified";

function toSlug(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 70);
}

export function CreateMemorialForm() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [category, setCategory] = useState<Category>("person");
  const [purpose, setPurpose] = useState<StoryPurpose>("memorial");
  const [lifeStatus, setLifeStatus] = useState<LifeStatus>("not_specified");
  const [birthDate, setBirthDate] = useState("");
  const [deathDate, setDeathDate] = useState("");
  const [epitaph, setEpitaph] = useState("");
  const [biography, setBiography] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");
    setFieldErrors({});

    try {
      const response = await fetch("/api/memorials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug,
          category,
          story_purpose: purpose,
          life_status: lifeStatus,
          full_name: fullName,
          birth_date: birthDate || null,
          death_date: deathDate || null,
          epitaph: epitaph || null,
          biography_raw: biography || null
        })
      });
      const result = await response.json();

      if (!response.ok) {
        setError(result.error || "No se pudo crear el borrador.");
        setFieldErrors(result.fields || {});
        return;
      }

      const memorialId = result.memorial?.id;
      if (typeof memorialId !== "string" || !memorialId) {
        setError("El servidor no confirmó el identificador del borrador. Revisá Mis historias antes de volver a enviarlo.");
        router.refresh();
        return;
      }

      setSuccess("La historia se guardó como borrador privado. Abriendo tu vista previa...");
      router.push(`/dashboard/memorials/${memorialId}/preview`);
      router.refresh();
    } catch {
      setError("No pudimos conectar con el servicio. Revisá tu conexión e intentá otra vez.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          ¿De quién es esta historia?
          <select value={category} onChange={(event) => setCategory(event.target.value as Category)} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3">
            <option value="person">Persona</option>
            <option value="pet">Mascota</option>
            <option value="historical">Figura histórica</option>
          </select>
        </label>
        <label className="block text-sm font-medium">
          Tipo de historia
          <select value={purpose} onChange={(event) => setPurpose(event.target.value as StoryPurpose)} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3">
            <option value="memorial">Homenaje</option><option value="personal_story">Historia personal</option><option value="pet_profile">Perfil de mascota</option><option value="family_album">Álbum familiar</option><option value="celebration">Celebración</option><option value="legacy">Legado</option>
          </select>
        </label>
        <label className="block text-sm font-medium">
          Estado vital
          <select value={lifeStatus} onChange={(event) => setLifeStatus(event.target.value as LifeStatus)} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3">
            <option value="alive">Vivo/a</option><option value="deceased">Fallecido/a</option><option value="not_specified">Prefiero no indicarlo</option>
          </select>
        </label>
        <label className="block text-sm font-medium">
          Nombre completo
          <input
            required
            minLength={2}
            maxLength={120}
            value={fullName}
            onChange={(event) => {
              const value = event.target.value;
              setFullName(value);
              if (!slugEdited) setSlug(toSlug(value));
            }}
            className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3"
            placeholder="Nombre de la persona o mascota"
          />
          {fieldErrors.full_name?.[0] && <span className="mt-1 block text-xs text-red-700">{fieldErrors.full_name[0]}</span>}
        </label>
      </div>

      <label className="block text-sm font-medium">
        Enlace de la historia
        <div className="mt-2 flex items-center rounded-xl border border-slate/15 bg-white px-3">
          <span className="text-sm text-slate/45">/m/</span>
          <input
            required
            minLength={3}
            maxLength={80}
            value={slug}
            onChange={(event) => {
              setSlugEdited(true);
              setSlug(toSlug(event.target.value));
            }}
            className="min-w-0 flex-1 bg-transparent px-2 py-3 outline-none"
            placeholder="nombre-del-homenaje"
          />
        </div>
        {fieldErrors.slug?.[0] && <span className="mt-1 block text-xs text-red-700">{fieldErrors.slug[0]}</span>}
        <span className="mt-1 block text-xs text-slate/50">Este enlace identificará la historia cuando decidas compartirla.</span>
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          Fecha de nacimiento (opcional)
          <input type="date" value={birthDate} onChange={(event) => setBirthDate(event.target.value)} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3" />
        </label>
        <label className="block text-sm font-medium">
          Fecha de fallecimiento (opcional)
          <input type="date" value={deathDate} onChange={(event) => setDeathDate(event.target.value)} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3" />
          {fieldErrors.death_date?.[0] && <span className="mt-1 block text-xs text-red-700">{fieldErrors.death_date[0]}</span>}
        </label>
      </div>

      <label className="block text-sm font-medium">
        Frase o epitafio (opcional)
        <input maxLength={180} value={epitaph} onChange={(event) => setEpitaph(event.target.value)} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3" placeholder="Una frase que lo/la represente" />
      </label>

      <label className="block text-sm font-medium">
        Su historia (opcional)
        <textarea maxLength={10000} rows={5} value={biography} onChange={(event) => setBiography(event.target.value)} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3" placeholder="Compartí recuerdos, momentos importantes y aquello que quieran conservar..." />
      </label>

      {success && <div role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{success}</div>}
      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
      <button type="submit" disabled={busy || !fullName.trim() || !slug.trim()} className="inline-flex w-full items-center justify-center rounded-full bg-slate px-6 py-3.5 font-semibold text-white transition hover:bg-slate/90 disabled:cursor-not-allowed disabled:opacity-50">
        {busy ? "Guardando homenaje..." : "Guardar borrador"}
      </button>
      <p className="text-xs leading-5 text-slate/50">Se guarda como borrador privado. No se publica ni cambia su visibilidad; podés decidir más adelante si compartirla.</p>
    </form>
  );
}
