"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { PRIVATE_VIDEO_SIGNED_URL_TTL_SECONDS } from "@/lib/private-video-playback";

export default function PrivateMemorialVideoPlayback({ slug }: { slug: string }) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [expiresIn, setExpiresIn] = useState<number | null>(null);
  const [loginRequired, setLoginRequired] = useState(false);
  const [playbackSlug, setPlaybackSlug] = useState<string | null>(null);
  const [loginSlug, setLoginSlug] = useState<string | null>(null);
  const requestVersion = useRef(0);

  useEffect(() => {
    requestVersion.current += 1;
    setUrl(""); setPlaybackSlug(null); setExpiresIn(null); setBusy(false);
    setError(""); setLoginRequired(false); setLoginSlug(null);
    return () => { requestVersion.current += 1; };
  }, [slug]);

  async function requestPlayback() {
    const requestedSlug = slug;
    const version = ++requestVersion.current;
    setBusy(true);
    setError("");
    setUrl("");
    setExpiresIn(null);
    setLoginRequired(false);
    try {
      const response = await fetch(`/api/memorials/by-slug/${encodeURIComponent(requestedSlug)}/private-video`, {
        method: "GET",
        cache: "no-store",
        credentials: "same-origin"
      });
      const result = await response.json();
      if (version !== requestVersion.current) return;
      if (response.status === 401) { setLoginRequired(true); setLoginSlug(requestedSlug); }
      if (!response.ok || typeof result.url !== "string" || result.expiresIn !== PRIVATE_VIDEO_SIGNED_URL_TTL_SECONDS) {
        throw new Error(result.error || "No se pudo habilitar el video privado.");
      }
      setUrl(result.url);
      setPlaybackSlug(requestedSlug);
      setExpiresIn(result.expiresIn);
    } catch (reason) {
      if (version === requestVersion.current) setError(reason instanceof Error ? reason.message : "No se pudo habilitar el video privado.");
    } finally {
      if (version === requestVersion.current) setBusy(false);
    }
  }

  return (
    <section className="mx-auto mt-10 max-w-2xl rounded-xl border border-amber-200 bg-amber-50 p-4" aria-labelledby="private-video-title">
      <h2 id="private-video-title" className="font-display text-lg font-semibold">Video privado del homenaje</h2>
      <p className="mt-2 text-sm leading-6 text-amber-950">
        La copia MP4 permanece en almacenamiento privado. Solo el titular autenticado puede solicitar una reproducción temporal; los visitantes no reciben acceso al archivo.
      </p>
      <button type="button" onClick={() => void requestPlayback()} disabled={busy} className="mt-3 rounded-full bg-[#0F172A] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">
        {busy ? "Verificando titularidad…" : url ? "Renovar acceso temporal" : "Reproducir MP4 privado"}
      </button>
      {error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
      {loginRequired && loginSlug === slug && <Link href={`/login?next=${encodeURIComponent(`/m/${slug}`)}`} className="mt-3 inline-flex rounded-full border border-amber-800 px-4 py-2 text-sm font-semibold text-amber-950 hover:bg-amber-100">
        Iniciar sesión como titular y volver al homenaje
      </Link>}
      {url && playbackSlug === slug && <div className="mt-4 space-y-2">
        <video controls playsInline preload="none" src={url} className="w-full rounded-xl bg-black" onError={() => setError("El enlace temporal venció o el archivo no pudo reproducirse. Solicitá un acceso nuevo.")}>
          Tu navegador no puede reproducir este video.
        </video>
        <p className="text-xs text-slate-600">Acceso temporal válido durante {expiresIn} segundos. No se guarda en la copia sin conexión ni se publica en YouTube.</p>
      </div>}
    </section>
  );
}
