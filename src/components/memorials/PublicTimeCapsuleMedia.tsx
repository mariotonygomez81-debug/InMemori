"use client";

import { useEffect, useState } from "react";

type Capsule = {
  capsule_key: string;
  title: string;
  message: string;
  unlock_date: string;
  released_at: string;
};
type Attachment = {
  title: string;
  unlock_date: string;
  mime_type: string;
  byte_size: number;
  created_at: string;
  url: string;
  expires_in_seconds: number;
};

function sizeLabel(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export default function PublicTimeCapsuleMedia({ slug, capsules }: { slug: string; capsules: Capsule[] }) {
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetch(`/api/public/memorials/${encodeURIComponent(slug)}/time-capsule-media`, {
      cache: "no-store",
      signal: controller.signal
    }).then(async response => {
      const data = await response.json();
      if (!response.ok || !Array.isArray(data.attachments)) {
        throw new Error("PUBLIC_CAPSULE_MEDIA_UNAVAILABLE");
      }
      if (!controller.signal.aborted) setAttachments(data.attachments as Attachment[]);
    }).catch(() => {
      if (!controller.signal.aborted) setError("No pudimos cargar los archivos multimedia publicados. Volvé a intentar más tarde.");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [slug]);

  return <section className="mx-auto mt-12 max-w-2xl rounded-2xl border border-amber-200 bg-white p-5 sm:p-7" aria-labelledby="time-capsules-title">
    <p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-700">Mensajes que esperaron su momento</p>
    <h2 id="time-capsules-title" className="mt-1 font-display text-2xl font-semibold">Cápsulas del tiempo</h2>
    {loading && <p className="mt-4 text-sm text-slate-500" role="status">Cargando recuerdos multimedia publicados…</p>}
    {error && <p className="mt-4 text-sm text-red-700" role="alert">{error}</p>}
    <ul className="mt-5 space-y-4">{capsules.map(capsule => {
      const media = attachments.filter(item => item.title === capsule.title && item.unlock_date === capsule.unlock_date);
      return <li key={`${capsule.title}:${capsule.unlock_date}`} className="rounded-xl border border-slate-200 bg-[#FAF9F6] p-4 sm:p-5">
        <h3 className="font-display text-lg font-semibold">{capsule.title}</h3>
        {capsule.message && <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-slate-700">{capsule.message}</p>}
        {!capsule.message && media.length > 0 && <p className="mt-3 text-sm leading-7 text-slate-600">Este recuerdo se conserva en formato multimedia.</p>}
        {media.length > 0 && <ul className="mt-4 grid gap-3 sm:grid-cols-2" aria-label="Archivos multimedia de la cápsula">
          {media.map(item => <li key={item.url} className="min-w-0 rounded-lg border border-slate-200 bg-white p-2">
            {item.mime_type.startsWith("image/") && <img src={item.url} alt="Imagen publicada en la cápsula" className="max-h-64 w-full rounded-md object-contain" />}
            {item.mime_type.startsWith("video/") && <video controls preload="none" className="max-h-64 w-full rounded-md" src={item.url}>Tu navegador no puede reproducir este vídeo.</video>}
            {item.mime_type.startsWith("audio/") && <audio controls preload="none" className="w-full" src={item.url}>Tu navegador no puede reproducir este audio.</audio>}
            {item.mime_type === "application/pdf" && <a href={item.url} target="_blank" rel="noreferrer" className="block rounded-md bg-slate-50 p-4 text-sm font-semibold text-slate-800 underline">Abrir documento PDF</a>}
            <p className="mt-2 text-[11px] text-slate-500">{item.mime_type} · {sizeLabel(item.byte_size)}</p>
          </li>)}
        </ul>}
        <p className="mt-3 text-xs text-slate-500">Abierta el {new Intl.DateTimeFormat("es-AR", { dateStyle: "long", timeStyle: "short" }).format(new Date(capsule.released_at))}</p>
      </li>;
    })}</ul>
  </section>;
}
