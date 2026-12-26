"use client";

import { useCallback, useEffect, useState } from "react";

type SavedProfile = { slug: string; name?: string; savedAt: number; expiresAt: number; photos: number };

export default function OfflineLibrary() {
  const [profiles, setProfiles] = useState<SavedProfile[]>([]);
  const [message, setMessage] = useState("Consultando las copias de este dispositivo…");
  const [supported, setSupported] = useState(true);

  const requestProfiles = useCallback(async () => {
    if (!("serviceWorker" in navigator)) {
      setSupported(false);
      setMessage("Este navegador no permite consultar copias sin conexión.");
      return;
    }
    const registration = await navigator.serviceWorker.ready;
    if (!registration.active) throw new Error("El servicio sin conexión todavía no está activo.");
    registration.active.postMessage({ type: "LIST_PROFILES" });
  }, []);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) {
      setSupported(false);
      setMessage("Este navegador no permite consultar copias sin conexión.");
      return;
    }
    const onMessage = (event: MessageEvent<{ type: string; profiles?: SavedProfile[]; message?: string }>) => {
      if (event.data.type === "PROFILE_LIST") {
        const next = (event.data.profiles || []).filter(item => typeof item.slug === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.slug));
        setProfiles(next);
        setMessage(next.length ? "" : "Todavía no hay homenajes guardados en este dispositivo.");
      }
      if (event.data.type === "DELETE_COMPLETE") {
        setMessage("Copia local eliminada. El homenaje original no se modificó.");
        void requestProfiles().catch(() => setMessage("La copia se eliminó, pero no se pudo actualizar la biblioteca."));
      }
      if (event.data.type === "DELETE_ERROR") setMessage(event.data.message || "No se pudo eliminar la copia local.");
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    navigator.serviceWorker.register("/sw.js", { scope: "/" })
      .then(() => requestProfiles())
      .catch(() => setMessage("No se pudo activar el servicio de biblioteca. Volvé a intentar con conexión."));
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [requestProfiles]);

  const remove = async (slug: string) => {
    if (!window.confirm("¿Eliminar la copia de este dispositivo? El homenaje original no se modifica.")) return;
    try {
      const registration = await navigator.serviceWorker.ready;
      if (!registration.active) throw new Error("Servicio sin conexión inactivo.");
      registration.active.postMessage({ type: "DELETE_PROFILE", slug });
    } catch {
      setMessage("No se pudo solicitar la eliminación. Intentá nuevamente.");
    }
  };

  return (
    <section className="mt-6" aria-labelledby="offline-library-title">
      <h2 id="offline-library-title" className="font-display text-2xl font-semibold">Tus copias guardadas</h2>
      <p className="mt-2 text-sm leading-6 text-slate-600">Estas copias permanecen únicamente en este dispositivo. No modifican el homenaje original.</p>
      {!supported && <p className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">{message}</p>}
      {supported && message && <p className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-900" role="status">{message}</p>}
      {profiles.length > 0 && <ul className="mt-4 space-y-3">
        {profiles.map(profile => <li key={profile.slug} className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h3 className="truncate font-display text-lg font-semibold">{profile.name || profile.slug}</h3>
            <p className="mt-1 text-xs text-slate-500">/{profile.slug} · {profile.photos} fotografías · vence {new Date(profile.expiresAt).toLocaleDateString("es-AR")}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={"/m/" + profile.slug} className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#0F172A] px-5 py-2 text-sm font-semibold text-white">Abrir homenaje</a>
            <button type="button" onClick={() => void remove(profile.slug)} className="min-h-11 rounded-full border border-amber-300 px-5 py-2 text-sm font-semibold text-amber-900">Eliminar copia</button>
          </div>
        </li>)}
      </ul>}
      <p className="mt-5 text-xs leading-5 text-slate-500">Las copias vencen a los siete días. Si el titular retira el homenaje o cambia el contenido público, el dispositivo las elimina al volver a conectarse y verificar esos cambios. Un dispositivo que permanezca desconectado puede conservar temporalmente una copia hasta reconectarse o hasta su vencimiento.</p>
    </section>
  );
}
