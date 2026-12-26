"use client";

import { useEffect, useRef, useState } from "react";
import { OrderStatusItem } from "@/components/dashboard/OrderStatusItem";

type StatusEvent = {
  id: string;
  order_id: string;
  event_type: "created" | "status_changed" | "snapshot";
  previous_status: string | null;
  status: string;
  occurred_at: string;
};
type Order = {
  id: string;
  status: string;
  amount_ars: number | string;
  paid_at: string | null;
  mp_payment_id: string | null;
  mp_provider_status: string | null;
  tracking_code: string | null;
  tracking_carrier: string | null;
  tracking_url: string | null;
  created_at: string;
  plans: { name?: string; slug?: string } | Array<{ name?: string; slug?: string }> | null;
};

function isStatusEvent(value: unknown): value is StatusEvent {
  if (!value || typeof value !== "object") return false;
  const event = value as Record<string, unknown>;
  return typeof event.id === "string" && typeof event.order_id === "string"
    && (event.event_type === "created" || event.event_type === "status_changed" || event.event_type === "snapshot")
    && (typeof event.previous_status === "string" || event.previous_status === null)
    && typeof event.status === "string" && typeof event.occurred_at === "string";
}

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
    && typeof order.created_at === "string"
    && (order.plans === null || typeof order.plans === "object");
}

export function OrderCollection({ orders, initialHasMore, initialStatusEvents, historyAvailable }: {
  orders: Order[];
  initialHasMore: boolean;
  initialStatusEvents: StatusEvent[];
  historyAvailable: boolean;
}) {
  const [loadedOrders, setLoadedOrders] = useState(orders);
  const [loadedEvents, setLoadedEvents] = useState(initialStatusEvents);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [nextOffset, setNextOffset] = useState(orders.length);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState("");
  const loadingRef = useRef(false);
  const requestRef = useRef(0);

  useEffect(() => {
    requestRef.current += 1;
    loadingRef.current = false;
    setLoadedOrders(orders);
    setLoadedEvents(initialStatusEvents);
    setHasMore(initialHasMore);
    setNextOffset(orders.length);
    setLoadingMore(false);
    setLoadMoreError("");
  }, [orders, initialHasMore, initialStatusEvents]);

  async function loadMore() {
    if (loadingRef.current || !hasMore) return;
    loadingRef.current = true;
    const requestId = ++requestRef.current;
    setLoadingMore(true);
    setLoadMoreError("");
    try {
      const response = await fetch(`/api/dashboard/orders?offset=${nextOffset}`, { cache: "no-store", headers: { Accept: "application/json" } });
      const payload: unknown = await response.json();
      if (!response.ok || !payload || typeof payload !== "object") {
        const detail = payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
          ? payload.error : "No se pudo cargar la siguiente página de órdenes.";
        throw new Error(detail);
      }
      const result = payload as { orders?: unknown; statusEvents?: unknown; page?: { hasMore?: unknown; nextOffset?: unknown } };
      if (!Array.isArray(result.orders) || !result.orders.every(isOrder)
        || !Array.isArray(result.statusEvents) || !result.statusEvents.every(isStatusEvent)
        || !result.page || typeof result.page.hasMore !== "boolean"
        || (result.page.hasMore && (!Number.isSafeInteger(result.page.nextOffset) || Number(result.page.nextOffset) <= nextOffset))
        || (!result.page.hasMore && result.page.nextOffset !== null)) {
        throw new Error("La respuesta del historial está incompleta. Volvé a intentar.");
      }
      if (requestId !== requestRef.current) return;
      setLoadedOrders(current => {
        const ids = new Set(current.map(order => order.id));
        return [...current, ...(result.orders as Order[]).filter(order => !ids.has(order.id))];
      });
      setLoadedEvents(current => {
        const ids = new Set(current.map(event => event.id));
        return [...current, ...(result.statusEvents as StatusEvent[]).filter(event => !ids.has(event.id))];
      });
      setHasMore(result.page.hasMore);
      setNextOffset(typeof result.page.nextOffset === "number" ? result.page.nextOffset : nextOffset + result.orders.length);
    } catch (error) {
      if (requestId === requestRef.current) setLoadMoreError(error instanceof Error ? error.message : "No se pudo cargar la siguiente página de órdenes.");
    } finally {
      if (requestId === requestRef.current) {
        loadingRef.current = false;
        setLoadingMore(false);
      }
    }
  }

  return (
    <div className="mt-5">
      <p className="mb-3 text-xs text-slate-500" role="status" aria-live="polite">
        {loadedOrders.length} órdenes cargadas{hasMore ? " · Hay más órdenes en tu historial." : " · Historial completo."}
        {!historyAvailable ? " No se pudo recuperar el historial de cambios de algunas órdenes." : ""}
      </p>
      {loadedOrders.length ? (
        <ul className="divide-y divide-slate-100">
          {loadedOrders.map(order => {
            const plan = Array.isArray(order.plans) ? order.plans[0] : order.plans;
            return <OrderStatusItem key={order.id} initialOrder={order} initialStatusEvents={loadedEvents.filter(event => event.order_id === order.id).map(({ order_id: _orderId, ...event }) => event)} historyAvailable={historyAvailable} planName={plan?.name ?? null} createdAt={order.created_at} />;
          })}
        </ul>
      ) : (
        <p className="rounded-xl bg-[#F7F3EB] p-4 text-sm text-slate-600">Todavía no tenés órdenes. Podés empezar creando una historia en tu espacio personal.</p>
      )}
      {hasMore && (
        <div className="mt-4">
          <button type="button" onClick={() => void loadMore()} disabled={loadingMore} className="min-h-11 w-full rounded-full border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-50" aria-label="Cargar más órdenes">
            {loadingMore ? "Cargando órdenes…" : "Cargar más órdenes"}
          </button>
          {loadMoreError && <p role="alert" className="mt-2 text-sm text-red-700">{loadMoreError}</p>}
        </div>
      )}
    </div>
  );
}
