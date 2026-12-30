"use client";

import { useRef, useState } from "react";
import { clampVideoPosition, formatVideoTime } from "@/lib/video-playback-controls";

export function VideoPreviewPlayer({ src, onRenew, renewing = false }: {
  src: string;
  onRenew: () => Promise<string | null>;
  renewing?: boolean;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const resume = useRef<{ position: number; playing: boolean } | null>(null);
  const [rate, setRate] = useState(1);
  const [elapsed, setElapsed] = useState(0);
  const [duration, setDuration] = useState(0);
  const [failed, setFailed] = useState(false);

  async function renew() {
    const element = video.current;
    if (!element) return;
    const saved = { position: element.currentTime, playing: !element.paused && !element.ended };
    resume.current = saved;
    element.pause();
    setFailed(false);
    const nextUrl = await onRenew();
    if (!nextUrl || nextUrl === src) {
      resume.current = null;
      if (saved.playing) void element.play().catch(() => { /* El usuario puede iniciar la reproducción. */ });
    }
  }

  function skip(seconds: number) {
    const element = video.current;
    if (!element) return;
    element.currentTime = clampVideoPosition(element.currentTime + seconds, element.duration);
    setElapsed(element.currentTime);
  }

  return <div className="space-y-3">
    <video ref={video} controls playsInline preload="metadata" src={src} className="w-full rounded-xl bg-black"
      onLoadedMetadata={() => {
        const element = video.current;
        if (!element) return;
        setFailed(false);
        setDuration(Number.isFinite(element.duration) ? element.duration : 0);
        element.playbackRate = rate;
        const saved = resume.current;
        if (saved) {
          element.currentTime = clampVideoPosition(saved.position, element.duration);
          setElapsed(element.currentTime);
          resume.current = null;
          if (saved.playing) void element.play().catch(() => { /* El usuario puede iniciar la reproducción. */ });
        }
      }}
      onTimeUpdate={() => { if (video.current && !resume.current) setElapsed(video.current.currentTime); }}
      onError={() => setFailed(true)}>
      Tu navegador no puede reproducir este video.
    </video>
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <button type="button" onClick={() => skip(-10)} className="rounded-full border border-slate/20 px-3 py-2">−10 s</button>
      <button type="button" onClick={() => skip(10)} className="rounded-full border border-slate/20 px-3 py-2">+10 s</button>
      <span className="text-slate-600">{formatVideoTime(elapsed)} / {formatVideoTime(duration)}</span>
      <label className="ml-auto flex items-center gap-2">Velocidad
        <select value={rate} onChange={event => {
          const next = Number(event.target.value);
          setRate(next);
          if (video.current) video.current.playbackRate = next;
        }} className="rounded-lg border border-slate/20 bg-white px-2 py-2">
          {[0.5, 0.75, 1, 1.25, 1.5, 2].map(value => <option key={value} value={value}>{value}×</option>)}
        </select>
      </label>
    </div>
    {failed && <p role="alert" className="text-sm text-red-800">No se pudo reproducir el video. Renová el enlace para continuar.</p>}
    <button type="button" onClick={() => void renew()} disabled={renewing} className="rounded-full border border-slate/20 px-4 py-2 text-sm font-semibold disabled:opacity-50">
      {renewing ? "Renovando…" : "Renovar enlace y conservar posición"}
    </button>
  </div>;
}
