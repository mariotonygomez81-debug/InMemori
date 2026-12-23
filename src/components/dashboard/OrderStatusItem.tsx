"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { isVerifiedPaidOrder, orderPaymentStatusLabel, type OrderPaymentSnapshot } from "@/lib/payments/order-status";

type OrderSnapshot = OrderPaymentSnapshot & { verified_paid: boolean };

function isOrderSnapshot(value: unknown, expectedId: string): value is OrderSnapshot {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return candidate.id === expectedId
    && typeof candidate.status === "string"
    && (typeof candidate.amount_ars === "number" || typeof candidate.amount_ars === "string")
    && (typeof candidate.paid_at === "string" || candidate.paid_at === null)
    && (typeof candidate.mp_payment_id === "string" || candidate.mp_payment_id === null)
    && (typeof candidate.mp_provider_status === "string" || candidate.mp_provider_status === null)
    && typeof candidate.verified_paid === "boolean";
}

export function OrderStatusItem({ initialOrder, planName, createdAt }: {
  initialOrder: OrderPaymentSnapshot;
  planName: string | null;
  createdAt: string;
}) {
  const router = useRouter();
  const [order, setOrder] = useState<OrderPaymentSnapshot>(initialOrder);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const paid = isVerifiedPaidOrder(order);

  async function refreshStatus() {
    if (checking || paid) return;
    setChecking(true);
    setError("");
    try {
      const response = await fetch(`/api/orders/${order.id}/status`, {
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
      if (!isOrderSnapshot(payload.order, order.id)) {
        throw new Error("El servidor no devolvió un estado válido para esta orden.");
      }
      const confirmed = isVerifiedPaidOrder(payload.order);
      if (payload.order.verified_paid !== confirmed) {
        throw new Error("La confirmación del pago requiere una nueva consulta.");
      }
      setOrder(payload.order);
      if (!paid && confirmed) router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo actualizar el estado de la orden.");
    } finally {
      setChecking(false);
    }
  }

  const amount = Number(order.amount_ars);
  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="font-semibold">{planName ?? "Orden InMemori"}</p>
        <p className="mt-1 text-xs text-slate-500">Orden {order.id.slice(0, 8)} · {new Intl.DateTimeFormat("es-AR", { dateStyle: "medium" }).format(new Date(createdAt))} · {new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(Number.isFinite(amount) ? amount : 0)}</p>
        <p role="status" aria-live="polite" className={`mt-1 text-xs font-semibold ${paid ? "text-emerald-700" : "text-amber-700"}`}>{orderPaymentStatusLabel(order)}</p>
        {!paid && (
          <div className="mt-2">
            <button type="button" onClick={() => void refreshStatus()} disabled={checking}
              className="inline-flex min-h-9 items-center rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60">
              {checking ? "Consultando…" : "Actualizar estado"}
            </button>
            {error && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
          </div>
        )}
      </div>
      {paid ? <Link href={`/dashboard/create/${order.id}`} className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#0F172A] px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700">Crear / continuar homenaje</Link> : <span className="text-xs text-slate-500">El asistente se habilitará al verificar el pago.</span>}
    </li>
  );
}
