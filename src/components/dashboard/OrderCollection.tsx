"use client";
import { useEffect, useRef, useState } from "react";
import { shouldRequestOrderFilter, type OrderFilter } from "@/lib/order-filter-request";
import { OrderStatusItem } from "@/components/dashboard/OrderStatusItem";
type Order = {
  id: string; status: string; amount_ars: number | string; paid_at: string | null;
  mp_payment_id: string | null; mp_provider_status: string | null;
  tracking_code: string | null; tracking_carrier: string | null; tracking_url: string | null;
  created_at: string; plans: { name?: string; slug?: string } | Array<{ name?: string; slug?: string }> | null;
};
function isOrder(value: unknown): value is Order {
  if (!value || typeof value !== "object") return false;
  const order = value as Record<string, unknown>;
  return typeof order.id === "string" && typeof order.status === "string"
    && (typeof order.amount_ars === "number" || typeof order.amount_ars === "string")
    && (typeof order.paid_at === "string" || order.paid_at === null)
    && (typeof order.mp_payment_id === "string" || order.mp_payment_id === null)
    && (typeof order.mp_provider_status === "string" || order.mp_provider_status === null)
    && (typeof order.tracking_code === "string" || order.tracking_code === null)
    && (typeof order.tracking_carrier === "string" || order.tracking_carrier === null)
    && (typeof order.tracking_url === "string" || order.tracking_url === null)
    && typeof order.created_at === "string" && (order.plans === null || typeof order.plans === "object");
}
export function OrderCollection({ orders, initialHasMore }: { orders: Order[]; initialHasMore: boolean }) {
  const [loadedOrders, setLoadedOrders] = useState(orders);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [nextOffset, setNextOffset] = useState(orders.length);
  const [filter, setFilter] = useState<"all" | "pending" | "confirmed" | "processing" | "shipped">("all");
  const [draftQuery, setDraftQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [pendingFilter, setPendingFilter] = useState<OrderFilter | null>(null);
  const [pendingQuery, setPendingQuery] = useState<string | null>(null);
  const [loadingFilter, setLoadingFilter] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState("");
  const [filterError, setFilterError] = useState("");
  const loadingRef = useRef(false);
  const requestRef = useRef(0);
  useEffect(() => {
    requestRef.current += 1; loadingRef.current = false; setLoadedOrders(orders); setFilter("all"); setDraftQuery(""); setAppliedQuery("");
    setHasMore(initialHasMore); setNextOffset(orders.length); setLoadingFilter(false); setLoadingMore(false); setLoadMoreError(""); setFilterError("");
  }, [orders, initialHasMore]);
  async function changeFilter(nextFilter: OrderFilter, nextQuery = appliedQuery, retry = false) {
    if (!shouldRequestOrderFilter({ status: filter, query: appliedQuery }, { status: nextFilter, query: nextQuery }, loadingFilter, retry)) return;
    const requestId = ++requestRef.current;
    loadingRef.current = false;
    setPendingFilter(nextFilter); setPendingQuery(nextQuery);
    setLoadingFilter(true); setLoadingMore(false); setLoadMoreError(""); setFilterError("");
    try {
      const params = new URLSearchParams({ offset: "0", status: nextFilter, q: nextQuery });
      const response = await fetch("/api/dashboard/orders?" + params.toString(), { cache: "no-store", headers: { Accept: "application/json" } });
      const payload: unknown = await response.json();
      if (!response.ok || !payload || typeof payload !== "object") {
        const detail = payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string" ? payload.error : "No se pudo filtrar el historial de órdenes.";
        throw new Error(detail);
      }
      const result = payload as { orders?: unknown; page?: { offset?: unknown; limit?: unknown; hasMore?: unknown; nextOffset?: unknown } };
      if (!Array.isArray(result.orders) || !result.orders.every(isOrder) || !result.page || result.page.offset !== 0
        || result.page.limit !== 50 || typeof result.page.hasMore !== "boolean"
        || (result.page.hasMore && (!Number.isSafeInteger(result.page.nextOffset) || Number(result.page.nextOffset) <= 0))
        || (!result.page.hasMore && result.page.nextOffset !== null)) throw new Error("La respuesta del historial está incompleta. Volvé a intentar.");
      if (requestId !== requestRef.current) return;
      setFilter(nextFilter); setAppliedQuery(nextQuery); setPendingFilter(null); setPendingQuery(null);
      setLoadedOrders(result.orders as Order[]); setHasMore(result.page.hasMore);
      setNextOffset(typeof result.page.nextOffset === "number" ? result.page.nextOffset : result.orders.length);
    } catch (error) {
      if (requestId === requestRef.current) setFilterError(error instanceof Error ? error.message : "No se pudo filtrar el historial de órdenes.");
    } finally {
      if (requestId === requestRef.current) setLoadingFilter(false);
    }
  }
  async function loadMore() {
    if (loadingRef.current || loadingFilter || !hasMore) return;
    loadingRef.current = true; const requestId = ++requestRef.current; setLoadingMore(true); setLoadMoreError("");
    try {
      const params = new URLSearchParams({ offset: String(nextOffset), status: filter, q: appliedQuery });
      const response = await fetch("/api/dashboard/orders?" + params.toString(), { cache: "no-store", headers: { Accept: "application/json" } });
      const payload: unknown = await response.json();
      if (!response.ok || !payload || typeof payload !== "object") {
        const detail = payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string" ? payload.error : "No se pudo cargar la siguiente página de órdenes.";
        throw new Error(detail);
      }
      const result = payload as { orders?: unknown; page?: { offset?: unknown; limit?: unknown; hasMore?: unknown; nextOffset?: unknown } };
      if (!Array.isArray(result.orders) || !result.orders.every(isOrder) || !result.page || result.page.offset !== nextOffset
        || result.page.limit !== 50 || typeof result.page.hasMore !== "boolean"
        || (result.page.hasMore && (!Number.isSafeInteger(result.page.nextOffset) || Number(result.page.nextOffset) <= nextOffset))
        || (!result.page.hasMore && result.page.nextOffset !== null)) throw new Error("La respuesta del historial está incompleta. Volvé a intentar.");
      if (requestId !== requestRef.current) return;
      setLoadedOrders(current => { const ids = new Set(current.map(order => order.id)); return [...current, ...(result.orders as Order[]).filter(order => !ids.has(order.id))]; });
      setHasMore(result.page.hasMore); setNextOffset(typeof result.page.nextOffset === "number" ? result.page.nextOffset : nextOffset + result.orders.length);
    } catch (error) {
      if (requestId === requestRef.current) setLoadMoreError(error instanceof Error ? error.message : "No se pudo cargar la siguiente página de órdenes.");
    } finally {
      if (requestId === requestRef.current) { loadingRef.current = false; setLoadingMore(false); }
    }
  }
  const filters: Array<{ value: typeof filter; label: string }> = [
    { value: "all", label: "Todas" }, { value: "pending", label: "Pendientes" },
    { value: "confirmed", label: "Pago confirmado" }, { value: "processing", label: "En preparación" },
    { value: "shipped", label: "Despachadas" }
  ];
  return <div className="mt-5" aria-busy={loadingFilter || loadingMore}>;
    <form aria-label="Buscar órdenes" onSubmit={event => { event.preventDefault(); void changeFilter(filter, draftQuery.trim()); }} className="mb-4 flex flex-col gap-2 sm:flex-row">
      <label htmlFor="owner-order-search" className="sr-only">Buscar por ID o plan</label>
      <input id="owner-order-search" type="search" value={draftQuery} maxLength={100} onChange={event => setDraftQuery(event.target.value)}
        placeholder="Buscar por ID o plan" className="min-h-11 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#17232B] focus:outline-none focus:ring-2 focus:ring-[#17232B]/15" />
      <div className="flex gap-2">
        <button type="submit" disabled={loadingFilter} className="min-h-11 flex-1 rounded-full bg-[#17232B] px-5 text-sm font-semibold text-white transition hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A66B4B] disabled:opacity-50">Aplicar búsqueda</button>
        <button type="button" disabled={loadingFilter || (!draftQuery && !appliedQuery)} onClick={() => { setDraftQuery(""); void changeFilter(filter, ""); }}
          className="min-h-11 rounded-full border border-slate-300 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A66B4B] disabled:opacity-50">Limpiar</button>
      </div>
    </form>
    <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar órdenes por estado">
      {filters.map(option => <button key={option.value} type="button" onClick={() => void changeFilter(option.value)} aria-pressed={filter === option.value} disabled={loadingFilter} className={filter === option.value ? "min-h-10 rounded-full bg-[#17232B] px-4 text-xs font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A66B4B] disabled:opacity-60" : "min-h-10 rounded-full border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A66B4B] disabled:opacity-50"}>{option.label}</button>)}
    </div>
    <p className="mb-3 text-xs text-slate-500" role="status" aria-live="polite">{loadingFilter ? "Actualizando órdenes…" : filterError ? "Búsqueda pendiente de reintento." : `${loadedOrders.length} órdenes cargadas${hasMore ? " · Hay más órdenes en esta vista." : " · Vista completa."}`}</p>
    {filterError ? <div className="rounded-xl bg-[#F7F3EB] p-4">
      <p role="alert" className="text-sm text-red-700">{filterError}</p>
      <button type="button" onClick={() => void changeFilter(pendingFilter ?? filter, pendingQuery ?? appliedQuery, true)} disabled={loadingFilter} className="mt-3 min-h-11 rounded-full border border-slate-300 px-5 text-sm font-semibold text-slate-800 disabled:opacity-50">Reintentar búsqueda</button>
    </div> : loadingFilter && !loadedOrders.length ? <p className="rounded-xl bg-[#F7F3EB] p-4 text-sm text-slate-600">Buscando órdenes…</p>
      : loadedOrders.length ? <ul className="grid min-w-0 gap-3 lg:grid-cols-2 lg:items-start">{loadedOrders.map(order => {
      const plan = Array.isArray(order.plans) ? order.plans[0] : order.plans;
      return <OrderStatusItem key={order.id} initialOrder={order} planName={plan?.name ?? null} createdAt={order.created_at} />;
    })}</ul> : <div className="rounded-xl bg-[#F7F3EB] p-4"><p className="text-sm text-slate-600">{appliedQuery ? "No hay órdenes que coincidan con la búsqueda." : filter === "all" ? "Todavía no tenés órdenes. Podés empezar creando una historia en tu espacio personal." : "No hay órdenes en esta etapa."}</p>{(appliedQuery || filter !== "all") && <button type="button" onClick={() => { setDraftQuery(""); void changeFilter("all", ""); }} disabled={loadingFilter} className="mt-3 inline-flex min-h-10 items-center rounded-full border border-[#17232B]/20 bg-white px-4 text-xs font-semibold text-[#17232B] transition hover:bg-[#F7F3EB] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A66B4B] disabled:opacity-50">Ver todas las órdenes</button>}</div>}
    {loadMoreError && <p role="alert" className="mt-2 text-sm text-red-700">{loadMoreError}</p>}
    {hasMore && <div className="mt-4">
      <button type="button" onClick={() => void loadMore()} disabled={loadingMore || loadingFilter} className="min-h-11 w-full rounded-full border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-50" aria-label="Cargar más órdenes">{loadingMore ? "Cargando órdenes…" : "Cargar más órdenes"}</button>
    </div>}
  </div>;
}