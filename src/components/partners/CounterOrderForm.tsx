"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { clearPartnerCounterOrderIdempotencyKey, getPartnerCounterOrderIdempotencyKey } from "@/lib/partners";
import type { CommercialCatalogPlan } from "@/lib/commercial-catalog";
import type { CommercialPlanSlug } from "@/lib/commercial";

const money = (value: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(value);

export function CounterOrderForm({ plans }: { plans: CommercialCatalogPlan[] }) {
  const router = useRouter();
  const [plan, setPlan] = useState<CommercialPlanSlug>(plans[0]?.slug ?? "esencial");
  const [customerName, setCustomerName] = useState("");
  const [customerContact, setCustomerContact] = useState("");
  const [contactConsent, setContactConsent] = useState(false);
  const [customerNote, setCustomerNote] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [fallbackKeys, setFallbackKeys] = useState<Partial<Record<CommercialPlanSlug, string>>>({});

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setMessage("");
    try {
      let idempotencyKey = fallbackKeys[plan];
      if (!idempotencyKey) {
        try { idempotencyKey = getPartnerCounterOrderIdempotencyKey(plan, window.sessionStorage, () => crypto.randomUUID()); }
        catch { idempotencyKey = crypto.randomUUID(); }
        setFallbackKeys((current) => ({ ...current, [plan]: idempotencyKey }));
      }
      const response = await fetch("/api/partner/counter-orders", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          plan, idempotencyKey, expectedPriceArs: plans.find(item => item.slug === plan)?.priceArs, customerName, customerContact,
          contactConsent, customerNote
        })
      });
      let result: { error?: string; intake?: { id: string } };
      try { result = await response.json() as { error?: string; intake?: { id: string } }; }
      catch { throw new Error("No pudimos confirmar la respuesta. Reintentá sin cambiar los datos para evitar duplicar el pedido."); }
      if (!response.ok) {
        if (response.status < 500) {
          try { clearPartnerCounterOrderIdempotencyKey(plan, window.sessionStorage); } catch { /* storage may be unavailable */ }
          setFallbackKeys((current) => { const next = { ...current }; delete next[plan]; return next; });
        }
        if (response.status === 409 && String(result.error ?? "").includes("precio cambió")) router.refresh();
        throw new Error(result.error || "No se pudo guardar el pedido.");
      }
      if (!result.intake?.id) throw new Error("No pudimos confirmar el pedido. Reintentá sin cambiar los datos.");
      try { clearPartnerCounterOrderIdempotencyKey(plan, window.sessionStorage); } catch { /* storage may be unavailable */ }
      setFallbackKeys((current) => { const next = { ...current }; delete next[plan]; return next; });
      setMessage(`Pedido de mostrador registrado: ${result.intake.id}. No es una venta ni un pago confirmado; el cliente debe completar su cuenta y checkout.`);
      setCustomerName(""); setCustomerContact(""); setCustomerNote(""); setContactConsent(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Error inesperado.");
    } finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="mt-5 space-y-4">
      <label className="block text-sm font-medium">Plan solicitado
        <select value={plan} onChange={(event) => setPlan(event.target.value as typeof plan)} className="mt-1 w-full rounded-xl border border-slate/15 bg-white px-3 py-3">
          {plans.map((item) => <option key={item.slug} value={item.slug}>{item.name} · {money(item.priceArs)}</option>)}
        </select>
      </label>
      <p className="text-xs text-slate/55">Precio vigente del catálogo: {money(plans.find(item => item.slug === plan)?.priceArs ?? 0)}. El servidor vuelve a consultar el importe antes de registrar el pedido.</p>
      <label className="block text-sm font-medium">Nombre del cliente (opcional)
        <input value={customerName} onChange={(event) => setCustomerName(event.target.value)} maxLength={100} className="mt-1 w-full rounded-xl border border-slate/15 px-3 py-3" />
      </label>
      <label className="block text-sm font-medium">Contacto (opcional)
        <input value={customerContact} onChange={(event) => setCustomerContact(event.target.value)} maxLength={160} className="mt-1 w-full rounded-xl border border-slate/15 px-3 py-3" />
      </label>
      <label className="flex items-start gap-2 text-sm text-slate/70">
        <input type="checkbox" checked={contactConsent} onChange={(event) => setContactConsent(event.target.checked)} className="mt-1" />
        Tengo autorización del cliente para guardar este contacto y utilizarlo para continuar el pedido.
      </label>
      <label className="block text-sm font-medium">Nota operativa (sin datos sensibles)
        <textarea value={customerNote} onChange={(event) => setCustomerNote(event.target.value)} maxLength={500} rows={2} className="mt-1 w-full rounded-xl border border-slate/15 px-3 py-3" />
      </label>
      <button disabled={busy || plans.length === 0} className="rounded-xl bg-slate px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Guardando…" : "Registrar pedido de mostrador"}</button>
      {message && <p role="status" className="text-sm text-slate/70">{message}</p>}
    </form>
  );
}
