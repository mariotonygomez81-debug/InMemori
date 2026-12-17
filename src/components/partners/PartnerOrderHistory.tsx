"use client";

import { useMemo, useState } from "react";

type PartnerOrder = {
  id: string; status: string; amount_ars: number; commission_ars: number; created_at: string;
  plans: { name?: string } | null;
};

const labels: Record<string, string> = {
  draft: "Borrador", pending_payment: "Pendiente de pago", paid: "Pagada",
  queued_render: "En producción", ready_to_print: "Lista para imprimir",
  printed: "Impresa", shipped: "Enviada"
};
const money = (value: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(value);

export function PartnerOrderHistory({ orders }: { orders: PartnerOrder[] }) {
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => orders.filter((order) =>
    (status === "all" || order.status === status) &&
    (order.id.toLowerCase().includes(query.toLowerCase()) || (order.plans?.name ?? "").toLowerCase().includes(query.toLowerCase()))
  ), [orders, status, query]);

  return (
    <div className="mt-4">
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_220px]">
        <input aria-label="Buscar por identificador o plan" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por orden o plan" className="rounded-xl border border-slate/15 px-3 py-2 text-sm" />
        <select aria-label="Filtrar por estado" value={status} onChange={(event) => setStatus(event.target.value)} className="rounded-xl border border-slate/15 bg-white px-3 py-2 text-sm">
          <option value="all">Todos los estados</option>
          {Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      {filtered.length ? <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-slate/10 text-slate/55"><th className="py-3 pr-3">Fecha</th><th className="py-3 pr-3">Plan</th><th className="py-3 pr-3">Estado</th><th className="py-3 pr-3">Importe</th><th className="py-3">Comisión</th></tr></thead><tbody>{filtered.map((order) => <tr key={order.id} className="border-b border-slate/5"><td className="py-3 pr-3">{new Date(order.created_at).toLocaleDateString("es-AR")}</td><td className="py-3 pr-3">{order.plans?.name ?? "Plan"}</td><td className="py-3 pr-3">{labels[order.status] ?? order.status}</td><td className="py-3 pr-3">{money(Number(order.amount_ars))}</td><td className="py-3">{money(Number(order.commission_ars))}</td></tr>)}</tbody></table></div> : <p className="text-sm text-slate/60">No hay órdenes que coincidan con el filtro.</p>}
    </div>
  );
}
