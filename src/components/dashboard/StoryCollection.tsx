"use client";

import { useEffect, useRef, useState, useTransition } from "react";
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
  initialTotalCount: number | null;
  initialReviewCount: number | null;
  verifiedPaidOrderIds: string[];
  capsuleEligibleOrderIds: string[];
};

type LibraryFilters = { query: string; status: string; category: string; sort: string };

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

function lifeStatusLabel(value: string | null) {
  if (value === "alive") return "En vida";
  if (value === "deceased") return "Falleció";
  return "Estado vital no indicado";
}

function lifeStatusTone(value: string | null) {
  if (value === "alive") return "border-sky-200 bg-sky-50 text-sky-800";
  if (value === "deceased") return "border-stone-200 bg-stone-100 text-stone-700";
  return "border-slate-200 bg-white text-slate-600";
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

export function StoryCollection({ stories, initialHasMore, initialTotalCount, initialReviewCount, verifiedPaidOrderIds: initialVerifiedPaidOrderIds, capsuleEligibleOrderIds: initialCapsuleEligibleOrderIds }: StoryCollectionProps) {
  const router = useRouter();
  const [isRefreshing, startRefresh] = useTransition();
  const storiesRequestId = useRef(0);
  const [loadedStories, setLoadedStories] = useState(stories);
  const [verifiedPaidOrderIds, setVerifiedPaidOrderIds] = useState(initialVerifiedPaidOrderIds);
  const [capsuleEligibleOrderIds, setCapsuleEligibleOrderIds] = useState(initialCapsuleEligibleOrderIds);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [nextOffset, setNextOffset] = useState(stories.length);
  const [totalCount, setTotalCount] = useState<number | null>(initialTotalCount);
  const [reviewCount, setReviewCount] = useState<number | null>(initialReviewCount);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState("");
  const [searchError, setSearchError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState("newest");
  const [appliedFilters, setAppliedFilters] = useState<LibraryFilters>({ query: "", status: "all", category: "all", sort: "newest" });
  const [archiveBusyId, setArchiveBusyId] = useState<string | null>(null);
  const [archiveError, setArchiveError] = useState("");
  const [archiveNotice, setArchiveNotice] = useState("");
  const [pendingArchiveStory, setPendingArchiveStory] = useState<Story | null>(null);
  const archiveCancelRef = useRef<HTMLButtonElement | null>(null);
  const archiveTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!pendingArchiveStory) {
      if (archiveTriggerRef.current?.isConnected) archiveTriggerRef.current.focus();
      return;
    }
    archiveCancelRef.current?.focus();
    function handleDialogKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setPendingArchiveStory(null);
        return;
      }
      if (event.key !== "Tab") return;
      const dialog = document.getElementById("archive-story-dialog");
      const focusable = dialog?.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    window.addEventListener("keydown", handleDialogKeyDown);
    return () => window.removeEventListener("keydown", handleDialogKeyDown);
  }, [pendingArchiveStory]);

  useEffect(() => {
    storiesRequestId.current += 1;
    setLoadedStories(stories);
    setVerifiedPaidOrderIds(initialVerifiedPaidOrderIds);
    setCapsuleEligibleOrderIds(initialCapsuleEligibleOrderIds);
    setHasMore(initialHasMore);
    setNextOffset(stories.length);
    setTotalCount(initialTotalCount);
    setReviewCount(initialReviewCount);
    setIsLoadingMore(false);
    setIsSearching(false);
    setLoadMoreError("");
    setSearchError("");
    setQuery("");
    setFilter("all");
    setCategoryFilter("all");
    setSortOrder("newest");
    setAppliedFilters({ query: "", status: "all", category: "all", sort: "newest" });
  }, [stories, initialHasMore, initialTotalCount, initialReviewCount, initialVerifiedPaidOrderIds, initialCapsuleEligibleOrderIds]);

  async function searchStories(nextQuery = query, nextStatus = filter, nextCategory = categoryFilter, nextSort = sortOrder) {
    const requestId = ++storiesRequestId.current;
    const filters: LibraryFilters = { query: nextQuery.trim(), status: nextStatus, category: nextCategory, sort: nextSort };
    setIsSearching(true);
    setIsLoadingMore(false);
    setSearchError("");
    setLoadMoreError("");
    try {
      const params = new URLSearchParams({ offset: "0", status: filters.status, category: filters.category, sort: filters.sort });
      if (filters.query) params.set("q", filters.query);
      const response = await fetch("/api/dashboard/stories?" + params.toString(), { cache: "no-store" });
      const payload = await response.json().catch(() => null) as {
        stories?: Story[];
        verifiedPaidOrderIds?: string[];
        capsuleEligibleOrderIds?: string[];
        reviewCount?: number | null;
        page?: { hasMore?: boolean; nextOffset?: number | null; totalCount?: number | null };
        error?: string;
      } | null;
      if (!response.ok || !payload || !Array.isArray(payload.stories) || !Array.isArray(payload.verifiedPaidOrderIds) || !Array.isArray(payload.capsuleEligibleOrderIds) || !payload.page) {
        throw new Error(payload?.error || "No se pudo buscar en tu biblioteca.");
      }
      if (requestId !== storiesRequestId.current) return;
      setLoadedStories(payload.stories);
      setVerifiedPaidOrderIds(payload.verifiedPaidOrderIds);
      setCapsuleEligibleOrderIds(payload.capsuleEligibleOrderIds);
      setHasMore(payload.page.hasMore === true);
      setNextOffset(typeof payload.page.nextOffset === "number" ? payload.page.nextOffset : payload.stories.length);
      setTotalCount(typeof payload.page.totalCount === "number" ? payload.page.totalCount : null);
      setReviewCount(typeof payload.reviewCount === "number" ? payload.reviewCount : null);
      setAppliedFilters(filters);
    } catch (error) {
      if (requestId === storiesRequestId.current) setSearchError(error instanceof Error ? error.message : "No se pudo buscar en tu biblioteca.");
    } finally {
      if (requestId === storiesRequestId.current) setIsSearching(false);
    }
  }

  async function loadMoreStories() {
    if (isLoadingMore || isSearching || !hasMore) return;
    const requestId = storiesRequestId.current;
    setIsLoadingMore(true); setLoadMoreError("");
    try {
      const params = new URLSearchParams({
        offset: String(nextOffset),
        status: appliedFilters.status,
        category: appliedFilters.category,
        sort: appliedFilters.sort
      });
      if (appliedFilters.query) params.set("q", appliedFilters.query);
      const response = await fetch("/api/dashboard/stories?" + params.toString(), { cache: "no-store" });
      const payload = await response.json().catch(() => null) as {
        stories?: Story[];
        verifiedPaidOrderIds?: string[];
        capsuleEligibleOrderIds?: string[];
        reviewCount?: number | null;
        page?: { hasMore?: boolean; nextOffset?: number | null; totalCount?: number | null };
        error?: string;
      } | null;
      if (!response.ok || !payload || !Array.isArray(payload.stories) || !Array.isArray(payload.verifiedPaidOrderIds) || !Array.isArray(payload.capsuleEligibleOrderIds) || !payload.page) {
        throw new Error(payload?.error || "No se pudo cargar la siguiente página.");
      }
      if (requestId !== storiesRequestId.current) return;
      setLoadedStories(current => { const ids = new Set(current.map(story => story.id)); return [...current, ...payload.stories!.filter(story => !ids.has(story.id))]; });
      setVerifiedPaidOrderIds(current => Array.from(new Set([...current, ...payload.verifiedPaidOrderIds!])));
      setCapsuleEligibleOrderIds(current => Array.from(new Set([...current, ...payload.capsuleEligibleOrderIds!])));
      setHasMore(payload.page.hasMore === true);
      setNextOffset(typeof payload.page.nextOffset === "number" ? payload.page.nextOffset : nextOffset + payload.stories.length);
      setTotalCount(typeof payload.page.totalCount === "number" ? payload.page.totalCount : totalCount);
      setReviewCount(typeof payload.reviewCount === "number" ? payload.reviewCount : reviewCount);
    } catch (error) {
      if (requestId === storiesRequestId.current) setLoadMoreError(error instanceof Error ? error.message : "No se pudo cargar la siguiente página.");
    } finally {
      if (requestId === storiesRequestId.current) setIsLoadingMore(false);
    }
  }

  async function changeArchiveState(story: Story, action: "archive" | "restore") {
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
  const visibleStories = loadedStories;
  const hasActiveCriteria = Boolean(query.trim()) || filter !== "all" || categoryFilter !== "all" || sortOrder !== "newest";
  const hasUnappliedChanges = query.trim() !== appliedFilters.query || filter !== appliedFilters.status || categoryFilter !== appliedFilters.category || sortOrder !== appliedFilters.sort;
  const resetLibraryView = () => {
    setQuery("");
    setFilter("all");
    setCategoryFilter("all");
    setSortOrder("newest");
    void searchStories("", "all", "all", "newest");
  };

  return (
    <div className="inmemori-story-library">
      {pendingArchiveStory && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#17232B]/55 p-4" onMouseDown={event => { if (event.target === event.currentTarget) setPendingArchiveStory(null); }}>
          <div id="archive-story-dialog" role="alertdialog" aria-modal="true" aria-labelledby="archive-story-title" aria-describedby="archive-story-description" className="w-full max-w-md rounded-2xl border border-[#17232B]/10 bg-[#FAF9F6] p-6 shadow-2xl">
            <p className="text-xs font-bold uppercase tracking-[.16em] text-amber-700">Tu biblioteca personal</p>
            <h2 id="archive-story-title" className="mt-2 font-display text-xl font-semibold text-[#17232B]">¿Archivar este borrador?</h2>
            <p id="archive-story-description" className="mt-2 text-sm leading-6 text-slate-600">
              «{pendingArchiveStory.full_name}» dejará de aparecer entre tus historias activas. No se eliminarán la historia ni sus fotografías; podrás recuperarla desde el filtro Archivadas.
            </p>
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button ref={archiveCancelRef} type="button" onClick={() => setPendingArchiveStory(null)} className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700">Cancelar</button>
              <button type="button" onClick={() => { const story = pendingArchiveStory; setPendingArchiveStory(null); void changeArchiveState(story, "archive"); }} disabled={Boolean(archiveBusyId)} className="min-h-11 rounded-xl bg-[#17232B] px-4 text-sm font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700 disabled:opacity-50">Archivar borrador</button>
            </div>
          </div>
        </div>
      )}
      <form onSubmit={event => { event.preventDefault(); void searchStories(); }}>
      <div className="inmemori-story-controls mt-6 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto_auto_auto]">
        <div className="flex min-w-0 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-sm focus-within:border-amber-600 focus-within:ring-2 focus-within:ring-amber-100">
          <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2">
            <Search size={17} className="shrink-0 text-slate-400" aria-hidden="true" />
            <span className="sr-only">Buscar historias</span>
            <input value={query} onChange={event => setQuery(event.target.value)} disabled={isSearching || isLoadingMore} placeholder="Buscar personas, mascotas, historias o enlaces" maxLength={120} className="min-w-0 flex-1 bg-transparent py-2 outline-none placeholder:text-slate-400" />
          </label>
          {query.length > 0 && (
            <button type="button" onClick={() => { setQuery(""); void searchStories("", filter, categoryFilter, sortOrder); }} disabled={isSearching || isLoadingMore} aria-label="Limpiar búsqueda de historias"
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600">
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>
        <label className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm">
          <SlidersHorizontal size={16} className="text-slate-400" aria-hidden="true" />
          <span className="sr-only">Filtrar historias</span>
          <select value={filter} onChange={event => setFilter(event.target.value)} disabled={isSearching || isLoadingMore} className="min-w-32 bg-transparent py-2 font-semibold text-slate-700 outline-none">
            <option value="all">Activas</option>
            <option value="archived">Archivadas</option>
            <option value="draft">Borradores</option>
            <option value="published">Publicadas</option>
            <option value="private">Privadas</option>
            <option value="review">Requieren revisión</option>
          </select>
        </label>
        <label className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm">
          <span className="sr-only">Filtrar por tipo de historia</span>
          <select value={categoryFilter} onChange={event => setCategoryFilter(event.target.value)} disabled={isSearching || isLoadingMore} className="min-w-32 bg-transparent py-2 font-semibold text-slate-700 outline-none">
            <option value="all">Todos los tipos</option>
            <option value="person">Personas</option>
            <option value="pet">Mascotas</option>
            <option value="historical">Figuras históricas</option>
          </select>
        </label>
        <label className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm">
          <span className="sr-only">Ordenar historias</span>
          <select value={sortOrder} onChange={event => setSortOrder(event.target.value)} disabled={isSearching || isLoadingMore} className="min-w-32 bg-transparent py-2 font-semibold text-slate-700 outline-none">
            <option value="newest">Más recientes</option>
            <option value="oldest">Más antiguas</option>
            <option value="name">Nombre A–Z</option>
          </select>
        </label>
        <button type="submit" disabled={isSearching || isLoadingMore} aria-busy={isSearching}
          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#17232B] px-4 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-wait disabled:opacity-60">
          {isSearching ? "Buscando…" : "Buscar"}
        </button>
        <button type="button" onClick={() => startRefresh(() => router.refresh())} disabled={isRefreshing}
          aria-label="Actualizar estados de mis historias" aria-busy={isRefreshing}
          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#17232B]/15 bg-white px-4 text-sm font-semibold text-[#17232B] transition hover:bg-[#F7F3EB] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 disabled:cursor-wait disabled:opacity-60">
          {isRefreshing ? "Actualizando…" : "Actualizar estados"}
        </button>
      </div>
      </form>

      {searchError && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{searchError}</p>}
      {archiveError && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{archiveError}</p>}
      {archiveNotice && <p role="status" className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{archiveNotice}</p>}
      <p className="mt-3 text-xs text-slate-500" aria-live="polite">
        {isSearching ? "Buscando en toda tu biblioteca…" : totalCount !== null
          ? "Mostrando " + loadedStories.length + " de " + totalCount + " historias que coinciden."
          : "Mostrando " + loadedStories.length + " historias cargadas."}
      </p>
      {hasActiveCriteria && (
        <div className="mt-2 flex justify-end">
          <button type="button" onClick={resetLibraryView} className="inline-flex min-h-10 items-center justify-center rounded-lg px-3 text-sm font-semibold text-amber-800 underline decoration-amber-700/50 underline-offset-4 transition hover:bg-amber-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700">
            Restablecer búsqueda, filtros y orden
          </button>
        </div>
      )}

      {reviewCount !== null && reviewCount > 0 && filter !== "review" && (
        <div role="status" className="mt-4 flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm leading-6 text-amber-950">
            <span className="font-semibold">{reviewCount} {reviewCount === 1 ? "historia requiere" : "historias requieren"} revisión.</span>{" "}
            El estado recibido es contradictorio. Revisá estos registros antes de tomar cualquier decisión; no se modificaron ni publicaron automáticamente.
          </p>
          <button type="button" onClick={() => { setQuery(""); setCategoryFilter("all"); setFilter("review"); void searchStories("", "review", "all", sortOrder); }} className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-amber-300 bg-white px-4 py-2 text-sm font-semibold text-amber-900 transition hover:bg-amber-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700">
            Ver historias para revisar
          </button>
        </div>
      )}

      {visibleStories.length ? (
        <ul className="mt-4 grid min-w-0 gap-4 lg:grid-cols-2 lg:items-start">
          {visibleStories.map(story => (
            <li key={story.id} className="inmemori-story-card group relative min-w-0 overflow-hidden rounded-[1.75rem] border border-[#17232B]/10 bg-[#FAF9F6] p-5 transition duration-300 hover:-translate-y-0.5 hover:border-[#A66B4B]/50 hover:shadow-[0_22px_60px_-38px_rgba(23,35,43,.5)] sm:p-7">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#17232B]/10 pb-5">
                <div className="min-w-0">
                  <p className="mb-2 text-[10px] font-extrabold uppercase tracking-[.22em] text-[#A66B4B]">{categoryLabels[story.category] ?? story.category} · {purposeLabel(story.story_purpose)}</p>
                  <p className="mb-2">
                    <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold ${lifeStatusTone(story.life_status)}`}>
                      {lifeStatusLabel(story.life_status)}
                    </span>
                  </p>
                  <h3 className="truncate font-display text-2xl font-semibold tracking-tight text-[#17232B] sm:text-3xl">{story.full_name}</h3>
                  <p className="mt-2 text-sm text-[#687078]">{story.category === "pet" ? "Su mundo, sus aventuras y los momentos que compartieron." : story.story_purpose === "personal_story" ? "Tu recorrido, contado con tus propias palabras." : story.story_purpose === "family_album" ? "Un álbum para reunir recuerdos y generaciones." : "Tu historia, conservada en InMemori."}</p>
                  {storyDateSummary(story) && <p className="mt-2 text-xs font-medium text-[#687078]"><span className="sr-only">Fechas de la historia: </span>{storyDateSummary(story)}</p>}
                  <p className="mt-1 text-xs text-[#687078]"><span className="sr-only">Fecha de creación: </span>En tu biblioteca desde {formatStoryDate(story.created_at)}</p>
                  <p className="mt-2 truncate text-[11px] font-medium tracking-wide text-[#8B8175]">
                  {story.is_public && !story.is_preview_draft ? `inmemori.ar/m/${story.slug}` : `Identificador privado · ${story.slug}`}
                </p>
                </div>
                <div className="min-w-0 w-full shrink-0 sm:w-auto sm:max-w-[15rem] sm:text-right">
                  <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${story.archived_at ? "bg-slate-100 text-slate-600" : story.is_preview_draft ? "bg-amber-50 text-amber-800" : story.is_public ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
                    {statusLabel(story)}
                  </span>
                  <p className="mt-2 text-xs leading-5 text-slate-600" role="status">{statusDescription(story)}</p>
                </div>
              </div>

              {story.is_preview_draft && !story.is_public && !story.archived_at && (
                <div className="mt-5 flex flex-wrap gap-x-5 gap-y-3">
                  {story.order_id ? <Link href={`/dashboard/create/${story.order_id}`} className="text-sm font-semibold text-amber-800 hover:underline">Continuar asistente</Link> : <Link href={`/dashboard/memorials/${story.id}`} className="text-sm font-semibold text-amber-800 hover:underline">Editar historia</Link>}
                  <Link href={`/dashboard/memorials/${story.id}/preview`} className="text-sm font-semibold text-slate-700 hover:underline">Vista previa privada</Link>
                </div>
              )}
              {story.is_preview_draft && !story.is_public && !story.order_id && (
                <div className="mt-5 flex flex-wrap gap-3">
                  {story.archived_at ? <button type="button" onClick={() => changeArchiveState(story, "restore")} disabled={archiveBusyId === story.id} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-emerald-700/30 bg-white px-4 py-2 text-sm font-semibold text-emerald-800 disabled:opacity-50"><RotateCcw size={15} aria-hidden="true" />{archiveBusyId === story.id ? "Recuperando…" : "Recuperar borrador"}</button> : <button type="button" onClick={event => { archiveTriggerRef.current = event.currentTarget; setPendingArchiveStory(story); }} disabled={archiveBusyId === story.id} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"><Archive size={15} aria-hidden="true" />{archiveBusyId === story.id ? "Archivando…" : "Archivar borrador"}</button>}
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
          <p className="text-sm font-semibold text-slate-800">{totalCount === 0 && hasActiveCriteria ? "No encontramos historias con esos filtros." : totalCount === 0 ? "Todavía no creaste historias." : "No se pudieron mostrar las historias."}</p>
          <p className="mt-1 text-xs text-slate-500">{totalCount === 0 && hasActiveCriteria ? "Probá con otro nombre o cambiá el estado seleccionado." : totalCount === 0 ? "Tus borradores privados y las historias publicadas aparecerán acá." : "Actualizá la biblioteca para volver a consultar el estado."}</p>
          {totalCount === 0 && !hasActiveCriteria && (
            <Link href="/dashboard?section=crear" className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#263A34] px-5 py-3 text-sm font-semibold text-[#FAF9F6] transition hover:bg-[#17232B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B6845]">
              Crear mi primera historia <ArrowUpRight size={16} aria-hidden="true" className="ml-2" />
            </Link>
          )}
        </div>
      )}
      {hasMore && <div className="mt-6 flex flex-col items-center gap-2">
        <p className="text-xs text-slate-500" aria-live="polite">{totalCount !== null ? "Mostrando " + loadedStories.length + " de " + totalCount + " historias coincidentes." : "Mostrando " + loadedStories.length + " historias cargadas."}</p>
        <button type="button" onClick={loadMoreStories} disabled={isLoadingMore || isSearching || hasUnappliedChanges} aria-busy={isLoadingMore} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#17232B]/20 bg-white px-5 py-3 text-sm font-semibold text-[#17232B] transition hover:bg-[#F7F3EB] disabled:cursor-wait disabled:opacity-60">{isLoadingMore ? "Cargando historias…" : "Cargar más historias"}</button>
        {loadMoreError && <p role="alert" className="text-sm text-red-700">{loadMoreError}</p>}
      </div>}
      {!hasMore && loadedStories.length > 0 && <p className="mt-5 text-center text-xs text-slate-500" aria-live="polite">Se cargaron todas las historias que coinciden con los criterios.</p>}
    </div>
  );
}
