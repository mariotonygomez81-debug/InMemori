"use client";

import { useMemo, useRef, useState } from "react";

type PartnerOrder = {
  id: string; status: string; amount_ars: number; commission_ars: number; created_at: string;
  plans: { name?: string } | null;
};
type PageInfo = { offset: number; limit: number; hasMore: boolean; nextOffset: number | null; totalCount?: number };

const labels: Record<string, string> = {
  draft: "Borrador", pending_payment: "Pendiente de pago", paid: "Pagada",
  queued_render: "En producción", ready_to_print: "Lista para imprimir",
  printed: "Impresa", shipped: "Enviada"
};
const money = (value: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(value);

export function PartnerOrderHistory({ orders, initialPage, totalCount }: { orders: PartnerOrder[]; initialPage: PageInfo; totalCount: number }) {
  const [loadedOrders, setLoadedOrders] = useState(orders);
  const [hasMore, setHasMore] = useState(initialPage.hasMore);
  const [totalRows, setTotalRows] = useState(totalCount);
  const requestVersion = useRef(0);
  const [nextOffset, setNextOffset] = useState(initialPage.nextOffset ?? orders.length);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const inFlight = useRef(false);
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => loadedOrders.filter((order) =>
    (order.id.toLowerCase().includes(query.toLowerCase()) || (order.plans?.name ?? "").toLowerCase().includes(query.toLowerCase()))
  ), [loadedOrders, query]);

  async function loadMore() {
    if (!hasMore || inFlight.current) return;
    const requestId = requestVersion.current;
    inFlight.current = true; setLoading(true); setLoadError("");
    try {
      const response = await fetch(`/api/partner/overview?section=orders&offset=${nextOffset}&status=${encodeURIComponent(status)}`, { cache: "no-store" });
      const result = await response.json() as { orders?: PartnerOrder[]; page?: PageInfo; error?: string };
      if (!response.ok || !Array.isArray(result.orders) || !result.page || typeof result.page.hasMore !== "boolean") {
        throw new Error(result.error || "No se pudo cargar el historial de órdenes.");
      }
      if (requestId !== requestVersion.current) return;
      setLoadedOrders(current => {
        const ids = new Set(current.map(order => order.id));
        return [...current, ...result.orders!.filter(order => !ids.has(order.id))];
      });
      setHasMore(result.page.hasMore);
      setNextOffset(typeof result.page.nextOffset === "number" ? result.page.nextOffset : nextOffset + result.orders.length);
    } catch (cause) {
      if (requestId === requestVersion.current) setLoadError(cause instanceof Error ? cause.message : "No se pudo cargar el historial de órdenes.");
    } finally {
      if (requestId === requestVersion.current) { inFlight.current = false; setLoading(false); }
    }
  }

  async function changeStatus(nextStatus: string) {
    if (nextStatus === status) return;
    const requestId = ++requestVersion.current;
    inFlight.current = false;
    setStatus(nextStatus); setLoadedOrders([]); setHasMore(false); setNextOffset(0); setTotalRows(0); setLoading(true); setLoadError("");
    try {
      const response = await fetch(`/api/partner/overview?section=orders&offset=0&status=${encodeURIComponent(nextStatus)}`, { cache: "no-store" });
      const result = await response.json() as { orders?: PartnerOrder[]; page?: PageInfo; error?: string };
      if (!response.ok || !Array.isArray(result.orders) || !result.page || typeof result.page.hasMore !== "boolean") {
        throw new Error(result.error || "No se pudo filtrar el historial de órdenes.");
      }
      if (requestId !== requestVersion.current) return;
      setLoadedOrders(result.orders);
      setHasMore(result.page.hasMore);
      setNextOffset(typeof result.page.nextOffset === "number" ? result.page.nextOffset : result.orders.length);
      setTotalCount(typeof result.page.totalCount === "number" ? result.page.totalCount : result.orders.length);
    } catch (cause) {
      if (requestId === requestVersion.current) setLoadError(cause instanceof Error ? cause.message : "No se pudo filtrar el historial de órdenes.");
    } finally {
      if (requestId === requestVersion.current) { inFlight.current = false; setLoading(false); }
    }
  }

  return (
    <div className="mt-4">
      <p className="mb-3 text-xs text-slate/55">Mostrando {loadedOrders.length.toLocaleString("es-AR")} de {totalRows.toLocaleString("es-AR")} órdenes del estado seleccionado. La búsqueda por identificador o plan se aplica a los registros cargados.</p>
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_220px]">
        <input aria-label="Buscar por identificador o plan" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por orden o plan" className="rounded-xl border border-slate/15 px-3 py-2 text-sm" />
        <select aria-label="Filtrar por estado" value={status} onChange={(event) => void changeStatus(event.target.value)} className="rounded-xl border border-slate/15 bg-white px-3 py-2 text-sm">
          <option value="all">Todos los estados</option>
          {Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      {filtered.length ? <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-slate/10 text-slate/55"><th className="py-3 pr-3">Fecha</th><th className="py-3 pr-3">Plan</th><th className="py-3 pr-3">Estado</th><th className="py-3 pr-3">Importe</th><th className="py-3">Comisión</th></tr></thead><tbody>{filtered.map((order) => <tr key={order.id} className="border-b border-slate/5"><td className="py-3 pr-3">{new Date(order.created_at).toLocaleDateString("es-AR")}</td><td className="py-3 pr-3">{order.plans?.name ?? "Plan"}</td><td className="py-3 pr-3">{labels[order.status] ?? order.status}</td><td className="py-3 pr-3">{money(Number(order.amount_ars))}</td><td className="py-3">{money(Number(order.commission_ars))}</td></tr>)}</tbody></table></div> : <p className="text-sm text-slate/60">No hay órdenes que coincidan con la búsqueda en este estado.</p>}
      {loadError && <p role="alert" className="mt-3 text-sm text-red-700">{loadError}</p>}
      {hasMore && <button type="button" onClick={loadMore} disabled={loading} className="mt-4 rounded-full border border-slate/20 px-4 py-2 text-sm font-semibold disabled:opacity-50">{loading ? "Cargando órdenes…" : "Cargar más órdenes"}</button>}
    </div>
  );
}
