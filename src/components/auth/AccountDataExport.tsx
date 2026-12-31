"use client";

import { useEffect, useState } from "react";

type MediaDownload = {
  id: string;
  type: string;
  fileName: string;
  mimeType: string;
  byteSize: number | null;
  url: string;
};

const mediaTypeLabels: Record<string, string> = {
  photo: "Fotografía original",
  audio: "Audio original",
  video: "Video del homenaje",
  qr_stl: "Placa QR para impresión 3D (STL)",
  qr_svg: "Placa QR vectorial (SVG)"
};

export function AccountDataExport() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [mediaDownloads, setMediaDownloads] = useState<MediaDownload[]>([]);
  const [mediaExpiresAt, setMediaExpiresAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!mediaExpiresAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [mediaExpiresAt]);

  const mediaExpired = mediaExpiresAt !== null && now >= mediaExpiresAt;
  const remainingSeconds = mediaExpiresAt === null ? null : Math.max(0, Math.ceil((mediaExpiresAt - now) / 1000));
  const remainingLabel = remainingSeconds === null ? "" : `${Math.floor(remainingSeconds / 60)}:${String(remainingSeconds % 60).padStart(2, "0")}`;

  async function download() {
    setBusy(true);
    setMessage("");
    setError("");
    setMediaDownloads([]);
    setMediaExpiresAt(null);
    try {
      const response = await fetch("/api/account/export", { method: "GET", cache: "no-store", credentials: "same-origin" });
      if (!response.ok) {
        let detail = "No se pudo preparar la descarga. Intentá nuevamente.";
        try {
          const body = await response.json();
          if (typeof body.error === "string") detail = body.error;
        } catch { /* Keep the safe fallback message. */ }
        throw new Error(detail);
      }
      const payload: unknown = await response.json();
      if (!payload || typeof payload !== "object" || !("format" in payload) || payload.format !== "inmemori-account-export") {
        throw new Error("La exportación recibida no es válida. Volvé a intentarlo.");
      }
      const rawDownloads = "mediaDownloads" in payload && Array.isArray(payload.mediaDownloads)
        ? payload.mediaDownloads : [];
      const links = rawDownloads.filter((item): item is MediaDownload =>
        Boolean(item) && typeof item === "object"
        && typeof item.id === "string" && typeof item.type === "string"
        && typeof item.fileName === "string" && typeof item.mimeType === "string"
        && (typeof item.byteSize === "number" || item.byteSize === null)
        && typeof item.url === "string" && item.url.startsWith("https://")
      );
      const linksGeneratedAt = "mediaDownloadLinksGeneratedAt" in payload && typeof payload.mediaDownloadLinksGeneratedAt === "string"
        ? Date.parse(payload.mediaDownloadLinksGeneratedAt) : Number.NaN;
      const ttl = "mediaDownloadExpiresInSeconds" in payload && typeof payload.mediaDownloadExpiresInSeconds === "number"
        ? payload.mediaDownloadExpiresInSeconds : Number.NaN;
      const expiresAt = Number.isFinite(linksGeneratedAt) && Number.isFinite(ttl) && ttl > 0
        ? linksGeneratedAt + ttl * 1000 : null;
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      if (!blob.size) throw new Error("La exportación recibida no es válida. Volvé a intentarlo.");
      setMediaDownloads(links);
      setMediaExpiresAt(links.length ? expiresAt : null);
      setNow(Date.now());
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `inmemori-mis-datos-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage(links.length
        ? "La copia JSON está lista. Los enlaces privados de archivos tienen vencimiento y el contador indica cuánto tiempo queda."
        : "La copia JSON está lista. No encontramos archivos multimedia descargables asociados a tus homenajes.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo descargar la exportación.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-6 rounded-2xl border border-[#17232B]/10 bg-[#F7F3EB] p-4 sm:p-5" aria-labelledby="account-export-title">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="max-w-2xl">
          <h3 id="account-export-title" className="font-semibold text-[#17232B]">Una copia de tus datos</h3>
          <p className="mt-1 text-xs leading-5 text-slate-600">Descargá un archivo JSON con tu perfil, historias, pedidos, notificaciones, solicitudes de privacidad, registros de consentimiento, cápsulas, vínculos familiares y soporte. Después de preparar la copia, también vas a poder descargar fotos, audios, videos y placas QR disponibles mediante enlaces privados que vencen a los 10 minutos.</p>
        </div>
        <button type="button" onClick={() => void download()} disabled={busy}
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-[#17232B] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#263B47] disabled:cursor-not-allowed disabled:opacity-60">
          {busy ? "Preparando copia…" : mediaExpired ? "Preparar nuevos enlaces" : "Descargar mis datos"}
        </button>
      </div>
      {message && <p className="mt-3 text-sm text-emerald-800" role="status">{message}</p>}
      {mediaDownloads.length > 0 && <div className="mt-4 rounded-xl border border-[#17232B]/10 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-semibold text-[#17232B]">Archivos originales y artefactos disponibles</h4>
          {mediaExpired
            ? <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">Enlaces vencidos</span>
            : <span className="text-xs font-semibold tabular-nums text-slate-600" role="timer" aria-label={`Tiempo restante de los enlaces: ${remainingLabel}`}>Vencen en {remainingLabel}</span>}
        </div>
        <p className="mt-1 text-xs leading-5 text-slate-500">{mediaExpired
          ? "Por seguridad, estos enlaces ya no se pueden usar. Prepará una nueva copia para generar enlaces privados vigentes."
          : "Por privacidad, cada enlace es temporal y solo se genera después de autenticar tu cuenta."}</p>
        <ul className="mt-3 space-y-2">
          {mediaDownloads.map(file => <li key={file.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#17232B]">{mediaTypeLabels[file.type] ?? "Archivo de tu homenaje"}</p>
              <p className="break-all text-xs text-slate-500">{file.fileName}</p>
            </div>
            {mediaExpired
              ? <span className="text-xs text-slate-500">Enlace vencido</span>
              : <a href={file.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-[#17232B] underline">Descargar</a>}
          </li>)}
        </ul>
      </div>}
      {error && <p className="mt-3 text-sm text-red-700" role="alert">{error}</p>}
    </section>
  );
}
