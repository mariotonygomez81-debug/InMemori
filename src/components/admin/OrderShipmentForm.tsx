"use client";

import { useState, type FormEvent } from "react";

export function OrderShipmentForm({ orderId, onSaved }: { orderId: string; onSaved: () => Promise<void> }) {
  const [carrier, setCarrier] = useState("");
  const [trackingCode, setTrackingCode] = useState("");
  const [trackingUrl, setTrackingUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          action: "ship",
          trackingCarrier: carrier.trim(),
          trackingCode: trackingCode.trim(),
          trackingUrl: trackingUrl.trim()
        })
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = result && typeof result === "object" && "error" in result && typeof result.error === "string"
          ? result.error : "No se pudo registrar el despacho.";
        throw new Error(message);
      }
      await onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo registrar el despacho.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="min-w-64 space-y-2 rounded-xl border border-slate-200 bg-white p-3" aria-label="Registrar despacho">
      <label className="block text-left text-[11px] font-semibold text-slate-600">
        Transportista
        <input required minLength={2} maxLength={80} value={carrier} onChange={event => setCarrier(event.target.value)}
          placeholder="Correo Argentino, Andreani…" className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 px-2 text-xs" />
      </label>
      <label className="block text-left text-[11px] font-semibold text-slate-600">
        Código de seguimiento
        <input required minLength={3} maxLength={80} value={trackingCode} onChange={event => setTrackingCode(event.target.value)}
          className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 px-2 text-xs" />
      </label>
      <label className="block text-left text-[11px] font-semibold text-slate-600">
        Enlace HTTPS de seguimiento
        <input required type="url" inputMode="url" value={trackingUrl} onChange={event => setTrackingUrl(event.target.value)}
          placeholder="https://…" className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 px-2 text-xs" />
      </label>
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
      <button type="submit" disabled={busy} className="min-h-9 w-full rounded-lg bg-[#17232B] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
        {busy ? "Registrando…" : "Confirmar despacho"}
      </button>
    </form>
  );
}
