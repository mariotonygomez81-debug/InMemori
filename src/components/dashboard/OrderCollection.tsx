"use client";
import { useEffect, useRef, useState } from "react";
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
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState("");
  const loadingRef = useRef(false);
  const requestRef = useRef(0);
  useEffect(() => {
    requestRef.current += 1; loadingRef.current = false; setLoadedOrders(orders);
    setHasMore(initialHasMore); setNextOffset(orders.length); setLoadingMore(false); setLoadMoreError("");
  }, [orders, initialHasMore]);
  async function loadMore() {
    if (loadingRef.current || !hasMore) return;
    loadingRef.current = true; const requestId = ++requestRef.current; setLoadingMore(true); setLoadMoreError("");
    try {
      const response = await fetch("/api/dashboard/orders?offset=" + nextOffset, { cache: "no-store", headers: { Accept: "application/json" } });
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
  return <div className="mt-5">
    <p className="mb-3 text-xs text-slate-500" role="status" aria-live="polite">{loadedOrders.length} órdenes cargadas{hasMore ? " · Hay más órdenes en tu historial." : " · Historial completo."}</p>
    {loadedOrders.length ? <ul className="divide-y divide-slate-100">{loadedOrders.map(order => {
      const plan = Array.isArray(order.plans) ? order.plans[0] : order.plans;
      return <OrderStatusItem key={order.id} initialOrder={order} planName={plan?.name ?? null} createdAt={order.created_at} />;
    })}</ul> : <p className="rounded-xl bg-[#F7F3EB] p-4 text-sm text-slate-600">Todavía no tenés órdenes. Podés empezar creando una historia en tu espacio personal.</p>}
    {hasMore && <div className="mt-4">
      <button type="button" onClick={() => void loadMore()} disabled={loadingMore} className="min-h-11 w-full rounded-full border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-50" aria-label="Cargar más órdenes">{loadingMore ? "Cargando órdenes…" : "Cargar más órdenes"}</button>
      {loadMoreError && <p role="alert" className="mt-2 text-sm text-red-700">{loadMoreError}</p>}
    </div>}
  </div>;
}