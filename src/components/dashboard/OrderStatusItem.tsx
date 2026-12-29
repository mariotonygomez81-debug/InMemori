"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { isPaymentRetryAvailable, isVerifiedPaidOrder, orderPaymentStatusLabel, type OrderPaymentSnapshot } from "@/lib/payments/order-status";

type OrderStatusEvent = {
  id: string;
  event_type: "created" | "status_changed" | "snapshot";
  previous_status: string | null;
  status: string;
  occurred_at: string;
};
type OrderView = OrderPaymentSnapshot & {
  tracking_code: string | null;
  tracking_carrier: string | null;
  tracking_url: string | null;
  status_events: OrderStatusEvent[];
};
type OrderSnapshot = OrderView & { verified_paid: boolean };

function isOrderStatusEvent(value: unknown): value is OrderStatusEvent {
  if (!value || typeof value !== "object") return false;
  const event = value as Record<string, unknown>;
  return typeof event.id === "string"
    && (event.event_type === "created" || event.event_type === "status_changed" || event.event_type === "snapshot")
    && (typeof event.previous_status === "string" || event.previous_status === null)
    && typeof event.status === "string"
    && typeof event.occurred_at === "string";
}

function isOrderSnapshot(value: unknown, expectedId: string): value is OrderSnapshot {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return candidate.id === expectedId
    && typeof candidate.status === "string"
    && (typeof candidate.amount_ars === "number" || typeof candidate.amount_ars === "string")
    && (typeof candidate.paid_at === "string" || candidate.paid_at === null)
    && (typeof candidate.mp_payment_id === "string" || candidate.mp_payment_id === null)
    && (typeof candidate.mp_provider_status === "string" || candidate.mp_provider_status === null)
    && (typeof candidate.tracking_code === "string" || candidate.tracking_code === null)
    && (typeof candidate.tracking_carrier === "string" || candidate.tracking_carrier === null)
    && (typeof candidate.tracking_url === "string" || candidate.tracking_url === null)
    && Array.isArray(candidate.status_events)
    && candidate.status_events.every(isOrderStatusEvent)
    && typeof candidate.verified_paid === "boolean";
}

const statusLabels: Record<string, string> = {
  draft: "Orden creada",
  pending_payment: "Pago pendiente",
  paid: "Pago confirmado",
  queued_render: "Homenaje en producción",
  ready_to_print: "Listo para imprimir",
  printed: "Placa impresa",
  shipped: "Pedido despachado"
};

function formatDate(value: string) {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? "Fecha no disponible"
    : new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeStyle: "short" }).format(parsed);
}

export function OrderStatusItem({ initialOrder, planName, createdAt }: {
  initialOrder: OrderPaymentSnapshot & { tracking_code: string | null; tracking_carrier: string | null; tracking_url: string | null };
  planName: string | null;
  createdAt: string;
}) {
  const router = useRouter();
  const [order, setOrder] = useState<OrderView>({
    ...initialOrder,
    status_events: []
  });
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const [hasHistory, setHasHistory] = useState(false);
  const [historyHasMore, setHistoryHasMore] = useState(false);
  const [historyNextOffset, setHistoryNextOffset] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(false);
  const paid = isVerifiedPaidOrder(order);

  async function retryPayment() {
    if (checking || !isPaymentRetryAvailable(order)) return;
    setChecking(true);
    setError("");
    try {
      const response = await fetch("/api/checkout/retry", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ orderId: order.id })
      });
      const result: unknown = await response.json();
      if (!response.ok || !result || typeof result !== "object" || !("checkout_url" in result) || typeof result.checkout_url !== "string") {
        const message = result && typeof result === "object" && "error" in result && typeof result.error === "string"
          ? result.error : "No se pudo recuperar el pago.";
        throw new Error(message);
      }
      window.location.assign(result.checkout_url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo recuperar el pago.");
    } finally {
      setChecking(false);
    }
  }

  async function loadHistory(offset = 0, append = false) {
    if (historyLoading) return;
    setHistoryLoading(true); setError("");
    try {
      const response = await fetch("/api/orders/" + order.id + "/status?offset=" + offset, { cache: "no-store", headers: { Accept: "application/json" } });
      const result: unknown = await response.json();
      if (!response.ok || !result || typeof result !== "object") {
        const message = result && typeof result === "object" && "error" in result && typeof result.error === "string" ? result.error : "No se pudo cargar el historial de la orden.";
        throw new Error(message);
      }
      const payload = result as Record<string, unknown>;
      const snapshot = payload.order;
      const page = payload.page as { offset?: unknown; limit?: unknown; hasMore?: unknown; nextOffset?: unknown } | undefined;
      if (!isOrderSnapshot(snapshot, order.id) || !page || page.offset !== offset || page.limit !== 50 || typeof page.hasMore !== "boolean"
        || (page.hasMore && (!Number.isSafeInteger(page.nextOffset) || Number(page.nextOffset) <= offset))
        || (!page.hasMore && page.nextOffset !== null)) throw new Error("El servidor no devolvió una página válida del historial.");
      const confirmed = isVerifiedPaidOrder(snapshot);
      if (snapshot.verified_paid !== confirmed) throw new Error("La confirmación del pago requiere una nueva consulta.");
      setOrder(current => ({ ...snapshot, status_events: append
        ? [...current.status_events, ...snapshot.status_events.filter(event => !current.status_events.some(existing => existing.id === event.id))]
        : snapshot.status_events }));
      setHasHistory(true); setHistoryHasMore(page.hasMore);
      setHistoryNextOffset(typeof page.nextOffset === "number" ? page.nextOffset : offset + snapshot.status_events.length);
      if (!paid && confirmed) router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo cargar el historial de la orden.");
    } finally { setHistoryLoading(false); }
  }

  async function refreshStatus() {
    if (checking) return;
    setChecking(true);
    setError("");
    try {
      const response = await fetch(`/api/orders/${order.id}/status?offset=0`, {
        cache: "no-store",
        headers: { Accept: "application/json" }
      });
      const result: unknown = await response.json();
      if (!response.ok || !result || typeof result !== "object") {
        const message = result && typeof result === "object" && "error" in result && typeof result.error === "string"
          ? result.error
          : "No se pudo actualizar el estado de la orden.";
        throw new Error(message);
      }
      const payload = result as Record<string, unknown>;
      const snapshot = payload.order;
      const page = payload.page as { offset?: unknown; limit?: unknown; hasMore?: unknown; nextOffset?: unknown } | undefined;
      if (!isOrderSnapshot(snapshot, order.id) || !page || page.offset !== 0 || page.limit !== 50 || typeof page.hasMore !== "boolean"
        || (page.hasMore && (!Number.isSafeInteger(page.nextOffset) || Number(page.nextOffset) <= 0))
        || (!page.hasMore && page.nextOffset !== null)) throw new Error("El servidor no devolvió un seguimiento válido para esta orden.");
      const confirmed = isVerifiedPaidOrder(snapshot);
      if (snapshot.verified_paid !== confirmed) {
        throw new Error("La confirmación del pago requiere una nueva consulta.");
      }
      setHasHistory(true); setOrder(snapshot);
      setHistoryHasMore(page.hasMore); setHistoryNextOffset(typeof page.nextOffset === "number" ? page.nextOffset : snapshot.status_events.length);
      if (!paid && confirmed) router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo actualizar el seguimiento de la orden.");
    } finally {
      setChecking(false);
    }
  }

  const amount = Number(order.amount_ars);
  return (
    <li className="min-w-0 rounded-2xl border border-[#17232B]/10 bg-[#FAF9F6] p-4 shadow-[0_8px_24px_-22px_rgba(23,35,43,.5)] sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="font-semibold">{planName ?? "Orden InMemori"}</p>
          <p className="mt-1 text-xs text-slate-500">Orden {order.id.slice(0, 8)} · {new Intl.DateTimeFormat("es-AR", { dateStyle: "medium" }).format(new Date(createdAt))} · {new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(Number.isFinite(amount) ? amount : 0)}</p>
          <p role="status" aria-live="polite" className={`mt-1 text-xs font-semibold ${paid ? "text-emerald-700" : "text-amber-700"}`}>{orderPaymentStatusLabel(order)}</p>
        </div>
        {paid
          ? <Link href={`/dashboard/create/${order.id}`} className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#0F172A] px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700">Crear / continuar homenaje</Link>
          : isPaymentRetryAvailable(order)
            ? <button type="button" onClick={() => void retryPayment()} disabled={checking} className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#D97706] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{checking ? "Preparando…" : "Reintentar pago"}</button>
            : <span className="max-w-sm text-xs leading-5 text-slate-600">Podés crear una vista previa privada sin pagar. El asistente completo de tu plan se habilita al verificar el pago.</span>}
      </div>

      <section className="rounded-2xl border border-[#17232B]/10 bg-[#F7F3EB] p-4" aria-label="Seguimiento de tu pedido">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#17232B]">Seguimiento de tu pedido</h3>
            <p className="mt-1 text-xs text-slate-600">Consultá los cambios registrados por InMemori.</p>
          </div>
          <button type="button" onClick={() => void refreshStatus()} disabled={checking}
            className="inline-flex min-h-9 items-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60">
            {checking ? "Actualizando…" : paid ? "Actualizar seguimiento" : "Actualizar estado"}
          </button>
        </div>
        {!hasHistory && <button type="button" onClick={() => void loadHistory()} disabled={historyLoading}
          className="mt-4 inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60">
          {historyLoading ? "Cargando historial…" : "Cargar historial de movimientos"}
        </button>}
        {order.tracking_code && (
          <div className="mt-4 rounded-xl border border-[#17232B]/10 bg-white p-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Seguimiento del envío</p>
            {order.tracking_carrier && <p className="mt-1 text-sm font-semibold text-[#17232B]">{order.tracking_carrier}</p>}
            <p className="mt-1 break-all font-mono text-sm font-semibold text-[#17232B]">{order.tracking_code}</p>
            {order.tracking_url && /^https:\/\//i.test(order.tracking_url)
              ? <a href={order.tracking_url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-9 items-center rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 underline">Consultar envío en el transportista</a>
              : <p className="mt-1 text-xs text-slate-500">El código fue informado por InMemori.</p>}
          </div>
        )}

        {!hasHistory
          ? <p className="mt-4 text-xs text-amber-800">El historial no está disponible en este momento. Podés volver a actualizarlo.</p>
          : order.status_events.length
            ? <ol className="mt-4 space-y-3" aria-label="Movimientos de la orden">
                {order.status_events.map(event => (
                  <li key={event.id} className="flex gap-3">
                    <span aria-hidden="true" className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-[#A66B4B]" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#17232B]">
                        {event.event_type === "snapshot" ? "Estado registrado al habilitar el seguimiento" : statusLabels[event.status] ?? "Actualización de orden"}
                      </p>
                      {event.event_type === "status_changed" && event.previous_status && (
                        <p className="text-xs text-slate-500">De {statusLabels[event.previous_status] ?? event.previous_status} a {statusLabels[event.status] ?? event.status}</p>
                      )}
                      {event.event_type === "snapshot" && <p className="text-xs text-slate-500">{statusLabels[event.status] ?? event.status}</p>}
                      <time className="text-[11px] text-slate-500" dateTime={event.occurred_at}>{formatDate(event.occurred_at)}</time>
                    </div>
                  </li>
                ))}
              </ol>
            : <p className="mt-4 text-xs text-slate-500">Todavía no hay movimientos registrados.</p>}
        {hasHistory && historyHasMore && <button type="button" onClick={() => void loadHistory(historyNextOffset, true)} disabled={historyLoading}
          className="mt-4 inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60">
          {historyLoading ? "Cargando movimientos…" : "Cargar movimientos anteriores"}
        </button>}
        {error && <p role="alert" className="mt-3 text-xs text-red-700">{error}</p>}
      </section>
    </li>
  );
}
