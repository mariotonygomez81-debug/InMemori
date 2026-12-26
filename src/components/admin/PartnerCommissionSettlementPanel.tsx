"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { summarizeCommissionSelection } from "@/lib/partner-commissions";

type Partner = { id: string; full_name: string | null; email: string | null; partner_code: string };
type EligibleOrder = {
  id: string; partner_id: string; amount_ars: number; commission_ars: number;
  paid_at: string; created_at: string; plans: { name?: string; slug?: string } | null;
};
type Settlement = {
  id: string; partner_id: string; partner_name: string; reference: string;
  total_ars: number; item_count: number; created_at: string;
};
type Page<T> = { items: T[]; nextOffset: number; hasMore: boolean };
type Payload = { partners: Page<Partner>; eligibleOrders: Page<EligibleOrder>; settlements: Page<Settlement> };
type Section = "partners" | "orders" | "settlements";

const emptyPage = <T,>(): Page<T> => ({ items: [], nextOffset: 0, hasMore: false });
const emptyPayload = (): Payload => ({
  partners: emptyPage<Partner>(), eligibleOrders: emptyPage<EligibleOrder>(), settlements: emptyPage<Settlement>()
});
const money = (value: number) => new Intl.NumberFormat("es-AR", {
  style: "currency", currency: "ARS", maximumFractionDigits: 0
}).format(value);
const date = (value: string) => new Intl.DateTimeFormat("es-AR", {
  dateStyle: "medium", timeStyle: "short"
}).format(new Date(value));

function appendUnique<T extends { id: string }>(current: T[], incoming: T[]) {
  const known = new Set(current.map(item => item.id));
  return [...current, ...incoming.filter(item => !known.has(item.id))];
}

export function PartnerCommissionSettlementPanel() {
  const [payload, setPayload] = useState<Payload>(emptyPayload);
  const [partnerId, setPartnerId] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingSection, setLoadingSection] = useState<Section | "">("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const partnerRequestVersion = useRef(0);

  const request = useCallback(async (params: URLSearchParams) => {
    const suffix = params.size ? `?${params.toString()}` : "";
    const response = await fetch(`/api/admin/commissions${suffix}`, { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "No se pudo cargar el estado de comisiones.");
    return data;
  }, []);

  const load = useCallback(async () => {
    const version = ++partnerRequestVersion.current;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (partnerId) params.set("partnerId", partnerId);
      const data = await request(params);
      if (version !== partnerRequestVersion.current) return;
      setPayload(data);
      setPartnerId(current => current || data.selectedPartnerId || data.partners?.items?.[0]?.id || "");
      setSelectedIds([]);
    } catch (cause) {
      if (version === partnerRequestVersion.current) {
        setError(cause instanceof Error ? cause.message : "No se pudo cargar el estado de comisiones.");
      }
    } finally {
      if (version === partnerRequestVersion.current) setLoading(false);
    }
  }, [partnerId, request]);

  useEffect(() => { void load(); }, [load]);

  const eligible = payload.eligibleOrders.items;
  const selected = useMemo(
    () => eligible.filter(order => selectedIds.includes(order.id)),
    [eligible, selectedIds]
  );
  const summary = summarizeCommissionSelection(selected);
  const partner = payload.partners.items.find(item => item.id === partnerId);

  async function loadMore(section: Section) {
    if (loadingSection || !payload[section === "partners" ? "partners" : section === "orders" ? "eligibleOrders" : "settlements"].hasMore) return;
    const partnerVersion = partnerRequestVersion.current;
    setLoadingSection(section);
    setError("");
    try {
      const params = new URLSearchParams({ section });
      if (section === "partners") params.set("partnerOffset", String(payload.partners.nextOffset));
      if (section === "orders") {
        params.set("partnerId", partnerId);
        params.set("orderOffset", String(payload.eligibleOrders.nextOffset));
      }
      if (section === "settlements") params.set("settlementOffset", String(payload.settlements.nextOffset));
      const data = await request(params);
      if (section === "orders" && partnerVersion !== partnerRequestVersion.current) return;
      if (section === "partners") setPayload(current => ({
        ...current, partners: {
          ...data.partners,
          items: appendUnique(current.partners.items, data.partners.items)
        }
      }));
      if (section === "orders") setPayload(current => ({
        ...current, eligibleOrders: {
          ...data.eligibleOrders,
          items: appendUnique(current.eligibleOrders.items, data.eligibleOrders.items)
        }
      }));
      if (section === "settlements") setPayload(current => ({
        ...current, settlements: {
          ...data.settlements,
          items: appendUnique(current.settlements.items, data.settlements.items)
        }
      }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo cargar la página siguiente.");
    } finally {
      setLoadingSection("");
    }
  }

  async function selectPartner(nextPartnerId: string) {
    const version = ++partnerRequestVersion.current;
    setPartnerId(nextPartnerId);
    setSelectedIds([]);
    setError("");
    setPayload(current => ({ ...current, eligibleOrders: emptyPage<EligibleOrder>() }));
    try {
      const params = new URLSearchParams({ section: "orders", partnerId: nextPartnerId });
      const data = await request(params);
      if (version === partnerRequestVersion.current) {
        setPayload(current => ({ ...current, eligibleOrders: data.eligibleOrders }));
      }
    } catch (cause) {
      if (version === partnerRequestVersion.current) {
        setError(cause instanceof Error ? cause.message : "No se pudieron consultar las comisiones del aliado.");
      }
    }
  }

  function toggleOrder(id: string, checked: boolean) {
    setSelectedIds(current => checked
      ? (current.includes(id) || current.length >= 200 ? current : [...current, id])
      : current.filter(value => value !== id));
  }

  async function submit() {
    if (!partnerId || !selected.length || reference.trim().length < 3 || selected.length > 200) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/commissions", {
        method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
        body: JSON.stringify({
          partnerId, orderIds: selected.map(order => order.id),
          reference: reference.trim(), notes: notes.trim() || undefined
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "No se pudo registrar la liquidación.");
      setNotice(`Liquidación registrada: ${money(Number(result.settlement.total_ars))} · ${result.settlement.item_count} órdenes.`);
      setSelectedIds([]); setReference(""); setNotes("");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo registrar la liquidación.");
    } finally { setBusy(false); }
  }

  return <section className="mt-6 space-y-5">
    <article className="rounded-2xl border border-slate/10 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="font-display text-2xl font-semibold">Liquidación de comisiones B2B</h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate/60">Registrá una transferencia o pago al aliado que ya se realizó por fuera de InMemori. Esta operación crea el comprobante interno y marca las órdenes como liquidadas; no transfiere dinero.</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={busy || loading || Boolean(loadingSection)} className="rounded-full border border-slate/20 px-4 py-2 text-sm font-semibold disabled:opacity-50">
          {loading ? "Actualizando…" : "Actualizar"}
        </button>
      </div>
      {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {notice && <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <label className="block text-sm font-medium">Aliado
          <select value={partnerId} onChange={event => void selectPartner(event.target.value)} disabled={loading || busy || Boolean(loadingSection) || !payload.partners.items.length} className="mt-2 w-full rounded-xl border border-slate/15 bg-white p-3">
            {payload.partners.items.map(item => <option key={item.id} value={item.id}>{item.full_name || item.email || item.partner_code} · {item.partner_code}</option>)}
          </select>
        </label>
        <div className="rounded-xl bg-alabaster p-3 text-sm">
          <p className="text-slate/55">Comisiones elegibles en este historial</p>
          <p className="mt-1 text-xl font-semibold">{eligible.length} órdenes cargadas · {money(eligible.reduce((sum, order) => sum + Number(order.commission_ars), 0))}</p>
          <p className="mt-1 text-xs text-slate/50">La selección puede abarcar varias páginas; cada orden se valida nuevamente al registrar.</p>
        </div>
      </div>
      {payload.partners.hasMore && <button type="button" onClick={() => void loadMore("partners")} disabled={Boolean(loadingSection) || busy} className="mt-3 rounded-full border border-slate/20 px-4 py-2 text-xs font-semibold disabled:opacity-50">{loadingSection === "partners" ? "Cargando aliados…" : "Cargar más aliados"}</button>}
      <div className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead><tr className="border-b border-slate/10 text-xs text-slate/55"><th className="p-3">Incluir</th><th className="p-3">Orden / pago</th><th className="p-3">Plan</th><th className="p-3">Venta</th><th className="p-3">Comisión</th></tr></thead>
          <tbody>{eligible.map(order => <tr key={order.id} className="border-b border-slate/5">
            <td className="p-3"><input aria-label={`Incluir orden ${order.id}`} type="checkbox" checked={selectedIds.includes(order.id)} onChange={event => toggleOrder(order.id, event.target.checked)} disabled={busy || (!selectedIds.includes(order.id) && selectedIds.length >= 200)} /></td>
            <td className="p-3"><p className="font-medium">{order.id.slice(0, 8)}</p><p className="text-xs text-slate/50">Pago {date(order.paid_at)}</p></td>
            <td className="p-3">{order.plans?.name ?? "Plan"}</td>
            <td className="p-3">{money(Number(order.amount_ars))}</td>
            <td className="p-3 font-semibold">{money(Number(order.commission_ars))}</td>
          </tr>)}</tbody>
        </table>
        {!eligible.length && <p className="py-6 text-sm text-slate/55">{partner ? "Este aliado no tiene comisiones pendientes de liquidación." : "No hay aliados disponibles."}</p>}
      </div>
      {payload.eligibleOrders.hasMore && <button type="button" onClick={() => void loadMore("orders")} disabled={Boolean(loadingSection) || busy} className="mt-3 rounded-full border border-slate/20 px-4 py-2 text-sm font-semibold disabled:opacity-50">{loadingSection === "orders" ? "Cargando comisiones…" : "Cargar más comisiones"}</button>}
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <label className="block text-sm font-medium">Referencia del comprobante
          <input value={reference} onChange={event => setReference(event.target.value)} maxLength={120} placeholder="Transferencia / comprobante / operación" className="mt-2 w-full rounded-xl border border-slate/15 p-3" />
        </label>
        <label className="block text-sm font-medium">Nota interna (opcional)
          <input value={notes} onChange={event => setNotes(event.target.value)} maxLength={500} placeholder="Detalle de conciliación" className="mt-2 w-full rounded-xl border border-slate/15 p-3" />
        </label>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate/10 pt-4">
        <div><p className="text-sm text-slate/55">Selección: {summary.orderCount} órdenes · {money(summary.salesArs)} en ventas</p><p className="text-xl font-semibold">A liquidar: {money(summary.totalArs)}</p></div>
        <button type="button" onClick={() => void submit()} disabled={busy || !partnerId || !selected.length || selected.length > 200 || reference.trim().length < 3} className="rounded-full bg-slate px-5 py-3 text-sm font-semibold text-white disabled:opacity-40">{busy ? "Registrando…" : "Registrar liquidación realizada"}</button>
      </div>
      <p className="mt-3 text-xs leading-5 text-slate/50">Solo se ofrecen órdenes con pago Mercado Pago aprobado y comisión positiva. Cada orden puede liquidarse una sola vez. El registro queda inmutable y auditado.</p>
    </article>

    <article className="rounded-2xl border border-slate/10 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-semibold">Liquidaciones registradas</h2>
        <p className="text-xs text-slate/50">{payload.settlements.items.length} comprobantes cargados</p>
      </div>
      <div className="mt-4 divide-y divide-slate/10">
        {payload.settlements.items.map(item => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div><p className="font-semibold">{item.partner_name}</p><p className="text-xs text-slate/55">{item.reference} · {item.item_count} órdenes · {date(item.created_at)}</p></div>
          <p className="font-semibold tabular-nums">{money(Number(item.total_ars))}</p>
        </div>)}
        {!payload.settlements.items.length && <p className="py-5 text-sm text-slate/55">{loading ? "Cargando liquidaciones…" : "Todavía no hay liquidaciones registradas."}</p>}
      </div>
      {payload.settlements.hasMore && <button type="button" onClick={() => void loadMore("settlements")} disabled={Boolean(loadingSection) || busy} className="mt-4 rounded-full border border-slate/20 px-4 py-2 text-sm font-semibold disabled:opacity-50">{loadingSection === "settlements" ? "Cargando liquidaciones…" : "Cargar más liquidaciones"}</button>}
    </article>
  </section>;
}
