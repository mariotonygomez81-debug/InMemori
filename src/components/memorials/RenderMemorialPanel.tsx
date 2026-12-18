"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { DEFAULT_RENDER_AUDIO_OPTIONS, type RenderAudioOptions } from "@/lib/render-audio-options";

type RenderJob = {
  id: string;
  status: "pending" | "processing" | "completed" | "failed";
  progress: number;
  current_step: string;
  error_log: string | null;
  youtube_upload_status: "not_required" | "pending" | "processing" | "retry" | "uploaded" | "error";
  youtube_video_url: string | null;
  created_at: string;
  options: Record<string, unknown> | null;
};

const statusLabels: Record<RenderJob["status"], string> = {
  pending: "En cola",
  processing: "Renderizando",
  completed: "Render terminado",
  failed: "Render con error",
};

const youtubeLabels: Record<RenderJob["youtube_upload_status"], string> = {
  not_required: "No solicitado",
  pending: "Esperando subida privada",
  processing: "Subiendo a YouTube",
  retry: "Reintento programado",
  uploaded: "Subido como privado",
  error: "Error de subida",
};

export function RenderMemorialPanel({ memorialId }: { memorialId: string }) {
  const [supabase] = useState(() => createClient());
  const [job, setJob] = useState<RenderJob | null>(null);
  const [realtimeState, setRealtimeState] = useState("CONNECTING");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [audioOptions, setAudioOptions] = useState<RenderAudioOptions>(DEFAULT_RENDER_AUDIO_OPTIONS);

  const loadLatest = useCallback(async () => {
    const { data, error: queryError } = await supabase
      .from("render_jobs")
      .select("id,status,progress,current_step,error_log,youtube_upload_status,youtube_video_url,created_at,options")
      .eq("memorial_id", memorialId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (queryError) {
      setError("No se pudo consultar el estado del video.");
      return;
    }
    const nextJob = data as RenderJob | null;
    setJob(nextJob);
    if (nextJob?.options) {
      const stored = nextJob.options;
      setAudioOptions({
        voice_id: stored.voice_id === "es-AR-TomasNeural" ? "es-AR-TomasNeural" : "es-AR-ElenaNeural",
        include_narration: stored.include_narration !== false,
        music_track: stored.music_track === "default_instrumental" ? "default_instrumental" : "none",
      });
    }
  }, [memorialId, supabase]);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      await loadLatest();
      if (active) setLoading(false);
    };
    void refresh();

    const channel = supabase
      .channel(`render-job-${memorialId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "render_jobs",
          filter: `memorial_id=eq.${memorialId}`,
        },
        (payload) => {
          if (payload.new && "id" in payload.new) {
            const next = payload.new as RenderJob;
            setJob(current => !current || current.id === next.id || new Date(next.created_at) >= new Date(current.created_at) ? next : current);
          }
        },
      )
      .subscribe((status) => {
        setRealtimeState(status);
        if (status === "SUBSCRIBED") void loadLatest();
      });

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [memorialId, loadLatest, supabase]);

  async function enqueueRender() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/memorials/${memorialId}/render`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(audioOptions) });
      const result = await response.json();
      if (!response.ok) setError(result.error || "No se pudo enviar la solicitud de render.");
      else if (result.job) setJob(result.job as RenderJob);
    } catch {
      setError("No se pudo enviar la solicitud de render. Intentá nuevamente.");
    } finally {
      setBusy(false);
    }
  }

  async function retryYouTube() {
    if (!job) return;
    setBusy(true);
    setError("");
    try {
      const { data, error: rpcError } = await supabase.rpc("retry_youtube_upload", {
        p_job_id: job.id,
      });
      if (rpcError) setError(rpcError.message);
      else if (data) setJob(data as RenderJob);
    } catch {
      setError("No se pudo reencolar la subida a YouTube.");
    } finally {
      setBusy(false);
    }
  }

  const active = Boolean(job && (
    job.status === "pending" || job.status === "processing" ||
    (job.status === "completed" && ["pending", "processing", "retry", "error"].includes(job.youtube_upload_status))
  ));

  return (
    <section className="space-y-4 border-t border-slate/10 pt-7" aria-live="polite">
      <div>
        <h2 className="font-display text-2xl font-semibold">Video homenaje</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          El video se procesa en segundo plano. Primero se guarda en almacenamiento privado y luego se intenta subir al canal autorizado de YouTube con privacidad privada.
        </p>
      </div>

      {!active && job?.status !== "completed" && (
        <fieldset disabled={busy} className="space-y-3 rounded-xl border border-slate/10 bg-white p-4">
          <legend className="px-1 text-sm font-semibold">Opciones de audio del homenaje</legend>
          <label className="block text-sm">Voz de narración
            <select value={audioOptions.voice_id} onChange={event => setAudioOptions(current => ({ ...current, voice_id: event.target.value as RenderAudioOptions["voice_id"] }))} className="mt-1 w-full rounded-lg border border-slate/20 bg-white px-3 py-2">
              <option value="es-AR-ElenaNeural">Elena · Español argentino</option>
              <option value="es-AR-TomasNeural">Tomás · Español argentino</option>
            </select>
          </label>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={audioOptions.include_narration} onChange={event => setAudioOptions(current => ({ ...current, include_narration: event.target.checked }))} className="mt-1" /><span><strong>Incluir narración</strong><span className="block text-xs text-slate-500">Lee el nombre, epitafio y biografía.</span></span></label>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={audioOptions.music_track === "default_instrumental"} onChange={event => setAudioOptions(current => ({ ...current, music_track: event.target.checked ? "default_instrumental" : "none" }))} className="mt-1" /><span><strong>Agregar música instrumental</strong><span className="block text-xs text-slate-500">Usa la pista propia/licenciada configurada por InMemori; baja automáticamente durante la voz.</span></span></label>
        </fieldset>
      )}
      {loading ? (
        <p className="text-sm text-slate-500">Consultando estado…</p>
      ) : job ? (
        <div className="rounded-xl border border-slate/10 bg-slate-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <strong>{statusLabels[job.status]}</strong>
            <span className="text-slate-500">{job.progress}%</span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200">
            <div className="h-full rounded-full bg-amber-600 transition-all" style={{ width: `${job.progress}%` }} />
          </div>
          <p className="mt-3 text-sm text-slate-700">{job.current_step}</p>
          <p className="mt-1 text-xs text-slate-500">YouTube: {youtubeLabels[job.youtube_upload_status]}</p>
          <p className="mt-1 text-xs text-slate-400">Actualización en tiempo real: {realtimeState === "SUBSCRIBED" ? "conectada" : "reconectando"}</p>
          {job.youtube_video_url && job.youtube_upload_status === "uploaded" && (
            <a href={job.youtube_video_url} target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm font-semibold text-amber-800 underline">
              Abrir video privado en YouTube
            </a>
          )}
          {job.error_log && <p role="alert" className="mt-3 break-words text-xs text-red-700">{job.error_log}</p>}
          {job.youtube_upload_status === "error" && (
            <button type="button" disabled={busy} onClick={retryYouTube} className="mt-3 rounded-full border border-slate/20 px-4 py-2 text-sm font-semibold disabled:opacity-50">
              Reintentar subida privada
            </button>
          )}
        </div>
      ) : (
        <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">Todavía no se generó un video para este homenaje.</p>
      )}

      <button
        type="button"
        disabled={busy || active || job?.status === "completed"}
        onClick={enqueueRender}
        className="rounded-full bg-slate px-6 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy ? "Procesando solicitud…" : active ? "Video en proceso" : job?.status === "completed" ? "Video renderizado" : job?.status === "failed" ? "Reintentar render" : "Generar video homenaje"}
      </button>
      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
      <p className="text-xs leading-5 text-slate-500">
        Las opciones se guardan en el trabajo y se conservan en sus reintentos. La subida de YouTube queda privada: solo el propietario del canal y las cuentas que autorice podrán reproducirla. Si falla, el MP4 permanece en el bucket privado para permitir reintentos.
      </p>
    </section>
  );
}
