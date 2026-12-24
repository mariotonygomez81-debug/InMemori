"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type SavedProfile = { slug: string; savedAt: number; expiresAt: number; photos: number };
type WorkerMessage = { type: string; slug?: string; progress?: number; message?: string; photos?: number; expiresAt?: number; profiles?: SavedProfile[] };
type InstallPromptEvent = Event & {
  prompt?: () => Promise<void>;
  userChoice?: Promise<{ outcome: "accepted" | "dismissed"; platform?: string }>;
};

function installationGuidance(platform: string) {
  if (platform === "ios") return "En Safari, tocá Compartir y elegí «Agregar a pantalla de inicio». Después confirmá «Agregar».";
  if (platform === "android") return "En Chrome, abrí el menú ⋮ y elegí «Instalar aplicación» o «Agregar a pantalla principal».";
  return "En Chrome, Edge u otro navegador compatible, buscá «Instalar InMemori» en la barra de direcciones o en el menú del navegador.";
}

export default function PublicMemorialOffline({ slug }: { slug: string }) {
  const [supported, setSupported] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState("");
  const [saved, setSaved] = useState<SavedProfile[]>([]);
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [installPlatform, setInstallPlatform] = useState("other");
  const [installHelpOpen, setInstallHelpOpen] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [storageInfo, setStorageInfo] = useState("");

  const refresh = useCallback(async () => {
    if (!("serviceWorker" in navigator)) return;
    const registration = await navigator.serviceWorker.ready;
    registration.active?.postMessage({ type: "LIST_PROFILES" });
    const estimate = await navigator.storage?.estimate();
    if (estimate?.usage !== undefined) setStorageInfo("Espacio utilizado por el sitio: " + (estimate.usage / (1024 * 1024)).toFixed(1) + " MB" + (estimate.quota ? " de " + (estimate.quota / (1024 * 1024)).toFixed(0) + " MB disponibles" : ""));
  }, []);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    setSupported(true);
    const ua = navigator.userAgent;
    const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    setInstallPlatform(isIOS ? "ios" : /Android/i.test(ua) ? "android" : "other");
    const isStandalone = window.matchMedia?.("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setInstalled(Boolean(isStandalone));
    const onInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setInstallPrompt(null);
      setInstallHelpOpen(false);
      setMessage("InMemori quedó instalada en este dispositivo.");
    };
    const onOnline = () => { void navigator.serviceWorker.ready.then(registration => registration.active?.postMessage({ type: "CLEANUP" })).catch(() => setMessage("No se pudo verificar la vigencia de las copias locales.")); };
    window.addEventListener("beforeinstallprompt", onInstall);
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener("online", onOnline);
    const onMessage = (event: MessageEvent<WorkerMessage>) => {
      const data = event.data;
      if (data.type === "SAVE_PROGRESS") { setBusy(true); setProgress(data.progress || 0); setMessage(data.message || "Guardando…"); }
      if (data.type === "SAVE_COMPLETE") { setBusy(false); setProgress(100); setMessage("Homenaje guardado en este dispositivo. " + (data.photos || 0) + " fotografías disponibles sin conexión."); void refresh().catch(() => setMessage("La copia se guardó, pero no se pudo actualizar la lista local.")); }
      if (data.type === "SAVE_ERROR") { setBusy(false); setMessage(data.message || "No se pudo guardar el homenaje."); }
      if (data.type === "DELETE_COMPLETE") { setMessage("Copia local eliminada."); void refresh().catch(() => setMessage("La copia se eliminó, pero no se pudo actualizar la lista local.")); }
      if (data.type === "DELETE_ERROR") setMessage(data.message || "No se pudo eliminar la copia local. Intentá nuevamente.");
      if (data.type === "PROFILE_LIST") setSaved(data.profiles || []);
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).then(() => refresh()).catch(() => setMessage("No se pudo activar el modo sin conexión."));
    return () => {
      window.removeEventListener("beforeinstallprompt", onInstall);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener("online", onOnline);
      navigator.serviceWorker.removeEventListener("message", onMessage);
    };
  }, [refresh]);

  const save = async () => {
    if (!navigator.onLine) { setMessage("Necesitás conexión para guardar el homenaje por primera vez."); return; }
    setBusy(true); setProgress(1); setMessage("Preparando copia segura…");
    try {
      const registration = await navigator.serviceWorker.ready;
      if (!registration.active) throw new Error("No hay un servicio activo para guardar la copia.");
      registration.active.postMessage({ type: "SAVE_PROFILE", slug });
    } catch {
      setBusy(false);
      setMessage("No se pudo iniciar el guardado sin conexión. Verificá la conexión e intentá nuevamente.");
    }
  };
  const remove = async (target: string) => {
    try {
      const registration = await navigator.serviceWorker.ready;
      if (!registration.active) throw new Error("No hay un servicio activo para eliminar la copia.");
      registration.active.postMessage({ type: "DELETE_PROFILE", slug: target });
    } catch {
      setMessage("No se pudo solicitar la eliminación de la copia local. Intentá nuevamente.");
    }
  };
  const install = async () => {
    if (installed) return;
    if (!installPrompt?.prompt) {
      setInstallHelpOpen(true);
      setMessage("Seguí las instrucciones para agregar InMemori a tu pantalla de inicio.");
      return;
    }
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      setInstallPrompt(null);
      if (choice?.outcome === "accepted") {
        setMessage("Aceptaste la instalación. El navegador confirmará cuando esté lista.");
      } else {
        setMessage("La instalación no se completó. Podés volver a intentarlo desde el menú del navegador.");
      }
    } catch {
      setInstallPrompt(null);
      setInstallHelpOpen(true);
      setMessage("No se pudo abrir el instalador del navegador. Usá las instrucciones manuales.");
    }
  };

  if (!supported) return null;
  return <section className="mx-auto mt-10 max-w-2xl rounded-2xl border border-amber-200 bg-white p-5 shadow-sm" aria-labelledby="offline-title">
    <h2 id="offline-title" className="font-display text-xl font-semibold">Cementerio Sin Conexión</h2>
    <p className="mt-2 text-sm leading-6 text-slate-600">Guardá voluntariamente este homenaje y sus fotografías autorizadas para consultarlos cuando no tengas señal.</p>
    <div className="mt-4 flex flex-wrap gap-2">
      <button type="button" onClick={save} disabled={busy} className="rounded-full bg-[#0F172A] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Guardando…" : "Guardar para ver sin señal"}</button>
      <button type="button" onClick={() => void install()} disabled={installed} aria-expanded={installHelpOpen} aria-controls="inmemori-install-help" className="rounded-full border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-800 disabled:cursor-default disabled:opacity-60">{installed ? "InMemori instalada" : installPrompt ? "Instalar InMemori" : "Cómo instalar InMemori"}</button>
      <Link href="/offline" className="inline-flex items-center rounded-full border border-amber-300 px-5 py-3 text-sm font-semibold text-amber-900">Ver biblioteca sin conexión</Link>
    </div>
    {installHelpOpen && !installed && <div id="inmemori-install-help" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4" aria-live="polite">
      <h3 className="text-sm font-semibold text-amber-950">Agregar InMemori a este dispositivo</h3>
      <p className="mt-2 text-sm leading-6 text-amber-950">{installationGuidance(installPlatform)}</p>
      <p className="mt-2 text-xs leading-5 text-amber-900">La disponibilidad de instalación depende del navegador. Instalar la aplicación no guarda automáticamente homenajes ni fotografías.</p>
      <button type="button" onClick={() => setInstallHelpOpen(false)} className="mt-3 min-h-10 rounded-full border border-amber-300 px-4 py-2 text-xs font-semibold text-amber-950">Cerrar instrucciones</button>
    </div>}
    {busy && <div className="mt-4" aria-live="polite"><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-amber-600 transition-all" style={{ width: progress + "%" }} /></div><p className="mt-2 text-xs text-slate-600">{progress}% · {message}</p></div>}
    {message && <p className="mt-3 text-sm text-slate-700" role="status">{message}</p>}
    {storageInfo && <p className="mt-2 text-xs text-slate-500">{storageInfo}</p>}
    <p className="mt-3 text-xs leading-5 text-slate-500">La copia incluye únicamente esta página pública, las fotos autorizadas y las cápsulas que ya estaban liberadas y autorizadas al guardarla. Las cápsulas que se liberen después aparecerán al actualizar la copia. Caduca a los 7 días. Si el titular retira el homenaje o revoca una cápsula, la copia se eliminará de este dispositivo cuando vuelva a conectarse y pueda verificarse el cambio. Un dispositivo que permanezca desconectado puede conservar temporalmente la copia hasta reconectarse o hasta su vencimiento.</p>
    {saved.length > 0 && <div className="mt-4 border-t border-slate-100 pt-3"><h3 className="text-sm font-semibold">Homenajes guardados en este dispositivo</h3><ul className="mt-2 space-y-2">{saved.map(item => <li key={item.slug} className="flex items-center justify-between gap-3 text-sm"><span className="truncate">/{item.slug} · vence {new Date(item.expiresAt).toLocaleDateString("es-AR")}</span><button type="button" onClick={() => remove(item.slug)} className="shrink-0 text-xs font-semibold text-amber-800 underline">Eliminar copia</button></li>)}</ul></div>}
  </section>;
}
