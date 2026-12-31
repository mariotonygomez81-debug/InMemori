"use client";

import { useEffect, useRef, useState } from "react";

type State = { enabled: boolean; lifeStatus: "alive" | "deceased" | null };

export function LifeStatusPublicationConsent({ memorialId }: { memorialId: string }) {
  const currentMemorialId = useRef(memorialId);
  currentMemorialId.current = memorialId;
  const [state, setState] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function refresh(targetId = memorialId): Promise<State | null> {
    try {
      const response = await fetch(`/api/memorials/${targetId}/life-status-publication`, { cache: "no-store" });
      const data: unknown = await response.json();
      if (!response.ok || !data || typeof data !== "object" ||
          !("enabled" in data) || typeof data.enabled !== "boolean") {
        throw new Error();
      }
      if (currentMemorialId.current !== targetId) return null;
      const result = data as { enabled: boolean; lifeStatus?: unknown };
      const next: State = {
        enabled: result.enabled,
        lifeStatus: result.enabled && (result.lifeStatus === "alive" || result.lifeStatus === "deceased")
          ? result.lifeStatus
          : null
      };
      setState(next);
      setError("");
      return next;
    } catch {
      if (currentMemorialId.current === targetId) {
        setError("No se pudo consultar el consentimiento. Reintentá la lectura.");
      }
      return null;
    }
  }

  useEffect(() => {
    setState(null);
    setBusy(false);
    setError("");
    setNotice("");
    void refresh(memorialId);
  }, [memorialId]);

  async function change(enable: boolean) {
    const targetId = memorialId;
    if (!window.confirm(enable
      ? "Autorizás por separado que el estado vital de esta historia se muestre públicamente. Cualquier visitante podrá verlo. Podés revocar este permiso cuando quieras. ¿Confirmás?"
      : "El estado vital dejará de mostrarse públicamente de inmediato. ¿Querés revocar este consentimiento?")) return;

    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/memorials/${targetId}/life-status-publication`, {
        method: enable ? "POST" : "DELETE",
        ...(enable ? {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ consent: true, consentVersion: "inmemori-life-status-v1" })
        } : {})
      });
      const data: unknown = await response.json();
      if (currentMemorialId.current !== targetId) return;
      if (!response.ok) {
        throw new Error(data && typeof data === "object" && "error" in data && typeof data.error === "string"
          ? data.error
          : "No se pudo actualizar el consentimiento.");
      }

      const confirmed = await refresh(targetId);
      if (!confirmed) return;
      if (confirmed.enabled !== enable) {
        setError("El servidor no confirmó el estado esperado. Volvé a consultar antes de continuar.");
        return;
      }
      setNotice(enable ? "Consentimiento registrado y verificado." : "Consentimiento revocado y verificado.");
    } catch (cause) {
      if (currentMemorialId.current === targetId) {
        setError(cause instanceof Error ? cause.message : "No se pudo actualizar el consentimiento.");
      }
    } finally {
      if (currentMemorialId.current === targetId) setBusy(false);
    }
  }

  return (
    <section className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4" aria-labelledby="life-status-consent-title">
      <h3 id="life-status-consent-title" className="font-semibold text-amber-950">Estado vital · permiso independiente</h3>
      <p className="mt-1 text-sm leading-6 text-amber-950">Este dato es privado por defecto y no forma parte del consentimiento general de publicación.</p>
      {!state ? (
        <button type="button" onClick={() => void refresh()} disabled={busy} className="mt-3 rounded-full border border-amber-700 px-4 py-2 text-sm font-semibold">
          Consultar consentimiento
        </button>
      ) : (
        <div className="mt-3">
          <p className="text-sm text-amber-950">
            {state.enabled && state.lifeStatus
              ? `Visible públicamente: ${state.lifeStatus === "alive" ? "Vivo/a" : "Fallecido/a"}`
              : "No se muestra públicamente."}
          </p>
          <button type="button" disabled={busy} onClick={() => void change(!state.enabled)} className="mt-3 rounded-full border border-amber-800 px-4 py-2 text-sm font-semibold disabled:opacity-50">
            {busy ? "Guardando…" : state.enabled ? "Revocar permiso" : "Autorizar publicación del estado vital"}
          </button>
        </div>
      )}
      {notice && <p role="status" className="mt-3 text-sm">{notice}</p>}
      {error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
    </section>
  );
}
