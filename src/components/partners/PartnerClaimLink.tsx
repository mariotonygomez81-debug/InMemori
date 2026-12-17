"use client";

import { useState } from "react";

export function PartnerClaimLink({ intakeId, status }: { intakeId: string; status: string }) {
  const [url, setUrl] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  async function generate() {
    setBusy(true); setError(""); setUrl(""); setCopied(false);
    try {
      const response = await fetch(`/api/partner/counter-orders/${intakeId}/claim-link`, { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "No se pudo generar el enlace.");
      setUrl(result.claimUrl); setExpiresAt(result.expiresAt);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo generar el enlace.");
    } finally { setBusy(false); }
  }

  async function copy() {
    try { await navigator.clipboard.writeText(url); setCopied(true); }
    catch { setError("No se pudo copiar automáticamente. Seleccioná y copiá el enlace."); }
  }

  if (status !== "awaiting_customer_checkout") {
    return <span className="text-xs text-slate/50">Pedido convertido o cerrado</span>;
  }

  return (
    <div className="mt-2 space-y-2">
      <button type="button" onClick={generate} disabled={busy}
        className="rounded-full border border-slate/20 px-3 py-2 text-xs font-semibold hover:border-gold disabled:opacity-50">
        {busy ? "Generando…" : url ? "Generar otro enlace" : "Generar enlace para el cliente"}
      </button>
      {url && <div className="space-y-2 rounded-xl bg-slate/5 p-3">
        <p className="break-all text-xs">{url}</p>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={copy} className="text-xs font-semibold text-amber-800">{copied ? "Copiado" : "Copiar enlace"}</button>
          <span className="text-xs text-slate/50">Vence: {new Date(expiresAt).toLocaleString("es-AR")}</span>
        </div>
        <p className="text-xs text-slate/50">El enlace es secreto y de un solo uso. Compartilo únicamente con el cliente destinatario.</p>
      </div>}
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    </div>
  );
}
