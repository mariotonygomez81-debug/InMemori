"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type RenderStatus = "pending" | "processing" | "completed" | "failed";
type YoutubeStatus = "not_required" | "pending" | "processing" | "retry" | "uploaded" | "error";
type VideoJob = {
  id: string;
  memorial: { slug: string; full_name: string } | null;
  render_status: string;
  progress: number;
  current_step: string;
  render_error: string | null;
  render_attempts: number;
  render_next_attempt_at: string | null;
  youtube_upload_status: string;
  youtube_video_id: string | null;
  youtube_video_url: string | null;
  youtube_uploaded_at: string | null;
  youtube_upload_error: string | null;
  youtube_upload_attempts: number;
  youtube_next_attempt_at: string | null;
  created_at: string;
  updated_at: string;
};

const labels: Record<YoutubeStatus, string> = {
  not_required: "No solicitada",
  pending: "En cola",
  processing: "Subiendo",
  retry: "Reintento programado",
  uploaded: "Subido como privado",
  error: "Requiere intervención"
};
const renderLabels: Record<RenderStatus, string> = {
  pending: "Pendiente",
  processing: "En proceso",
  completed: "Render completado",
  failed: "Render fallido"
};
const date = (value: string | null) => {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? "Fecha no disponible"
    : new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeStyle: "short" }).format(parsed);
};
const renderLabel = (value: string) => renderLabels[value as RenderStatus] ?? "Estado de render no reconocido";
const youtubeLabel = (value: string) => labels[value as YoutubeStatus] ?? "Estado de sincronización no reconocido";
const youtubeErrorLabel = (value: string | null) => value === "PAYMENT_REQUIRES_MANUAL_REVIEW"
  ? "El pago registra una excepción. Revisión financiera manual requerida; no se permite reintentar la subida."
  : value;

export function YoutubeVideoManagementPanel() {
  const [jobs, setJobs] = useState<VideoJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [youtubeFilter, setYoutubeFilter] = useState<"all" | YoutubeStatus>("all");
  const [renderFilter, setRenderFilter] = useState<"all" | RenderStatus>("all");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [hasMore, setHasMore] = useState(false);
  const [nextOffset, setNextOffset] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState("");
  const loadVersion = useRef(0);
  const loadMoreInFlight = useRef(false);
  const retryInFlight = useRef(new Set<string>());

  const load = useCallback(async () => {
    const version = ++loadVersion.current;
    setLoading(true);
    setLoadingMore(false);
    setLoadMoreError("");
    setError("");
    setHasMore(false);
    setNextOffset(0);
    loadMoreInFlight.current = false;
    try {
      const params = new URLSearchParams({ offset: "0" });
      if (youtubeFilter !== "all") params.set("status", youtubeFilter);
      if (renderFilter !== "all") params.set("renderStatus", renderFilter);
      const response = await fetch(`/api/admin/videos?${params.toString()}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "No se pudo consultar el estado de YouTube.");
      if (version !== loadVersion.current) return;
      const rows = Array.isArray(result.jobs) ? result.jobs as VideoJob[] : [];
      setJobs(rows);
      setHasMore(result.page?.hasMore === true);
      setNextOffset(Number.isSafeInteger(result.page?.nextOffset) ? result.page.nextOffset : 0);
    } catch (reason) {
      if (version !== loadVersion.current) return;
      setJobs([]);
      setError(reason instanceof Error ? reason.message : "No se pudo consultar el estado de YouTube.");
    } finally {
      if (version === loadVersion.current) setLoading(false);
    }
  }, [renderFilter, youtubeFilter]);

  const loadMore = useCallback(async () => {
    if (!hasMore || loading || loadingMore || loadMoreInFlight.current) return;
    const version = loadVersion.current;
    const offset = nextOffset;
    loadMoreInFlight.current = true;
    setLoadingMore(true);
    setLoadMoreError("");
    try {
      const params = new URLSearchParams({ offset: String(offset) });
      if (youtubeFilter !== "all") params.set("status", youtubeFilter);
      if (renderFilter !== "all") params.set("renderStatus", renderFilter);
      const response = await fetch(`/api/admin/videos?${params.toString()}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "No se pudieron cargar más trabajos.");
      if (version !== loadVersion.current) return;
      const rows = Array.isArray(result.jobs) ? result.jobs as VideoJob[] : [];
      setJobs(current => {
        const known = new Set(current.map(job => job.id));
        return [...current, ...rows.filter(job => !known.has(job.id))];
      });
      setHasMore(result.page?.hasMore === true);
      setNextOffset(Number.isSafeInteger(result.page?.nextOffset) ? result.page.nextOffset : offset + rows.length);
    } catch (reason) {
      if (version === loadVersion.current) setLoadMoreError(reason instanceof Error ? reason.message : "No se pudieron cargar más trabajos.");
    } finally {
      loadMoreInFlight.current = false;
      if (version === loadVersion.current) setLoadingMore(false);
    }
  }, [hasMore, loading, loadingMore, nextOffset, renderFilter, youtubeFilter]);

  useEffect(() => { void load(); }, [load]);

  async function retry(jobId: string) {
    if (retryInFlight.current.has(jobId)) return;
    retryInFlight.current.add(jobId);
    setBusyId(jobId);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/videos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId }),
        cache: "no-store"
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "No se pudo solicitar el reintento.");
      setNotice("Reintento registrado y auditado. Se reutilizará el mismo MP4 privado; no se genera un render nuevo.");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo solicitar el reintento.");
    } finally {
      retryInFlight.current.delete(jobId);
      setBusyId("");
    }
  }

  const visibleJobs = jobs;
  const counts = {
    rendering: jobs.filter(job => job.render_status === "processing").length,
    failedRender: jobs.filter(job => job.render_status === "failed").length,
    waitingUpload: jobs.filter(job => ["pending", "processing", "retry"].includes(job.youtube_upload_status)).length,
    uploadErrors: jobs.filter(job => job.youtube_upload_status === "error").length,
    uploaded: jobs.filter(job => job.youtube_upload_status === "uploaded").length
  };

  return (
    <section className="mt-6 space-y-4 rounded-2xl border border-slate/10 bg-white p-5" aria-busy={loading}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold">Producción multimedia y videos privados</h2>
          <p className="mt-1 text-sm text-slate/60">Seguimiento paginado y filtrado en servidor de renders y sincronización de MP4, incluidos los trabajos que todavía no tienen MP4 privado. Los indicadores resumen los trabajos cargados con los filtros actuales.</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading || Boolean(busyId)} aria-busy={loading} className="rounded-full border border-slate/20 px-4 py-2 text-sm font-semibold disabled:opacity-50">
          {loading ? "Actualizando…" : "Actualizar estados"}
        </button>
      </div>

      <p className="rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-600">
        La sincronización usa el canal autorizado y privacidad <strong>private</strong>. El video solo puede verlo el propietario del canal y las cuentas que este autorice. El panel no publica videos o historias ni cambia su privacidad.
      </p>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5" aria-label="Resumen de trabajos recientes">
        {[
          ["Renders en proceso", counts.rendering],
          ["Renders fallidos", counts.failedRender],
          ["Sincronizaciones activas", counts.waitingUpload],
          ["Errores de sincronización", counts.uploadErrors],
          ["Videos privados subidos", counts.uploaded]
        ].map(([label, value]) => (
          <article key={String(label)} className="rounded-xl border border-slate/10 bg-[#FAF9F6] p-3">
            <p className="text-xs text-slate/60">{label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{loading ? "…" : value}</p>
          </article>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-xs font-semibold text-slate/65">
          Estado de sincronización
          <select value={youtubeFilter} onChange={event => setYoutubeFilter(event.target.value as "all" | YoutubeStatus)} disabled={loading || Boolean(busyId)} className="min-h-11 rounded-xl border border-slate/15 bg-white px-3 text-sm text-[#17232B]">
            <option value="all">Todos los estados de YouTube</option>
            <option value="pending">En cola</option>
            <option value="processing">Subiendo</option>
            <option value="retry">Reintento programado</option>
            <option value="uploaded">Subido como privado</option>
            <option value="error">Requiere intervención</option>
            <option value="not_required">No solicitada</option>
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold text-slate/65">
          Estado de render
          <select value={renderFilter} onChange={event => setRenderFilter(event.target.value as "all" | RenderStatus)} disabled={loading || Boolean(busyId)} className="min-h-11 rounded-xl border border-slate/15 bg-white px-3 text-sm text-[#17232B]">
            <option value="all">Todos los estados de render</option>
            <option value="pending">Pendiente</option>
            <option value="processing">En proceso</option>
            <option value="completed">Render completado</option>
            <option value="failed">Render fallido</option>
          </select>
        </label>
      </div>

      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {notice && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      {!loading && !error && <p className="text-xs text-slate/50">{jobs.length} trabajos cargados con los filtros actuales. Los indicadores resumen únicamente esta página y las páginas ya cargadas.</p>}
      {loadMoreError && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{loadMoreError} Los trabajos ya cargados se conservaron.</p>}
      {loading ? <p className="py-5 text-sm text-slate-500">Consultando trabajos de video…</p> :
        error ? <p className="py-5 text-sm text-slate-500">Los datos anteriores se ocultaron porque no se pudo confirmar la consulta actual.</p> :
        visibleJobs.length === 0 ? <p className="py-5 text-sm text-slate-500">No hay trabajos que coincidan con los filtros actuales.</p> :
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead><tr className="border-b text-xs text-slate/55">
                <th className="p-3">Homenaje / trabajo</th><th className="p-3">Render</th><th className="p-3">YouTube</th>
                <th className="p-3">Intentos (render / YouTube)</th><th className="p-3">Actualizado</th><th className="p-3">Resultado / error</th><th className="p-3">Acción</th>
              </tr></thead>
              <tbody>
                {visibleJobs.map(job => <tr key={job.id} className="border-b border-slate/5 align-top">
                  <td className="p-3"><p className="font-semibold">{job.memorial?.full_name || "Homenaje"}</p><p className="text-xs text-slate/55">/{job.memorial?.slug || "—"}</p><p className="mt-1 font-mono text-[10px] text-slate/40">{job.id}</p></td>
                  <td className="p-3">
                    <p>{renderLabel(job.render_status)}</p>
                    <p className="text-xs text-slate/50">{job.progress}% · {job.current_step}</p>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate/10" role="progressbar" aria-label={`Progreso de render ${job.progress}%`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.max(0, Math.min(100, job.progress))}>
                      <div className="h-full rounded-full bg-[#4A5D4E]" style={{ width: `${Math.max(0, Math.min(100, job.progress))}%` }} />
                    </div>
                  </td>
                  <td className="p-3"><span className={job.youtube_upload_status === "error" ? "font-semibold text-red-700" : job.youtube_upload_status === "uploaded" ? "font-semibold text-emerald-700" : "text-slate-700"}>{youtubeLabel(job.youtube_upload_status)}</span>{job.youtube_next_attempt_at && <p className="mt-1 text-xs text-slate/50">Próximo intento: {date(job.youtube_next_attempt_at)}</p>}</td>
                  <td className="p-3 tabular-nums">
                    <p>Render: {job.render_attempts}</p>
                    <p>YouTube: {job.youtube_upload_attempts}</p>
                    {job.render_next_attempt_at && <p className="mt-1 text-xs text-slate/50">Próximo render: {date(job.render_next_attempt_at)}</p>}
                  </td>
                  <td className="p-3 whitespace-nowrap">{date(job.updated_at)}</td>
                  <td className="p-3 max-w-[280px] break-words text-xs">
                    {job.render_error && <p className="mb-1 text-amber-800">Render: {job.render_error}</p>}
                    {job.youtube_upload_status === "uploaded" && job.youtube_video_url
                      ? <a href={job.youtube_video_url} target="_blank" rel="noreferrer" className="font-semibold underline">Abrir video privado</a>
                      : youtubeErrorLabel(job.youtube_upload_error) || (!job.render_error ? "—" : null)}
                    {job.youtube_uploaded_at && <p className="mt-1 text-slate/50">Subido: {date(job.youtube_uploaded_at)}</p>}
                  </td>
                  <td className="p-3">
                    {job.youtube_upload_status === "error" && job.youtube_upload_error === "PAYMENT_REQUIRES_MANUAL_REVIEW"
                      ? <span className="text-xs font-semibold text-amber-800">Revisión financiera · reintento bloqueado</span>
                      : job.youtube_upload_status === "error"
                        ? <button type="button" disabled={Boolean(busyId)} onClick={() => void retry(job.id)} className="rounded-full border border-slate/20 px-3 py-2 text-xs font-semibold disabled:opacity-50">{busyId === job.id ? "Reencolando…" : "Reintentar subida"}</button>
                        : <span className="text-xs text-slate/45">Sin acción</span>}
                  </td>
                </tr>)}
              </tbody>
            </table>
          </div>}
      {!loading && !error && hasMore && <div className="flex justify-center pt-2"><button type="button" onClick={() => void loadMore()} disabled={loadingMore || Boolean(busyId)} aria-busy={loadingMore} className="rounded-full border border-slate/20 px-5 py-3 text-sm font-semibold disabled:opacity-50">{loadingMore ? "Cargando más trabajos…" : "Cargar más trabajos"}</button></div>}
      {!loading && !error && !hasMore && jobs.length > 0 && <p className="text-center text-xs text-slate/45">Se alcanzó el final del historial disponible para este filtro.</p>}
    </section>
  );
}
