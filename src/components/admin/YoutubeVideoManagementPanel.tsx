"use client";

import { useCallback, useEffect, useState } from "react";

type VideoJob = {
  id: string;
  memorial: { slug: string; full_name: string } | null;
  render_status: string;
  progress: number;
  current_step: string;
  youtube_upload_status: "not_required" | "pending" | "processing" | "retry" | "uploaded" | "error";
  youtube_video_id: string | null;
  youtube_video_url: string | null;
  youtube_uploaded_at: string | null;
  youtube_upload_error: string | null;
  youtube_upload_attempts: number;
  youtube_next_attempt_at: string | null;
  created_at: string;
  updated_at: string;
};

const labels: Record<VideoJob["youtube_upload_status"], string> = {
  not_required: "No solicitada",
  pending: "En cola",
  processing: "Subiendo",
  retry: "Reintento programado",
  uploaded: "Subido como privado",
  error: "Requiere intervención"
};
const date = (value: string | null) => value
  ? new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value))
  : "—";

export function YoutubeVideoManagementPanel() {
  const [jobs, setJobs] = useState<VideoJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await fetch("/api/admin/videos", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "No se pudo consultar el estado de YouTube.");
      setJobs(Array.isArray(result.jobs) ? result.jobs as VideoJob[] : []);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo consultar el estado de YouTube.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function retry(jobId: string) {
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
      setNotice("Reintento registrado y auditado. El worker procesará el mismo MP4 privado; no se genera un render nuevo.");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo solicitar el reintento.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <section className="mt-6 space-y-4 rounded-2xl border border-slate/10 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold">Videos privados de YouTube</h2>
          <p className="mt-1 text-sm text-slate/60">Estado del MP4, sincronización, errores de autorización/subida y reintentos. Se muestran hasta 100 trabajos recientes.</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading || Boolean(busyId)} className="rounded-full border border-slate/20 px-4 py-2 text-sm font-semibold disabled:opacity-50">Actualizar</button>
      </div>

      <p className="rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-600">
        La subida usa OAuth del canal autorizado y privacidad <strong>private</strong>. El video no queda visible para todos los visitantes: solo para el propietario del canal y las cuentas que este autorice. El panel no modifica la privacidad ni publica videos.
      </p>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {notice && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      {loading ? <p className="py-5 text-sm text-slate-500">Consultando trabajos de video…</p> :
        jobs.length === 0 ? <p className="py-5 text-sm text-slate-500">Todavía no hay MP4 privados en la cola de YouTube.</p> :
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead><tr className="border-b text-xs text-slate/55">
                <th className="p-3">Homenaje / trabajo</th><th className="p-3">Render</th><th className="p-3">YouTube</th>
                <th className="p-3">Intentos</th><th className="p-3">Actualizado</th><th className="p-3">Resultado / error</th><th className="p-3">Acción</th>
              </tr></thead>
              <tbody>
                {jobs.map(job => <tr key={job.id} className="border-b border-slate/5 align-top">
                  <td className="p-3"><p className="font-semibold">{job.memorial?.full_name || "Homenaje"}</p><p className="text-xs text-slate/55">/{job.memorial?.slug || "—"}</p><p className="mt-1 font-mono text-[10px] text-slate/40">{job.id}</p></td>
                  <td className="p-3"><p>{job.render_status}</p><p className="text-xs text-slate/50">{job.progress}% · {job.current_step}</p></td>
                  <td className="p-3"><span className={job.youtube_upload_status === "error" ? "font-semibold text-red-700" : job.youtube_upload_status === "uploaded" ? "font-semibold text-emerald-700" : "text-slate-700"}>{labels[job.youtube_upload_status]}</span>{job.youtube_next_attempt_at && <p className="mt-1 text-xs text-slate/50">Próximo intento: {date(job.youtube_next_attempt_at)}</p>}</td>
                  <td className="p-3 tabular-nums">{job.youtube_upload_attempts}</td>
                  <td className="p-3 whitespace-nowrap">{date(job.updated_at)}</td>
                  <td className="p-3 max-w-[280px] break-words text-xs">
                    {job.youtube_upload_status === "uploaded" && job.youtube_video_url
                      ? <a href={job.youtube_video_url} target="_blank" rel="noreferrer" className="font-semibold underline">Abrir video privado</a>
                      : job.youtube_upload_error || "—"}
                    {job.youtube_uploaded_at && <p className="mt-1 text-slate/50">Subido: {date(job.youtube_uploaded_at)}</p>}
                  </td>
                  <td className="p-3">
                    {job.youtube_upload_status === "error"
                      ? <button type="button" disabled={Boolean(busyId)} onClick={() => void retry(job.id)} className="rounded-full border border-slate/20 px-3 py-2 text-xs font-semibold disabled:opacity-50">{busyId === job.id ? "Reencolando…" : "Reintentar subida"}</button>
                      : <span className="text-xs text-slate/45">Sin acción</span>}
                  </td>
                </tr>)}
              </tbody>
            </table>
          </div>}
    </section>
  );
}
