"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Archive, ArrowUpRight, RotateCcw, Search, SlidersHorizontal, X } from "lucide-react";
import MemorialFamilyManager from "@/components/memorials/MemorialFamilyManager";
import MemorialTimeCapsulesManager from "@/components/memorials/MemorialTimeCapsulesManager";
import MemorialCondolencesManager from "@/components/memorials/MemorialCondolencesManager";
import { OwnerQrPlatePanel } from "@/components/memorials/OwnerQrPlatePanel";

type Story = {
  id: string;
  order_id: string | null;
  slug: string;
  created_at: string;
  category: string;
  story_purpose: string | null;
  life_status: string | null;
  full_name: string;
  birth_date: string | null;
  death_date: string | null;
  epitaph: string | null;
  is_preview_draft: boolean;
  is_public: boolean;
  published_at: string | null;
  archived_at: string | null;
};

type StoryCollectionProps = {
  stories: Story[];
  initialHasMore: boolean;
  verifiedPaidOrderIds: string[];
  capsuleEligibleOrderIds: string[];
};

const purposeLabels: Record<string, string> = {
  memorial: "Homenaje",
  tribute: "Homenaje",
  personal_story: "Historia personal",
  pet_profile: "Perfil de mascota",
  family_album: "Álbum familiar",
  celebration: "Celebración",
  legacy: "Legado"
};

const categoryLabels: Record<string, string> = {
  person: "Persona",
  pet: "Mascota",
  historical: "Figura histórica"
};

function purposeLabel(value: string | null) {
  return value ? purposeLabels[value] ?? "Historia" : "Historia";
}

function formatStoryDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return value;
  const [, year, month, day] = match;
  return new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeZone: "UTC" })
    .format(new Date(Date.UTC(Number(year), Number(month) - 1, Number(day))));
}

function storyDateSummary(story: Story) {
  const birth = story.birth_date ? formatStoryDate(story.birth_date) : null;
  const death = story.death_date ? formatStoryDate(story.death_date) : null;
  if (birth && death) return birth + " — " + death;
  if (birth) return "Desde " + birth;
  return death;
}

function statusLabel(story: Story) {
  if (story.archived_at) return "Archivada";
  if (story.is_preview_draft && story.is_public) return "Estado inconsistente";
  if (story.is_preview_draft) return "Borrador privado";
  if (story.is_public) return "Publicado";
  return "Privada";
}

function statusDescription(story: Story) {
  if (story.archived_at) return "Este borrador está archivado. Podés recuperarlo cuando quieras; el contenido y sus fotografías siguen privados.";
  if (story.is_preview_draft && story.is_public) return "El estado recibido requiere revisión. No se muestran acciones de publicación desde esta tarjeta.";
  if (story.is_preview_draft) return "Solo vos podés revisar este borrador. Todavía no tiene una página pública.";
  if (story.is_public) return "La página está disponible públicamente. Podés abrirla y gestionar su publicación desde las herramientas habilitadas.";
  return "Esta historia no está disponible públicamente. Su contenido permanece fuera de la página pública.";
}

export function StoryCollection({ stories, initialHasMore, verifiedPaidOrderIds: initialVerifiedPaidOrderIds, capsuleEligibleOrderIds: initialCapsuleEligibleOrderIds }: StoryCollectionProps) {
  const [loadedStories, setLoadedStories] = useState(stories);
  const [verifiedPaidOrderIds, setVerifiedPaidOrderIds] = useState(initialVerifiedPaidOrderIds);
  const [capsuleEligibleOrderIds, setCapsuleEligibleOrderIds] = useState(initialCapsuleEligibleOrderIds);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [nextOffset, setNextOffset] = useState(stories.length);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState("");
  useEffect(() => {
    setLoadedStories(stories);
    setVerifiedPaidOrderIds(initialVerifiedPaidOrderIds);
    setCapsuleEligibleOrderIds(initialCapsuleEligibleOrderIds);
    setHasMore(initialHasMore);
    setNextOffset(stories.length);
  }, [stories, initialHasMore, initialVerifiedPaidOrderIds, initialCapsuleEligibleOrderIds]);
  const router = useRouter();
  const [isRefreshing, startRefresh] = useTransition();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState("newest");
  const [archiveBusyId, setArchiveBusyId] = useState<string | null>(null);
  const [archiveError, setArchiveError] = useState("");
  const [archiveNotice, setArchiveNotice] = useState("");
  async function loadMoreStories() {
    if (isLoadingMore || !hasMore) return;
    setIsLoadingMore(true); setLoadMoreError("");
    try {
      const response = await fetch(`/api/dashboard/stories?offset=${nextOffset}`, { cache: "no-store" });
      const payload = await response.json().catch(() => null) as { stories?: Story[]; verifiedPaidOrderIds?: string[]; capsuleEligibleOrderIds?: string[]; page?: { hasMore?: boolean; nextOffset?: number | null }; error?: string } | null;
      if (!response.ok || !payload || !Array.isArray(payload.stories) || !Array.isArray(payload.verifiedPaidOrderIds) || !Array.isArray(payload.capsuleEligibleOrderIds) || !payload.page) throw new Error(payload?.error || "No se pudo cargar la siguiente página.");
      setLoadedStories(current => { const ids = new Set(current.map(story => story.id)); return [...current, ...payload.stories!.filter(story => !ids.has(story.id))]; });
      setVerifiedPaidOrderIds(current => Array.from(new Set([...current, ...payload.verifiedPaidOrderIds!])));
      setCapsuleEligibleOrderIds(current => Array.from(new Set([...current, ...payload.capsuleEligibleOrderIds!])));
      setHasMore(payload.page.hasMore === true);
      setNextOffset(typeof payload.page.nextOffset === "number" ? payload.page.nextOffset : nextOffset + payload.stories.length);
    } catch (error) { setLoadMoreError(error instanceof Error ? error.message : "No se pudo cargar la siguiente página."); }
    finally { setIsLoadingMore(false); }
  }
  async function changeArchiveState(story: Story, action: "archive" | "restore") {
    if (action === "archive" && !window.confirm("¿Archivar este borrador privado? No se eliminará la historia ni sus fotografías.")) return;
    setArchiveBusyId(story.id); setArchiveError(""); setArchiveNotice("");
    try {
      const response = await fetch(`/api/memorials/${story.id}/archive`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) });
      const payload = await response.json().catch(() => null) as { error?: string; archived?: boolean } | null;
      if (!response.ok || payload?.archived !== (action === "archive")) throw new Error(payload?.error || "No se pudo actualizar el borrador.");
      setArchiveNotice(action === "archive" ? "Borrador archivado. Podés recuperarlo desde el filtro Archivadas." : "Borrador recuperado y disponible en tu biblioteca.");
      router.refresh();
    } catch (error) { setArchiveError(error instanceof Error ? error.message : "No se pudo actualizar el borrador."); }
    finally { setArchiveBusyId(null); }
  }
  const visibleStories = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("es-AR");
    return loadedStories.filter(story => {
      const searchableValues = [
        story.full_name,
        story.slug,
        story.birth_date ?? "",
        story.death_date ?? "",
        story.created_at,
        story.birth_date ? formatStoryDate(story.birth_date) : "",
        story.death_date ? formatStoryDate(story.death_date) : "",
        formatStoryDate(story.created_at),
        story.epitaph ?? "",
        purposeLabel(story.story_purpose),
        categoryLabels[story.category] ?? story.category
      ];
      const matchesQuery = !normalizedQuery || searchableValues
        .some(value => value.toLocaleLowerCase("es-AR").includes(normalizedQuery));
      const matchesFilter = filter === "all" ? !story.archived_at : filter === "archived" ? Boolean(story.archived_at) : !story.archived_at && ((filter === "draft" && story.is_preview_draft && !story.is_public) || (filter === "published" && story.is_public && !story.is_preview_draft) || (filter === "private" && !story.is_public && !story.is_preview_draft) || (filter === "review" && story.is_preview_draft && story.is_public));
      const matchesCategory = categoryFilter === "all" || story.category === categoryFilter;
      return matchesQuery && matchesFilter && matchesCategory;
    }).sort((a, b) => {
      if (sortOrder === "oldest" || sortOrder === "newest") {
        const aTime = Date.parse(a.created_at);
        const bTime = Date.parse(b.created_at);
        const difference = (Number.isFinite(aTime) ? aTime : 0) - (Number.isFinite(bTime) ? bTime : 0);
        return sortOrder === "oldest" ? difference : -difference;
      }
      return a.full_name.localeCompare(b.full_name, "es-AR", { sensitivity: "base" });
    });
  }, [loadedStories, query, filter, categoryFilter, sortOrder]);
  const libraryCounts = useMemo(() => ({
    status: {
      all: loadedStories.filter(story => !story.archived_at).length,
      archived: loadedStories.filter(story => Boolean(story.archived_at)).length,
      draft: loadedStories.filter(story => !story.archived_at && story.is_preview_draft && !story.is_public).length,
      published: loadedStories.filter(story => !story.archived_at && story.is_public && !story.is_preview_draft).length,
      private: loadedStories.filter(story => !story.archived_at && !story.is_public && !story.is_preview_draft).length,
      review: loadedStories.filter(story => !story.archived_at && story.is_preview_draft && story.is_public).length
    },
    category: {
      all: loadedStories.filter(story => !story.archived_at).length,
      person: loadedStories.filter(story => !story.archived_at && story.category === "person").length,
      pet: loadedStories.filter(story => !story.archived_at && story.category === "pet").length,
      historical: loadedStories.filter(story => !story.archived_at && story.category === "historical").length
    }
  }), [loadedStories]);
  const reviewCount = loadedStories.filter(story => !story.archived_at && story.is_preview_draft && story.is_public).length;
  const hasActiveCriteria = Boolean(query.trim()) || filter !== "all" || categoryFilter !== "all" || sortOrder !== "newest";
  const resetLibraryView = () => {
    setQuery("");
    setFilter("all");
    setCategoryFilter("all");
    setSortOrder("newest");
  };

  return (
    <div className="inmemori-story-library">
      <div className="inmemori-story-controls mt-6 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto_auto]">
        <div className="flex min-w-0 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-sm focus-within:border-amber-600 focus-within:ring-2 focus-within:ring-amber-100">
          <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2">
            <Search size={17} className="shrink-0 text-slate-400" aria-hidden="true" />
            <span className="sr-only">Buscar historias</span>
            <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Buscar personas, mascotas, historias o enlaces" className="min-w-0 flex-1 bg-transparent py-2 outline-none placeholder:text-slate-400" />
          </label>
          {query.length > 0 && (
            <button type="button" onClick={() => setQuery("")} aria-label="Limpiar búsqueda de historias"
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600">
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>
        <label className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm">
          <SlidersHorizontal size={16} className="text-slate-400" aria-hidden="true" />
          <span className="sr-only">Filtrar historias</span>
          <select value={filter} onChange={event => setFilter(event.target.value)} className="min-w-32 bg-transparent py-2 font-semibold text-slate-700 outline-none">
            <option value="all">Activas ({libraryCounts.status.all})</option>
            <option value="archived">Archivadas ({libraryCounts.status.archived})</option>
            <option value="draft">Borradores ({libraryCounts.status.draft})</option>
            <option value="published">Publicadas ({libraryCounts.status.published})</option>
            <option value="private">Privadas ({libraryCounts.status.private})</option>
            <option value="review">Requieren revisión ({libraryCounts.status.review})</option>
          </select>
        </label>
        <label className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm">
          <span className="sr-only">Filtrar por tipo de historia</span>
          <select value={categoryFilter} onChange={event => setCategoryFilter(event.target.value)} className="min-w-32 bg-transparent py-2 font-semibold text-slate-700 outline-none">
            <option value="all">Todos los tipos ({libraryCounts.category.all})</option>
            <option value="person">Personas ({libraryCounts.category.person})</option>
            <option value="pet">Mascotas ({libraryCounts.category.pet})</option>
            <option value="historical">Figuras históricas ({libraryCounts.category.historical})</option>
          </select>
        </label>
        <label className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm">
          <span className="sr-only">Ordenar historias</span>
          <select value={sortOrder} onChange={event => setSortOrder(event.target.value)} className="min-w-32 bg-transparent py-2 font-semibold text-slate-700 outline-none">
            <option value="newest">Más recientes</option>
            <option value="oldest">Más antiguas</option>
            <option value="name">Nombre A–Z</option>
          </select>
        </label>
        <button type="button" onClick={() => startRefresh(() => router.refresh())} disabled={isRefreshing}
          aria-label="Actualizar estados de mis historias" aria-busy={isRefreshing}
          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#17232B]/15 bg-white px-4 text-sm font-semibold text-[#17232B] transition hover:bg-[#F7F3EB] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 disabled:cursor-wait disabled:opacity-60">
          {isRefreshing ? "Actualizando…" : "Actualizar estados"}
        </button>
      </div>

      {archiveError && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{archiveError}</p>}
      {archiveNotice && <p role="status" className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{archiveNotice}</p>}
      <p className="mt-3 text-xs text-slate-500" aria-live="polite">
        Mostrando {visibleStories.length} de {filter === "archived" ? libraryCounts.status.archived : libraryCounts.status.all} {loadedStories.length === 1 ? "historia" : "historias"}
      </p>
      {hasActiveCriteria && (
        <div className="mt-2 flex justify-end">
          <button type="button" onClick={resetLibraryView} className="inline-flex min-h-10 items-center justify-center rounded-lg px-3 text-sm font-semibold text-amber-800 underline decoration-amber-700/50 underline-offset-4 transition hover:bg-amber-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700">
            Restablecer búsqueda, filtros y orden
          </button>
        </div>
      )}

      {reviewCount > 0 && filter !== "review" && (
        <div role="status" className="mt-4 flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm leading-6 text-amber-950">
            <span className="font-semibold">{reviewCount} {reviewCount === 1 ? "historia requiere" : "historias requieren"} revisión.</span>{" "}
            El estado recibido es contradictorio. Revisá estos registros antes de tomar cualquier decisión; no se modificaron ni publicaron automáticamente.
          </p>
          <button type="button" onClick={() => { setQuery(""); setCategoryFilter("all"); setFilter("review"); }} className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-amber-300 bg-white px-4 py-2 text-sm font-semibold text-amber-900 transition hover:bg-amber-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700">
            Ver historias para revisar
          </button>
        </div>
      )}

      {visibleStories.length ? (
        <ul className="mt-4 grid gap-4">
          {visibleStories.map(story => (
            <li key={story.id} className="inmemori-story-card group relative min-w-0 overflow-hidden rounded-[1.75rem] border border-[#17232B]/10 bg-[#FAF9F6] p-5 transition duration-300 hover:-translate-y-0.5 hover:border-[#A66B4B]/50 hover:shadow-[0_22px_60px_-38px_rgba(23,35,43,.5)] sm:p-7">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#17232B]/10 pb-5">
                <div className="min-w-0">
                  <p className="mb-2 text-[10px] font-extrabold uppercase tracking-[.22em] text-[#A66B4B]">{categoryLabels[story.category] ?? story.category} · {purposeLabel(story.story_purpose)}</p><h3 className="truncate font-display text-2xl font-semibold tracking-tight text-[#17232B] sm:text-3xl">{story.full_name}</h3>
                  <p className="mt-2 text-sm text-[#687078]">{story.category === "pet" ? "Su mundo, sus aventuras y los momentos que compartieron." : story.story_purpose === "personal_story" ? "Tu recorrido, contado con tus propias palabras." : story.story_purpose === "family_album" ? "Un álbum para reunir recuerdos y generaciones." : "Tu historia, conservada en InMemori."}</p>
                  {storyDateSummary(story) && <p className="mt-2 text-xs font-medium text-[#687078]"><span className="sr-only">Fechas de la historia: </span>{storyDateSummary(story)}</p>}
                  <p className="mt-1 text-xs text-[#687078]"><span className="sr-only">Fecha de creación: </span>En tu biblioteca desde {formatStoryDate(story.created_at)}</p>
                  <p className="mt-2 truncate text-[11px] font-medium tracking-wide text-[#8B8175]">
                  {story.is_public && !story.is_preview_draft ? `inmemori.ar/m/${story.slug}` : `Identificador privado · ${story.slug}`}
                </p>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${story.archived_at ? "bg-slate-100 text-slate-600" : story.is_preview_draft ? "bg-amber-50 text-amber-800" : story.is_public ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
                  {statusLabel(story)}
                </span>
                <p className="mt-4 text-xs leading-5 text-slate-600" role="status">{statusDescription(story)}</p>
              </div>

              {story.is_preview_draft && !story.is_public && !story.archived_at && (
                <div className="mt-5 flex flex-wrap gap-x-5 gap-y-3">
                  {story.order_id ? <Link href={`/dashboard/create/${story.order_id}`} className="text-sm font-semibold text-amber-800 hover:underline">Continuar asistente</Link> : <Link href={`/dashboard/memorials/${story.id}`} className="text-sm font-semibold text-amber-800 hover:underline">Editar historia</Link>}
                  <Link href={`/dashboard/memorials/${story.id}/preview`} className="text-sm font-semibold text-slate-700 hover:underline">Vista previa privada</Link>
                </div>
              )}
              {story.is_preview_draft && !story.is_public && !story.order_id && (
                <div className="mt-5 flex flex-wrap gap-3">
                  {story.archived_at ? <button type="button" onClick={() => changeArchiveState(story, "restore")} disabled={archiveBusyId === story.id} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-emerald-700/30 bg-white px-4 py-2 text-sm font-semibold text-emerald-800 disabled:opacity-50"><RotateCcw size={15} aria-hidden="true" />{archiveBusyId === story.id ? "Recuperando…" : "Recuperar borrador"}</button> : <button type="button" onClick={() => changeArchiveState(story, "archive")} disabled={archiveBusyId === story.id} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"><Archive size={15} aria-hidden="true" />{archiveBusyId === story.id ? "Archivando…" : "Archivar borrador"}</button>}
                </div>
              )}
              {story.is_public && !story.is_preview_draft && (
                <div className="mt-5">
                  <Link href={`/m/${story.slug}`} className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#0F172A] px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600">
                    Abrir historia pública <ArrowUpRight size={15} aria-hidden="true" className="ml-2" />
                  </Link>
                </div>
              )}
              {story.order_id && verifiedPaidOrderIds.includes(story.order_id) && !story.is_preview_draft && (
                <div className="mt-2">
                  <Link href={`/dashboard/create/${story.order_id}`} className="inline-flex min-h-10 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600">Administrar historia</Link>
                </div>
              )}
              {story.order_id && verifiedPaidOrderIds.includes(story.order_id) && !story.is_preview_draft && <OwnerQrPlatePanel memorialId={story.id} />}
              {story.epitaph && <p className="mt-5 border-l-2 border-[#A66B4B] pl-4 font-display text-base italic leading-7 text-[#58636A]">{story.epitaph}</p>}
              {story.is_public && !story.is_preview_draft && <MemorialFamilyManager memorialId={story.id} />}
              {story.order_id && capsuleEligibleOrderIds.includes(story.order_id) && <MemorialTimeCapsulesManager memorialId={story.id} published={Boolean(story.is_public && !story.is_preview_draft && story.published_at)} />}
              <MemorialCondolencesManager memorialId={story.id} published={Boolean(story.is_public && !story.is_preview_draft && story.published_at)} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="inmemori-story-empty mt-4 rounded-xl border border-dashed border-slate-300 bg-[#F7F3EB] p-6 text-center">
          <p className="text-sm font-semibold text-slate-800">{loadedStories.length ? "No encontramos historias con esos filtros." : "Todavía no creaste historias."}</p>
          <p className="mt-1 text-xs text-slate-500">{loadedStories.length ? "Probá con otro nombre o cambiá el estado seleccionado." : "Tus borradores privados y las historias publicadas aparecerán acá."}</p>
        </div>
      )}
      {hasMore && <div className="mt-6 flex flex-col items-center gap-2">
        <p className="text-xs text-slate-500" aria-live="polite">Mostrando {loadedStories.length} historias cargadas. Puede haber más en tu biblioteca.</p>
        <button type="button" onClick={loadMoreStories} disabled={isLoadingMore} aria-busy={isLoadingMore} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#17232B]/20 bg-white px-5 py-3 text-sm font-semibold text-[#17232B] transition hover:bg-[#F7F3EB] disabled:cursor-wait disabled:opacity-60">{isLoadingMore ? "Cargando historias…" : "Cargar más historias"}</button>
        {loadMoreError && <p role="alert" className="text-sm text-red-700">{loadMoreError}</p>}
      </div>}
      {!hasMore && loadedStories.length > 0 && <p className="mt-5 text-center text-xs text-slate-500" aria-live="polite">Se cargaron todas las historias de tu biblioteca.</p>}
    </div>
  );
}
