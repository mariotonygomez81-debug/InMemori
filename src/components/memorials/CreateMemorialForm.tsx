"use client";

import { FormEvent, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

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
  const searchParams = useSearchParams();
  const initialUniverse = searchParams.get("universe");
  const startsWithPetStory = initialUniverse === "pets";
  const startsWithLivingStory = initialUniverse === "living";
  const [fullName, setFullName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [category, setCategory] = useState<Category>(startsWithPetStory ? "pet" : "person");
  const [purpose, setPurpose] = useState<StoryPurpose>(startsWithPetStory ? "pet_profile" : startsWithLivingStory ? "personal_story" : "memorial");
  const [lifeStatus, setLifeStatus] = useState<LifeStatus>(startsWithPetStory || startsWithLivingStory ? "alive" : "not_specified");
  const [birthDate, setBirthDate] = useState("");
  const [deathDate, setDeathDate] = useState("");
  const [epitaph, setEpitaph] = useState("");
  const [biography, setBiography] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const completedBasics = Number(fullName.trim().length >= 2) + Number(slug.trim().length >= 3);
  const progressPercent = completedBasics * 50;
  const categoryLabel = category === "pet" ? "Mascota" : category === "historical" ? "Figura histórica" : "Persona";
  const isPet = category === "pet";
  const isLivingStory = lifeStatus === "alive";
  const subjectLabel = isPet ? "compañero/a" : category === "historical" ? "figura" : "persona";
  const purposeLabel = {
    memorial: "Homenaje",
    personal_story: "Historia personal",
    pet_profile: "Perfil de mascota",
    family_album: "Álbum familiar",
    celebration: "Celebración",
    legacy: "Legado"
  }[purpose];

  const datesInvalid = Boolean(birthDate && deathDate && birthDate > deathDate);
  const dateOrderError = "La fecha de fallecimiento no puede ser anterior al nacimiento.";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (datesInvalid) {
      setFieldErrors({ death_date: [dateOrderError] });
      setError("Revisá las fechas antes de guardar la historia.");
      return;
    }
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
      let result: { error?: string; fields?: Record<string, string[]>; memorial?: { id?: string; is_preview_draft?: boolean; is_public?: boolean }; alreadyCreated?: boolean };
      try { result = await response.json(); }
      catch {
        setError("El servidor respondió de forma incompleta. No podemos confirmar el guardado; revisá Mis historias antes de volver a enviar los datos.");
        router.refresh();
        return;
      }

      if (!response.ok) {
        setError(result.error || "No se pudo crear el borrador.");
        setFieldErrors(result.fields || {});
        return;
      }

      const memorialId = result.memorial?.id;
      if (typeof memorialId !== "string" || !memorialId || result.memorial?.is_preview_draft !== true || result.memorial?.is_public !== false) {
        setError("El servidor no confirmó el identificador del borrador ni su estado privado. No se mostrará como guardado; revisá Mis historias antes de volver a enviarlo.");
        router.refresh();
        return;
      }

      setSuccess(result.alreadyCreated
        ? "Recuperamos el borrador privado que ya se había guardado. No se creó una copia."
        : "La historia se guardó como borrador privado. Abriendo tu vista previa...");
      router.push(`/dashboard/memorials/${memorialId}/preview`);
      router.refresh();
    } catch {
      setError("No pudimos confirmar la respuesta. Tu borrador podría haberse guardado: revisá Mis historias antes de cambiar los datos. Si reintentás con los mismos datos y enlace, InMemori recuperará el borrador coincidente sin crear una copia.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="inmemori-create-form space-y-7">
      <section aria-label="Progreso de tu historia" className="rounded-[1.75rem] border border-[#A66B4B]/20 bg-[#F1E8DA] p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.16em] text-amber-800">Tu historia comienza acá</p>
            <p className="mt-1 text-sm text-slate-600">Completá los datos principales y después podrás sumar recuerdos.</p>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800">
            <span className="h-2 w-2 rounded-full bg-emerald-500" /> Borrador privado
          </span>
        </div>
        <div className="mt-4 flex items-center justify-between text-xs font-semibold text-slate-600">
          <span>Datos principales</span><span>{completedBasics}/2 completos</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-white">
          <div className="h-full rounded-full bg-[#D97706] transition-all duration-300" style={{ width: `${progressPercent}%` }} />
        </div>
      </section>
      <div>
        <h3 className="font-display text-2xl font-semibold tracking-tight text-[#17232B]">Identidad de la historia</h3>
        <p className="mt-1 text-xs leading-5 text-slate-500">{startsWithPetStory ? "Comenzamos con una historia para tu mascota. Podés cambiar cualquier elección antes de guardar." : startsWithLivingStory ? "Comenzamos con tu historia en vida. Podés cambiar cualquier elección antes de guardar." : "Elegí el universo de la historia y adaptaremos el lenguaje de edición a esa elección."}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          ¿De quién es esta historia?
          <select value={category} onChange={(event) => { const next = event.target.value as Category; setCategory(next); if (next === "pet") setPurpose("pet_profile"); else if (purpose === "pet_profile") setPurpose("personal_story"); }} className="mt-2 w-full rounded-2xl border border-[#17232B]/15 bg-[#FAF9F6] px-4 py-3.5 text-[#17232B] shadow-sm outline-none transition focus:border-[#A66B4B] focus:ring-2 focus:ring-[#A66B4B]/15">
            <option value="person">Persona</option>
            <option value="pet">Mascota</option>
            <option value="historical">Figura histórica</option>
          </select>
        </label>
        <label className="block text-sm font-medium">
          Tipo de historia
          <select value={purpose} onChange={(event) => setPurpose(event.target.value as StoryPurpose)} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3">
            <option value="memorial">Homenaje</option><option value="personal_story">Historia personal</option><option value="pet_profile" disabled={category !== "pet"}>Perfil de mascota</option><option value="family_album">Álbum familiar</option><option value="celebration">Celebración de vida</option><option value="legacy">Legado</option>
          </select>
        </label>
        <label className="block text-sm font-medium">
          Estado vital
          <select value={lifeStatus} onChange={(event) => setLifeStatus(event.target.value as LifeStatus)} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3">
            <option value="alive">Está viviendo su historia</option><option value="deceased">Su recuerdo permanece</option><option value="not_specified">Prefiero no indicarlo</option>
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
            placeholder={isPet ? "Nombre de tu compañero/a" : "Nombre de la persona"}
          />
          {fieldErrors.full_name?.[0] && <span className="mt-1 block text-xs text-red-700">{fieldErrors.full_name[0]}</span>}
        </label>
      </div>

      <div className="border-t border-slate-100 pt-5">
        <h3 className="text-base font-semibold text-slate-900">Enlace y fechas</h3>
        <p className="mt-1 text-xs leading-5 text-slate-500">El enlace queda reservado en tu borrador hasta que decidas compartir la historia.</p>
      </div>
      <label className="block text-sm font-medium">
        Enlace de la historia
        <div className="mt-2 flex items-center rounded-2xl border border-[#17232B]/15 bg-[#FAF9F6] px-4 focus-within:border-[#A66B4B] focus-within:ring-2 focus-within:ring-[#A66B4B]/15">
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
            className="min-w-0 flex-1 bg-transparent px-2 py-3.5 text-[#17232B] outline-none"
            placeholder="nombre-del-homenaje"
          />
        </div>
        {fieldErrors.slug?.[0] && <span className="mt-1 block text-xs text-red-700">{fieldErrors.slug[0]}</span>}
        <span className="mt-1 block text-xs text-slate/50">Este enlace identificará la historia cuando decidas compartirla.</span>
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          {isPet ? "Fecha de llegada o nacimiento (opcional)" : "Fecha de nacimiento (opcional)"}
          <input type="date" max={deathDate || undefined} value={birthDate} onChange={(event) => { setBirthDate(event.target.value); setFieldErrors(current => ({ ...current, death_date: [] })); setError(""); }} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3" />
        </label>
        <label className="block text-sm font-medium">
          Fecha de fallecimiento (opcional)
          <input type="date" min={birthDate || undefined} value={deathDate} aria-invalid={datesInvalid || Boolean(fieldErrors.death_date?.length)} onChange={(event) => { setDeathDate(event.target.value); setFieldErrors(current => ({ ...current, death_date: [] })); setError(""); }} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3" />
          {(datesInvalid || fieldErrors.death_date?.[0]) && <span role="alert" className="mt-1 block text-xs text-red-700">{dateOrderError}</span>}
        </label>
      </div>

      <label className="block text-sm font-medium">
        {isLivingStory ? "Frase que lo/la representa (opcional)" : isPet ? "Una frase sobre su huella (opcional)" : "Frase o dedicatoria (opcional)"}
        <input id="story-epitaph" aria-describedby="story-epitaph-counter" maxLength={180} value={epitaph} onChange={(event) => setEpitaph(event.target.value)} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3" placeholder="Una frase que lo/la represente" />
        <span id="story-epitaph-counter" className="mt-1 block text-right text-xs text-slate-500" aria-live="polite">{epitaph.length}/180 caracteres</span>
      </label>

      <div className="border-t border-slate-100 pt-5">
        <h3 className="text-base font-semibold text-slate-900">Recuerdos y dedicatoria</h3>
        <p className="mt-1 text-xs leading-5 text-slate-500">Podés completar estos textos ahora o volver más adelante.</p>
      </div>
      <label className="block text-sm font-medium">
        {isPet ? "Su personalidad y aventuras (opcional)" : isLivingStory ? "Momentos de su vida (opcional)" : "Su historia (opcional)"}
        <textarea id="story-biography" aria-describedby="story-biography-counter" maxLength={10000} rows={5} value={biography} onChange={(event) => setBiography(event.target.value)} className="mt-2 w-full rounded-xl border border-slate/15 bg-white px-3 py-3" placeholder={isPet ? "Contá cómo llegó a sus vidas, sus ocurrencias, juegos favoritos y los momentos que comparten..." : isLivingStory ? "Compartí experiencias, sueños, aprendizajes y momentos que quieras celebrar..." : "Compartí recuerdos, momentos importantes y aquello que quieran conservar..."} />
        <span id="story-biography-counter" className="mt-1 block text-right text-xs text-slate-500" aria-live="polite">{biography.length.toLocaleString("es-AR")} / 10.000 caracteres</span>
      </label>

      <section aria-label="Vista previa de la historia" className="overflow-hidden rounded-[2rem] border border-[#17232B]/10 bg-[#FAF9F6] shadow-[0_22px_65px_-45px_rgba(23,35,43,.5)]">
        <div className="border-b border-[#17232B]/10 bg-[#F1E8DA] px-5 py-4">
          <p className="text-[10px] font-bold uppercase tracking-[.18em] text-amber-800">Así va tomando forma</p>
        </div>
        <div className="px-5 py-6 text-center">
          <p className="text-xs font-semibold uppercase tracking-[.16em] text-amber-700">{categoryLabel} · {purposeLabel}</p>
          <h3 className="mt-3 break-words font-display text-2xl font-semibold text-slate-900">{fullName.trim() || "Nombre de tu historia"}</h3>
          {epitaph.trim() && <p className="mx-auto mt-3 max-w-xl font-display text-base italic leading-relaxed text-slate-600">“{epitaph.trim()}”</p>}
          <p className="mt-4 text-xs text-slate-400">/m/{slug || "tu-enlace"}</p>
          <p className="mt-3 inline-flex rounded-full bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800">Borrador privado · Solo vos podés verlo</p>
        </div>
      </section>
      {success && <div role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{success}</div>}
      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
      <button type="submit" disabled={busy || datesInvalid || !fullName.trim() || !slug.trim()} className="inline-flex min-h-14 w-full items-center justify-center rounded-full bg-[#17232B] px-6 py-4 font-bold text-[#FAF9F6] shadow-lg transition hover:-translate-y-0.5 hover:bg-[#263A43] disabled:cursor-not-allowed disabled:opacity-50">
        {busy ? "Guardando homenaje..." : "Guardar mi historia"}
      </button>
      <p className="text-xs leading-5 text-slate/50">Se guarda como borrador privado. No se publica ni cambia su visibilidad; podés decidir más adelante si compartirla.</p>
    </form>
  );
}
