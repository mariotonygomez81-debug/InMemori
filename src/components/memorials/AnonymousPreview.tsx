"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { buildPreviewRegistrationUrl } from "@/lib/commercial";

type Draft = {
  id: string; category: "person" | "pet"; story_purpose: "memorial" | "personal_story" | "pet_profile" | "family_album" | "celebration" | "legacy"; life_status: "alive" | "deceased" | "not_specified"; full_name: string; birth_date: string | null;
  death_date: string | null; epitaph: string | null; biography_raw: string | null;
  expires_at: string; photos: { id: string; url: string | null; sort_order: number }[];
  pending_photo_count?: number;
};

export function AnonymousPreview({ id }: { id: string }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState("");
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [recoveryLink, setRecoveryLink] = useState("");
  const [copyMessage, setCopyMessage] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setDraft(null);
    setRecoveryLink("");
    setCopyMessage("");
    (async () => {
      try {
        const recoveryToken = new URLSearchParams(window.location.hash.slice(1)).get("recover");
        if (recoveryToken) {
          const recovery = await fetch("/api/preview-drafts/" + id + "/recover", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token: recoveryToken }), cache: "no-store"
          });
          const recovered = await recovery.json();
          if (!recovery.ok) throw new Error(recovered.error || "El enlace de recuperación no es válido o venció.");
          if (active) setRecoveryLink(window.location.href);
        }
        const response = await fetch("/api/preview-drafts/" + id, { cache: "no-store" });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "No se pudo abrir la vista previa.");
        if (active) setDraft(result.draft as Draft);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Vista previa no disponible.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [id, retryAttempt]);

  if (error) return <main className="mx-auto max-w-xl px-5 py-20 text-center"><h1 className="font-display text-3xl">Vista previa no disponible</h1><p className="mt-3 text-sm text-slate/60">{error}</p><button type="button" disabled={loading} onClick={() => { setLoading(true); setError(""); setRetryAttempt(attempt => attempt + 1); }} className="mt-6 rounded-full bg-slate px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{loading ? "Reintentando..." : "Reintentar vista previa"}</button><Link href="/" className="mt-6 ml-4 inline-block font-semibold text-amber-800">Volver a InMemori</Link></main>;
  if (!draft || draft.id !== id) return <main className="grid min-h-screen place-items-center text-sm text-slate/60">{loading ? "Preparando tu vista previa privada..." : "Vista previa no disponible."}</main>;

  const fmt = (value: string | null) => value ? new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(value + "T00:00:00Z")) : null;
  const birth = fmt(draft.birth_date), death = fmt(draft.death_date);
  const hasIncompletePhotos = (draft.pending_photo_count ?? 0) > 0;
  const purposeLabels = { memorial: "Homenaje", personal_story: "Historia personal", pet_profile: "Perfil de mascota", family_album: "Álbum familiar", celebration: "Celebración", legacy: "Legado" } as const;
  const subjectIntro = draft.story_purpose === "memorial" && draft.life_status === "deceased"
    ? "En memoria de"
    : draft.story_purpose === "celebration" ? "Celebramos"
    : draft.story_purpose === "family_album" ? "Un álbum para"
    : draft.story_purpose === "legacy" ? "Legado de"
    : "La historia de";
  return <main className="min-h-screen bg-[#FAF9F6] text-[#0F172A]"><div className="mx-auto max-w-5xl px-4 py-6 sm:px-8">
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><Link href="/" className="text-sm font-semibold text-amber-800">← InMemori</Link><span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900">HISTORIA PRIVADA · TEMPORAL</span></div>
    <article className="overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-sm">
      <header className="px-6 py-14 text-center sm:px-16 sm:py-20"><p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#D97706]">{subjectIntro}</p><h1 className="mt-5 font-display text-4xl font-semibold sm:text-6xl">{draft.full_name}</h1><p className="mt-3 text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">{purposeLabels[draft.story_purpose]}</p>{(birth || death) && <p className="mt-5 text-sm text-slate-500">{birth ? (draft.category === "pet" ? "Llegada o nacimiento: " : "Nacimiento: ") + birth : ""}{birth && death ? " · " : ""}{death ? "Fallecimiento: " + death : ""}</p>}{draft.epitaph && <p className="mx-auto mt-8 max-w-2xl font-display text-xl italic text-slate-600">“{draft.epitaph}”</p>}<div className="mx-auto mt-10 h-px w-20 bg-[#D97706]/50"/></header>
      {draft.photos.length > 0 && <section className="border-t border-slate-100 px-5 py-8 sm:px-10"><h2 className="mb-5 text-center font-display text-2xl">{draft.story_purpose === "family_album" ? "Momentos compartidos" : "Recuerdos"}</h2><div className={draft.photos.length === 1 ? "mx-auto max-w-xl" : "grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5"}>{draft.photos.map((photo,i) => <figure key={photo.id} className="overflow-hidden rounded-2xl bg-slate-100">{photo.url ? <img src={photo.url} alt={`Fotografía ${i+1} de ${draft.full_name}`} className="aspect-[4/3] w-full object-cover"/> : <div className="aspect-[4/3]"/>}</figure>)}</div></section>}
      {draft.biography_raw && <section className="border-t border-slate-100 px-6 py-10 sm:px-16 sm:py-14"><h2 className="text-center font-display text-3xl">{draft.life_status === "alive" ? "Su historia hasta hoy" : "Su historia"}</h2><div className="mx-auto mt-7 max-w-2xl whitespace-pre-wrap text-base leading-8 text-slate-700">{draft.biography_raw}</div></section>}
      <footer className="border-t border-slate-100 px-6 py-7 text-center"><p className="font-display text-lg italic text-slate-500">Cada historia merece un lugar.</p><p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">INMEMORI · HISTORIAS Y RECUERDOS</p></footer>
    </article>
    {recoveryLink && <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="font-semibold">Guardar enlace de recuperación</h2>
      <p className="mt-1 text-sm leading-6 text-slate-600">Podés abrir este enlace en otro dispositivo durante las próximas 48 horas. Cualquiera que tenga el enlace podrá acceder a este borrador privado; compartilo solo con alguien de confianza.</p>
      <button type="button" onClick={() => { void navigator.clipboard.writeText(recoveryLink).then(() => setCopyMessage("Enlace copiado. Guardalo en un lugar privado.")).catch(() => setCopyMessage("No se pudo copiar. Copiá el enlace desde la barra de direcciones.")); }} className="mt-3 rounded-full bg-slate px-5 py-3 text-sm font-semibold text-white">Copiar enlace seguro</button>
      {copyMessage && <p role="status" className="mt-2 text-xs text-slate-600">{copyMessage}</p>}
    </section>}
    {hasIncompletePhotos ? <section role="status" className="mt-5 rounded-2xl border border-amber-300 bg-amber-50 p-5"><h2 className="font-semibold">Todavía hay fotografías sin confirmar</h2><p className="mt-1 text-sm leading-6 text-amber-950">{draft.pending_photo_count} fotografía(s) todavía no están listas para incluirse. Para no perder recuerdos ni intentar guardar un homenaje incompleto, volvé al formulario y reanudá la carga. Cuando estén confirmadas, podrás vincular el homenaje a tu cuenta.</p><Link href="/" className="mt-4 inline-flex rounded-full bg-slate px-5 py-3 text-sm font-semibold text-white">Volver y completar fotografías</Link></section> : <section className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-5"><h2 className="font-semibold">¿Querés conservar esta historia?</h2><p className="mt-1 text-sm leading-6 text-amber-950">Creá tu cuenta para vincular el borrador y sus fotografías. No vas a tener que volver a cargarlos.</p><Link href={buildPreviewRegistrationUrl(id)} className="mt-4 inline-flex rounded-full bg-slate px-5 py-3 text-sm font-semibold text-white">Crear cuenta y guardar</Link><p className="mt-3 text-sm text-amber-950">¿Ya tenés cuenta? <Link href={`/login?preview=${id}`} className="font-semibold underline">Ingresá para guardar este homenaje</Link>.</p><p className="mt-3 text-xs text-amber-900">Esta vista previa vence el {new Intl.DateTimeFormat("es-AR",{dateStyle:"medium",timeStyle:"short"}).format(new Date(draft.expires_at))}.</p><Link href="/#planes" className="mt-4 inline-block text-sm font-semibold text-amber-900 underline">Comparar planes sin perder este borrador</Link></section>}
  </div></main>;
}
