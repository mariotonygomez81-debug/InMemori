"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { isPaymentRetryAvailable, isVerifiedPaidOrder, orderPaymentStatusLabel, type OrderPaymentSnapshot } from "@/lib/payments/order-status";

type Snapshot = OrderPaymentSnapshot & { verified_paid: boolean };

export function CheckoutReturnStatus({ orderId, initialOrder }: {
  orderId: string;
  initialOrder: OrderPaymentSnapshot;
}) {
  const [order, setOrder] = useState<Snapshot>(() => ({
    ...initialOrder,
    verified_paid: isVerifiedPaidOrder(initialOrder)
  }));
  const [checking, setChecking] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState("");
  const requestInFlight = useRef(false);

  const refreshStatus = useCallback(async (): Promise<boolean> => {
    if (requestInFlight.current) return order.verified_paid;
    requestInFlight.current = true;
    setChecking(true);
    setError("");
    try {
      const response = await fetch(`/api/orders/${orderId}/status`, {
        cache: "no-store",
        headers: { Accept: "application/json" }
      });
      const result = await response.json();
      if (!response.ok || !result.order) {
        throw new Error(result.error || "No se pudo actualizar el estado.");
      }
      const next = result.order as Snapshot;
      setOrder(next);
      return next.verified_paid === true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo actualizar el estado.");
      return false;
    } finally {
      requestInFlight.current = false;
      setChecking(false);
    }
  }, [orderId, order.verified_paid]);

  useEffect(() => {
    if (order.verified_paid || isPaymentRetryAvailable(order)) return;
    let active = true;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      if (!active || attempts >= 12) return;
      attempts += 1;
      const paid = await refreshStatus();
      if (active && !paid && attempts < 12) timer = setTimeout(poll, 5000);
    };
    timer = setTimeout(poll, 2500);
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [order.verified_paid, order.mp_provider_status, refreshStatus]);

  async function retryPayment() {
    if (retrying || !isPaymentRetryAvailable(order)) return;
    setRetrying(true);
    setError("");
    try {
      const response = await fetch("/api/checkout/retry", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ orderId })
      });
      const result = await response.json();
      if (!response.ok || typeof result.checkout_url !== "string") {
        throw new Error(result.error || "No se pudo recuperar el pago.");
      }
      window.location.assign(result.checkout_url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo recuperar el pago.");
    } finally {
      setRetrying(false);
    }
  }

  const paid = order.verified_paid;
  const retryAvailable = isPaymentRetryAvailable(order);
  const amount = Number(order.amount_ars);
  return (
    <main className="grid min-h-screen place-items-center px-5 py-12">
      <section className="w-full max-w-lg rounded-3xl border border-slate/10 bg-white p-6 text-center shadow-sm sm:p-8">
        <p className="text-xs font-bold uppercase tracking-[.18em] text-gold">InMemori · Checkout</p>
        <div className={`mx-auto mt-5 grid h-14 w-14 place-items-center rounded-full ${paid ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`} aria-hidden="true">
          <span className="text-2xl">{paid ? "✓" : "…"}</span>
        </div>
        <h1 className="mt-4 font-display text-3xl font-semibold">
          {paid ? "¡Gracias! Tu pago está confirmado." : "Estamos verificando tu pago"}
        </h1>
        <p className="mt-4 text-sm leading-7 text-slate/65">
          {paid
            ? "Mercado Pago confirmó el pago y la orden ya quedó registrada. Ya podés continuar con la creación de tu homenaje."
            : retryAvailable
              ? "Mercado Pago informó que el intento anterior no se aprobó. Podés volver a intentar el pago desde esta misma orden; tu borrador sigue privado."
              : "La pantalla de regreso no confirma pagos. InMemori espera la notificación verificada de Mercado Pago. No vuelvas a pagar mientras el proveedor todavía esté procesando el intento."}
        </p>
        <p role="status" aria-live="polite" className="mt-5 rounded-xl bg-alabaster p-3 text-sm font-semibold">
          {orderPaymentStatusLabel(order)}
        </p>
        {Number.isFinite(amount) && <p className="mt-2 text-xs text-slate/50">Importe de la orden: {new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(amount)}</p>}
        {!paid && <>
          {retryAvailable && <button type="button" onClick={() => void retryPayment()} disabled={retrying || checking}
            className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[#D97706] px-6 py-3 font-semibold text-white disabled:cursor-wait disabled:opacity-60">
            {retrying ? "Preparando nuevo intento…" : "Volver a intentar el pago"}
          </button>}
          <button type="button" onClick={() => void refreshStatus()} disabled={checking || retrying}
            className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-slate px-6 py-3 font-semibold text-white disabled:cursor-wait disabled:opacity-60">
            {checking ? "Consultando estado…" : "Actualizar estado del pago"}
          </button>
          <p className="mt-2 text-xs text-slate/45">Actualizamos automáticamente durante el primer minuto. También podés volver a consultar manualmente.</p>
          {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        </>}
        {paid && <Link href={`/dashboard/create/${orderId}`} className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[#D97706] px-6 py-3 font-semibold text-white hover:bg-amber-700">
          Continuar con mi homenaje
        </Link>}
        <Link href="/dashboard" className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-full border border-slate-200 px-6 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">
          Ir a mi cuenta
        </Link>
      </section>
    </main>
  );
}
