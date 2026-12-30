"use client";

import { ChangeEvent, useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { DEFAULT_RENDER_AUDIO_OPTIONS, visualStyleSchema, type VisualStyle, type RenderAudioOptions } from "@/lib/render-audio-options";
import { VideoPreviewPlayer } from "./VideoPreviewPlayer";
import PrivateMemorialVideoPlayback from "@/components/memorials/PrivateMemorialVideoPlayback";

type RenderJob = {
  id: string; status: "pending" | "processing" | "completed" | "failed";
  progress: number; current_step: string; error_log: string | null;
  youtube_upload_status: "not_required" | "pending" | "processing" | "retry" | "uploaded" | "error";
  youtube_video_url: string | null; youtube_owner_approved_at: string | null; youtube_owner_approved_by: string | null; created_at: string; options: Record<string, unknown> | null;
  music_track_id?: string | null;
};
type MemorialAudioTrack = {
  id: string; mime_type: string; byte_size: number; is_selected: boolean;
  created_at: string; ready_at: string | null;
};
const statusLabels: Record<RenderJob["status"], string> = {
  pending: "En cola", processing: "Renderizando", completed: "Render terminado", failed: "Render con error",
};
const youtubeLabels: Record<RenderJob["youtube_upload_status"], string> = {
  not_required: "No solicitado", pending: "Pendiente de aprobación", processing: "Subiendo a YouTube",
  retry: "Reintento programado", uploaded: "Subido como no listado", error: "Error de subida",
};
const MAX_AUDIO_BYTES = 50 * 1024 * 1024;
const MIN_AUDIO_BYTES = 1024 * 1024;
const formatAudioSize = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;

function formatOwnerApprovalDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "fecha no disponible";
  return new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function ownerApprovalStatusMessage(status: RenderJob["youtube_upload_status"]): string {
  switch (status) {
    case "processing": return "La subida está en curso. No necesitás aprobar nuevamente.";
    case "uploaded": return "La subida terminó. El video permanece como no listado en YouTube.";
    case "retry":
    case "error": return "La subida necesita un reintento. Tu aprobación se conserva y no hace falta repetirla.";
    case "not_required": return "La aprobación está registrada, pero este trabajo no requiere una subida a YouTube.";
    case "pending":
    default: return "La aprobación está registrada. La subida todavía no comenzó o el worker aún no confirmó su inicio.";
  }
}

export function RenderMemorialPanel({ memorialId, slug, published = false, audioFeatureEnabled = false }: { memorialId: string; slug: string; published?: boolean; audioFeatureEnabled?: boolean }) {
  const [supabase] = useState(() => createClient());
  const latestRequest = useRef(0);
  const memorialContext = useRef(0);
  const latestAudioTracksRequest = useRef(0);
  const [job, setJob] = useState<RenderJob | null>(null);
  const [realtimeState, setRealtimeState] = useState("CONNECTING");
  const [loading, setLoading] = useState(true);
  const [statusError, setStatusError] = useState("");
  const [busy, setBusy] = useState(false);
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewBusy, setPreviewBusy] = useState(false);
  const previewVersion = useRef(0);
  const [error, setError] = useState("");
  const [approvalNotice, setApprovalNotice] = useState("");
  const [visualStyle, setVisualStyle] = useState<VisualStyle>("auto");
  const [audioOptions, setAudioOptions] = useState<RenderAudioOptions>(DEFAULT_RENDER_AUDIO_OPTIONS);
  const [audioTracks, setAudioTracks] = useState<MemorialAudioTrack[]>([]);
  const [audioTracksLoading, setAudioTracksLoading] = useState(false);
  const [audioUploadBusy, setAudioUploadBusy] = useState(false);
  const [audioRetireBusy, setAudioRetireBusy] = useState(false);
  const [confirmRetireTrackId, setConfirmRetireTrackId] = useState<string | null>(null);
  const [audioError, setAudioError] = useState("");
  const [audioMessage, setAudioMessage] = useState("");
  const selectedTrack = audioTracks.find(track => track.is_selected) ?? null;

  const loadLatest = useCallback(async () => {
    // Ignore responses from a previous memorial or an older overlapping refresh.
    const requestId = ++latestRequest.current;
    // Keep the last confirmed job visible while refreshing; a failed read must not erase durable state.
    setStatusError("");
    const fields = "id,status,progress,current_step,error_log,youtube_upload_status,youtube_video_url,youtube_owner_approved_at,youtube_owner_approved_by,created_at,options";
    const { data, error: queryError } = await supabase.from("render_jobs")
      .select(audioFeatureEnabled ? `${fields},music_track_id` : fields)
      .eq("memorial_id", memorialId).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (requestId !== latestRequest.current) return;
    if (queryError) {
      setStatusError("No se pudo consultar el estado del video. No podemos confirmar si existe un trabajo.");
      setLoading(false);
      return;
    }
    const nextJob = data as unknown as RenderJob | null;
    setJob(nextJob);
    setLoading(false);
    if (nextJob?.options) {
      const stored = nextJob.options;
      const style = visualStyleSchema.safeParse(stored.visual_style);
      setVisualStyle(style.success ? style.data : "auto");
      const trackId = nextJob.music_track_id ?? (typeof stored.music_track_id === "string" ? stored.music_track_id : null);
      if (stored.music_track === "memorial_track" && trackId) {
        setAudioOptions({ voice_id: stored.voice_id === "es-AR-TomasNeural" ? "es-AR-TomasNeural" : "es-AR-ElenaNeural",
          include_narration: stored.include_narration !== false, music_track: "memorial_track", music_track_id: trackId });
      } else {
        setAudioOptions({ voice_id: stored.voice_id === "es-AR-TomasNeural" ? "es-AR-TomasNeural" : "es-AR-ElenaNeural",
          include_narration: stored.include_narration !== false,
          music_track: stored.music_track === "default_instrumental" ? "default_instrumental" : "none" });
      }
    }
  }, [audioFeatureEnabled, memorialId, supabase]);

  const loadAudioTracks = useCallback(async () => {
    const contextId = memorialContext.current;
    const requestId = ++latestAudioTracksRequest.current;
    if (!audioFeatureEnabled || published) { setAudioTracks([]); setAudioTracksLoading(false); return; }
    setAudioTracksLoading(true); setAudioError("");
    try {
      const response = await fetch(`/api/memorials/${memorialId}/audio`, { cache: "no-store" });
      const result = await response.json();
      if (contextId !== memorialContext.current || requestId !== latestAudioTracksRequest.current) return;
      if (!response.ok) { setAudioError(result.error || "No se pudieron consultar las pistas propias."); return; }
      setAudioTracks(Array.isArray(result.tracks) ? result.tracks as MemorialAudioTrack[] : []);
    } catch { if (contextId === memorialContext.current && requestId === latestAudioTracksRequest.current) setAudioError("No se pudo conectar con el catálogo privado de audio."); }
    finally { if (contextId === memorialContext.current && requestId === latestAudioTracksRequest.current) setAudioTracksLoading(false); }
  }, [audioFeatureEnabled, memorialId, published]);

  useEffect(() => {
    let active = true;
    memorialContext.current += 1;
    setJob(null);
    setAudioTracks([]);
    setAudioOptions(DEFAULT_RENDER_AUDIO_OPTIONS);
    setVisualStyle("auto");
    setAudioTracksLoading(false);
    setAudioUploadBusy(false);
    setAudioRetireBusy(false);
    setAudioError("");
    setAudioMessage("");
    setApprovalNotice("");
    setConfirmRetireTrackId(null);
    setBusy(false);
    setError("");
    setStatusError("");
    setLoading(true);
    const refresh = async () => { await loadLatest(); if (active) setLoading(false); };
    void refresh();
    if (audioFeatureEnabled && !published) void loadAudioTracks();
    const channel = supabase.channel(`render-job-${memorialId}`).on("postgres_changes", {
      event: "*", schema: "public", table: "render_jobs", filter: `memorial_id=eq.${memorialId}`,
    }, payload => {
      if (active && payload.new && "id" in payload.new) {
        // A Realtime row is newer than any read that was still in flight when it arrived.
        // Invalidate those reads so their delayed snapshots cannot roll the panel back.
        latestRequest.current += 1;
        const next = payload.new as RenderJob;
        setJob(current => !current || current.id === next.id || new Date(next.created_at) >= new Date(current.created_at) ? next : current);
        // The subscription includes every job for this memorial. If no job is visible yet,
        // this event may belong to an older job; reconcile against the newest durable row.
        void loadLatest();
      }
    }).subscribe(status => {
      if (!active) return;
      setRealtimeState(status);
      if (status === "SUBSCRIBED") void loadLatest();
    });
    return () => { active = false; memorialContext.current += 1; latestAudioTracksRequest.current += 1; latestRequest.current += 1; void supabase.removeChannel(channel); };
  }, [audioFeatureEnabled, loadAudioTracks, loadLatest, memorialId, published, supabase]);

  async function uploadAudio(event: ChangeEvent<HTMLInputElement>) {
    const contextId = memorialContext.current;
    const file = event.target.files?.[0]; event.target.value = "";
    if (!file || !audioFeatureEnabled || published || active) return;
    setAudioError(""); setAudioMessage("");
    if (file.size < MIN_AUDIO_BYTES || file.size > MAX_AUDIO_BYTES) { setAudioError("La pista debe pesar entre 1 y 50 MiB."); return; }
    setAudioUploadBusy(true);
    try {
      const form = new FormData(); form.append("file", file);
      const response = await fetch(`/api/memorials/${memorialId}/audio`, { method: "POST", body: form });
      const result = await response.json();
      if (contextId !== memorialContext.current) return;
      if (!response.ok || !result.track?.id) { setAudioError(result.error || "No se pudo cargar la pista."); return; }
      const track = result.track as MemorialAudioTrack;
      setAudioTracks(current => [track, ...current.filter(item => item.id !== track.id && !item.is_selected)]);
      setAudioOptions(current => ({ voice_id: current.voice_id, include_narration: current.include_narration,
        music_track: "memorial_track", music_track_id: track.id }));
      setAudioMessage("Pista cargada y seleccionada para el próximo trabajo. El archivo permanece privado.");
    } catch { if (contextId === memorialContext.current) setAudioError("No se pudo confirmar la carga. Revisá el estado antes de volver a intentarlo."); }
    finally { if (contextId === memorialContext.current) setAudioUploadBusy(false); }
  }

  async function retireAudio(trackId: string) {
    const contextId = memorialContext.current;
    if (!audioFeatureEnabled || published || active) return;
    if (confirmRetireTrackId !== trackId) { setConfirmRetireTrackId(trackId); return; }
    setAudioRetireBusy(true); setAudioError(""); setAudioMessage("");
    try {
      const response = await fetch(`/api/memorials/${memorialId}/audio?trackId=${encodeURIComponent(trackId)}`, { method: "DELETE" });
      const result = await response.json();
      if (contextId !== memorialContext.current) return;
      if (!response.ok) { setAudioError(result.error || "No se pudo solicitar el retiro."); return; }
      setAudioTracks(current => current.filter(track => track.id !== trackId));
      setAudioOptions(current => current.music_track === "memorial_track" && current.music_track_id === trackId
        ? { voice_id: current.voice_id, include_narration: current.include_narration, music_track: "none" } : current);
      setConfirmRetireTrackId(null);
      setAudioMessage("Retiro solicitado. El archivo seguirá privado y la limpieza quedará a cargo del proceso de reconciliación.");
    } catch { if (contextId === memorialContext.current) setAudioError("No se pudo confirmar la solicitud de retiro."); }
    finally { if (contextId === memorialContext.current) setAudioRetireBusy(false); }
  }

  useEffect(() => { previewVersion.current += 1; setPreviewUrl(""); setPreviewBusy(false); }, [job?.id]);

  async function enqueueRender() {
    if (published) return;
    const contextId = memorialContext.current;
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/memorials/${memorialId}/render`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...audioOptions, visual_style: visualStyle }),
      });
      const result = await response.json();
      if (contextId !== memorialContext.current) return;
      if (!response.ok) setError(result.error || "No se pudo enviar la solicitud de render.");
      else if (result.job) setJob(result.job as RenderJob);
    } catch {
      // The server may have committed the enqueue before the response was lost.
      // Reconcile the durable queue state before inviting the owner to retry.
      if (contextId !== memorialContext.current) return;
      await loadLatest();
      if (contextId === memorialContext.current) setError("No pudimos confirmar la respuesta. Actualizamos el estado del trabajo; revisá si ya está en cola antes de volver a solicitarlo.");
    }
    finally { if (contextId === memorialContext.current) setBusy(false); }
  }

  async function openVideoPreview() {
    if (!job) return null;
    const contextId = memorialContext.current;
    const version = ++previewVersion.current;
    setPreviewBusy(true); setError("");
    try {
      const response = await fetch(`/api/memorials/${memorialId}/render`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "preview", jobId: job.id })
      });
      const result = await response.json();
      if (contextId !== memorialContext.current || version !== previewVersion.current) return null;
      if (!response.ok || typeof result.url !== "string") {
        setError(result.error || "No se pudo abrir el video."); return null;
      }
      setPreviewUrl(result.url);
      return result.url as string;
    } catch { if (contextId === memorialContext.current && version === previewVersion.current) setError("No se pudo conectar con la vista previa."); return null; }
    finally { if (contextId === memorialContext.current && version === previewVersion.current) setPreviewBusy(false); }
  }

  async function approveYouTube() {
    const contextId = memorialContext.current;
    if (!job || published || job.status !== "completed" || job.youtube_owner_approved_at) return;
    setBusy(true); setError(""); setApprovalNotice("");
    try {
      const response = await fetch(`/api/memorials/${memorialId}/youtube-approval`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId: job.id }), cache: "no-store"
      });
      const result = await response.json();
      if (contextId !== memorialContext.current) return;
      if (!response.ok) throw new Error(result.error || "No se pudo registrar tu aprobación.");
      setApprovalNotice("Aprobación registrada. La subida no listada podrá comenzar cuando el worker reclame el trabajo.");
      await loadLatest();
    } catch (reason) {
      if (contextId === memorialContext.current) setError(reason instanceof Error ? reason.message : "No se pudo registrar tu aprobación.");
    } finally { if (contextId === memorialContext.current) setBusy(false); }
  }

  async function retryYouTube() {
    const contextId = memorialContext.current;
    if (!job) return;
    setBusy(true); setError("");
    try {
      const { data, error: rpcError } = await supabase.rpc("retry_youtube_upload", { p_job_id: job.id });
      if (contextId !== memorialContext.current) return;
      if (rpcError || !data) {
        // The retry RPC may have committed even when its response was lost.
        // Re-read the durable row before asking the owner to retry again.
        await loadLatest();
        if (contextId !== memorialContext.current) return;
        setError("No pudimos confirmar la respuesta. Actualizamos el estado guardado; si la subida sigue en error, podés volver a intentarlo.");
      } else {
        setJob(data as RenderJob);
      }
    } catch {
      // A transport failure is ambiguous: reconcile before offering another retry.
      if (contextId !== memorialContext.current) return;
      await loadLatest();
      if (contextId === memorialContext.current) setError("No pudimos confirmar la respuesta. Actualizamos el estado guardado; si la subida sigue en error, podés volver a intentarlo.");
    }
    finally { if (contextId === memorialContext.current) setBusy(false); }
  }

  const active = Boolean(job && (job.status === "pending" || job.status === "processing" ||
    (job.status === "completed" && ["pending", "processing", "retry", "error"].includes(job.youtube_upload_status))));

  function changeMusicTrack(value: string) {
    if (value === "memorial_track") {
      if (!selectedTrack) return;
      setAudioOptions(current => ({ voice_id: current.voice_id, include_narration: current.include_narration,
        music_track: "memorial_track", music_track_id: selectedTrack.id }));
    } else if (value === "none" || value === "default_instrumental") {
      setAudioOptions(current => ({ voice_id: current.voice_id, include_narration: current.include_narration, music_track: value }));
    }
  }

  return (
    <section className="space-y-4 border-t border-slate/10 pt-7" aria-live="polite">
      <div><h2 className="font-display text-2xl font-semibold">Video homenaje</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">El video se procesa en segundo plano. Primero se guarda en almacenamiento privado y luego, únicamente después de tu aprobación, se sube al canal autorizado de YouTube como no listado.</p></div>

      {!published && <section className="space-y-3 rounded-xl border border-slate/10 bg-white p-4" aria-labelledby="memorial-audio-title">
        <div><h3 id="memorial-audio-title" className="font-semibold">Música del homenaje</h3>
          <p className="mt-1 text-sm text-slate-500">Podés usar la pista instrumental de InMemori o incorporar una pista propia/licenciada para este homenaje.</p></div>
        {audioFeatureEnabled ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium">Pistas privadas de este homenaje</p>
              <button type="button" onClick={() => void loadAudioTracks()} disabled={audioTracksLoading || audioUploadBusy || audioRetireBusy} className="text-sm font-semibold text-amber-800 underline disabled:opacity-50">{audioTracksLoading ? "Actualizando…" : "Actualizar"}</button>
            </div>
            <label className="block text-sm font-medium">Cargar pista propia (MP3, M4A, AAC, WAV, OGG o FLAC; 1–50 MiB)
              <input type="file" accept=".mp3,.m4a,.aac,.wav,.ogg,.flac,audio/mpeg,audio/mp4,audio/aac,audio/wav,audio/ogg,audio/flac"
                onChange={uploadAudio} disabled={active || audioUploadBusy || audioRetireBusy}
                className="mt-2 block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-slate-100 file:px-4 file:py-2 file:font-semibold" />
            </label>
            {audioUploadBusy && <p role="status" className="text-sm text-slate-500">Validando y cargando en almacenamiento privado…</p>}
            {audioTracksLoading ? <p className="text-sm text-slate-500">Consultando catálogo privado…</p> : audioTracks.length === 0
              ? <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">Todavía no hay pistas propias disponibles.</p>
              : <ul className="space-y-2">{audioTracks.map(track => <li key={track.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate/10 p-3">
                <div className="min-w-0"><p className="text-sm font-semibold">{track.mime_type.replace("audio/", "").toUpperCase()} · {formatAudioSize(track.byte_size)}</p>
                  <p className="text-xs text-slate-500">{track.is_selected ? "Seleccionada para el próximo render" : "Disponible"}</p></div>
                <div className="flex items-center gap-2">
                  {track.is_selected && <span className="rounded-full bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-800">Seleccionada</span>}
                  <button type="button" onClick={() => void retireAudio(track.id)} disabled={active || audioRetireBusy || audioUploadBusy} className="rounded-full border border-slate/20 px-3 py-1.5 text-xs font-semibold disabled:opacity-50">{confirmRetireTrackId === track.id ? "Confirmar retiro" : "Retirar"}</button>
                </div></li>)}</ul>}
            {selectedTrack && <p className="text-xs text-slate-500">Al cargar otra pista, la nueva queda seleccionada y la anterior se retira sin sobrescribir su archivo.</p>}
          </div>
        ) : <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">La carga de pistas propias está deshabilitada de forma preventiva. Se habilitará únicamente después de autorizar y preparar la migración 042 y el bucket privado, y activar las dos banderas operativas del servidor. No se enviarán solicitudes de carga, listado ni retiro mientras permanezca deshabilitada.</p>}
        {audioMessage && <p role="status" className="text-sm text-emerald-800">{audioMessage}</p>}
        {audioError && <p role="alert" className="text-sm text-red-700">{audioError}</p>}
      </section>}

      {!published && !active && job?.status !== "completed" && <fieldset disabled={busy} className="space-y-3 rounded-xl border border-slate/10 bg-white p-4">
        <legend className="px-1 text-sm font-semibold">Presentación automática</legend>
        <p className="text-sm text-slate-600">InMemori elige movimientos y tiempos automáticamente. Si el servicio de IA está disponible, recibe solo la cantidad y proporciones de las fotos. Las imágenes permanecen en InMemori.</p>
        <label className="block text-sm">Estilo visual
          <select value={visualStyle} onChange={event => setVisualStyle(event.target.value as VisualStyle)} className="mt-1 w-full rounded-lg border border-slate/20 bg-white px-3 py-2">
            <option value="auto">Automático · Combinación suave</option><option value="delicate">Delicado · Más pausado</option><option value="warm">Cercano · Desplazamientos suaves</option><option value="classic">Clásico · Fotografías estáticas</option>
          </select>
        </label>
      </fieldset>}

      {!published && !active && job?.status !== "completed" && <fieldset disabled={busy} className="space-y-3 rounded-xl border border-slate/10 bg-white p-4">
        <legend className="px-1 text-sm font-semibold">Opciones de audio por trabajo</legend>
        <label className="block text-sm">Voz de narración
          <select value={audioOptions.voice_id} onChange={event => setAudioOptions(current => ({ ...current, voice_id: event.target.value as RenderAudioOptions["voice_id"] }))} className="mt-1 w-full rounded-lg border border-slate/20 bg-white px-3 py-2">
            <option value="es-AR-ElenaNeural">Elena · Español argentino</option><option value="es-AR-TomasNeural">Tomás · Español argentino</option>
          </select></label>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={audioOptions.include_narration} onChange={event => setAudioOptions(current => ({ ...current, include_narration: event.target.checked }))} className="mt-1" />
          <span><strong>Incluir narración</strong><span className="block text-xs text-slate-500">Lee el nombre, epitafio y biografía.</span></span></label>
        <label className="block text-sm">Música
          <select value={audioOptions.music_track} onChange={event => changeMusicTrack(event.target.value)} className="mt-1 w-full rounded-lg border border-slate/20 bg-white px-3 py-2">
            <option value="none">Sin música</option><option value="default_instrumental">Instrumental de InMemori</option>
            <option value="memorial_track" disabled={!audioFeatureEnabled || !selectedTrack}>Mi pista propia/licenciada</option>
          </select>
          {audioOptions.music_track === "memorial_track" && <span className="mt-1 block text-xs text-slate-500">Se enviará únicamente el ID de la pista seleccionada; nunca una ruta o URL de Storage.</span>}
        </label>
      </fieldset>}

      {loading ? <p className="text-sm text-slate-500">Consultando estado…</p> : statusError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4">
          <p role="alert" className="text-sm text-red-800">{statusError}</p>
          {job && <p className="mt-2 text-sm text-slate-700">
            Último estado confirmado: {statusLabels[job.status]} ({job.progress}%). Este dato se conserva, pero no pudimos verificar si hubo cambios posteriores.
          </p>}
          <button type="button" onClick={() => void loadLatest()} className="mt-3 rounded-full border border-red-300 px-4 py-2 text-sm font-semibold text-red-900">Reintentar lectura</button>
        </div>
      ) : job ? (
        <div className="rounded-xl border border-slate/10 bg-slate-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><strong>{statusLabels[job.status]}</strong><span className="text-slate-500">{job.progress}%</span></div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-amber-600 transition-all" style={{ width: `${job.progress}%` }} /></div>
          <p className="mt-3 text-sm text-slate-700">{job.current_step}</p><p className="mt-1 text-xs text-slate-500">YouTube: {youtubeLabels[job.youtube_upload_status]}</p>
          <p className="mt-1 text-xs text-slate-400">Actualización en tiempo real: {realtimeState === "SUBSCRIBED" ? "conectada" : "reconectando"}</p>
          {job.youtube_video_url && job.youtube_upload_status === "uploaded" && <a href={job.youtube_video_url} target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm font-semibold text-amber-800 underline">Abrir video privado en YouTube</a>}
          {job.error_log && <p role="alert" className="mt-3 break-words text-xs text-red-700">{job.error_log}</p>}
          {job.youtube_upload_status === "error" && job.youtube_owner_approved_at && <button type="button" disabled={busy} onClick={retryYouTube} className="mt-3 rounded-full border border-slate/20 px-4 py-2 text-sm font-semibold disabled:opacity-50">Reintentar subida privada</button>}
        </div>
      ) : <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">Todavía no se generó un video para este homenaje.</p>}

      {!published && job?.status === "completed" && <section className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4" aria-labelledby="video-review-title">
        <h3 id="video-review-title" className="font-semibold text-slate">Vista previa del video</h3>
        <p className="text-sm text-slate-700">Reproducí y revisá el MP4 guardado en InMemori. No se enviará a YouTube hasta que confirmes expresamente tu aprobación.</p>
        {!previewUrl && <button type="button" onClick={() => void openVideoPreview()} disabled={previewBusy} className="rounded-full border border-slate/25 px-4 py-2 text-sm font-semibold disabled:opacity-50">
          {previewBusy ? "Abriendo video…" : "Ver video generado"}
        </button>}
        {previewUrl && <VideoPreviewPlayer src={previewUrl} onRenew={openVideoPreview} renewing={previewBusy} />}
        {job.youtube_owner_approved_at ? (
          <div role="status" className="space-y-1 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-950">
            <p className="font-semibold">Aprobación registrada</p>
            <p><span className="font-medium">Fecha:</span>{" "}
              <time dateTime={job.youtube_owner_approved_at}>{formatOwnerApprovalDate(job.youtube_owner_approved_at)}</time>
            </p>
            <p>{ownerApprovalStatusMessage(job.youtube_upload_status)}</p>
            <p className="text-xs text-emerald-800">Destino autorizado: YouTube no listado. Cualquier persona con el enlace podrá verlo.</p>
          </div>
        ) : ["pending", "retry", "error"].includes(job.youtube_upload_status) ? (
          <div className="space-y-2 rounded-lg border border-amber-200 bg-white p-3">
            <p id="youtube-owner-approval-explanation" className="text-sm text-slate-700">La vista previa es privada. Confirmá que el resultado está correcto para autorizar una única subida a YouTube como video no listado.</p>
            <button type="button" disabled={busy || previewBusy || !previewUrl} aria-describedby="youtube-owner-approval-explanation" onClick={() => void approveYouTube()} className="rounded-full bg-[#263A34] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
              {busy ? "Registrando aprobación…" : previewUrl ? "Aprobar envío a YouTube" : "Primero abrí la vista previa"}
            </button>
          </div>
        ) : <p className="rounded-lg bg-slate-100 p-3 text-sm text-slate-600">La subida todavía no está disponible para aprobación. Actualizá el estado cuando el MP4 esté listo.</p>}
        {approvalNotice && <p role="status" className="text-sm text-emerald-800">{approvalNotice}</p>}
      </section>}

      {published && <p className="rounded-xl border border-slate/10 bg-slate-50 p-4 text-sm text-slate-600">El homenaje está publicado. La configuración y generación del video quedan en modo de solo lectura; podés reproducir el MP4 privado desde esta cuenta.</p>}
      {published && job?.status === "completed" && <PrivateMemorialVideoPlayback slug={slug} />}
      {!published && <button type="button" disabled={busy || active || job?.status === "completed"} onClick={enqueueRender} className="rounded-full bg-slate px-6 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
        {busy ? "Procesando solicitud…" : active ? "Video en proceso" : job?.status === "completed" ? "Video renderizado" : job?.status === "failed" ? "Reintentar render" : "Generar video automáticamente"}
      </button>}
      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
      <p className="text-xs leading-5 text-slate-500">Las opciones de voz, narración y música se guardan por trabajo y se conservan en los reintentos. La subida de YouTube queda no listada: cualquier persona con el enlace podrá verla. No se envía antes de tu aprobación explícita. Si falla, el MP4 permanece en el bucket privado para permitir reintentos.</p>
    </section>
  );
}
