"use client";

import { useRef, useState } from "react";
import { PartnerClaimLink } from "@/components/partners/PartnerClaimLink";

type Intake = { id: string; status: string; amount_ars: number; customer_name: string | null; created_at: string; plans: { name?: string } | null };
type PageInfo = { offset: number; limit: number; hasMore: boolean; nextOffset: number | null; totalCount?: number };
const money = (value: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(value);

export function PartnerCounterIntakeHistory({ intakes, initialPage, totalCount }: { intakes: Intake[]; initialPage: PageInfo; totalCount: number }) {
  const [loaded, setLoaded] = useState(intakes);
  const [hasMore, setHasMore] = useState(initialPage.hasMore);
  const [nextOffset, setNextOffset] = useState(initialPage.nextOffset ?? intakes.length);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);

  async function loadMore() {
    if (!hasMore || inFlight.current) return;
    inFlight.current = true; setLoading(true); setError("");
    try {
      const response = await fetch(`/api/partner/overview?section=counterIntakes&offset=${nextOffset}`, { cache: "no-store" });
      const result = await response.json() as { counterIntakes?: Intake[]; page?: PageInfo; error?: string };
      if (!response.ok || !Array.isArray(result.counterIntakes) || !result.page || typeof result.page.hasMore !== "boolean") {
        throw new Error(result.error || "No se pudieron cargar los pedidos de mostrador.");
      }
      setLoaded(current => {
        const ids = new Set(current.map(item => item.id));
        return [...current, ...result.counterIntakes!.filter(item => !ids.has(item.id))];
      });
      setHasMore(result.page.hasMore);
      setNextOffset(typeof result.page.nextOffset === "number" ? result.page.nextOffset : nextOffset + result.counterIntakes.length);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "No se pudieron cargar los pedidos de mostrador."); }
    finally { inFlight.current = false; setLoading(false); }
  }

  return (
    <div className="mt-4">
      <p className="mb-3 text-xs text-slate/55">Mostrando {loaded.length.toLocaleString("es-AR")} de {totalCount.toLocaleString("es-AR")} pedidos. No son ventas hasta que el cliente complete el checkout.</p>
      {loaded.length ? <ul className="divide-y divide-slate/10">{loaded.map(item => <li key={item.id} className="flex flex-wrap justify-between gap-3 py-3 text-sm"><span>{item.customer_name || "Cliente sin nombre"} · {item.plans?.name ?? "Plan"} · {money(Number(item.amount_ars))}<span className="block text-xs text-slate/45">{new Date(item.created_at).toLocaleDateString("es-AR")}</span></span><div className="text-right text-slate/55"><p>{item.status === "awaiting_customer_checkout" ? "Esperando checkout del cliente" : item.status}</p><PartnerClaimLink intakeId={item.id} status={item.status} /></div></li>)}</ul> : <p className="text-sm text-slate/60">No hay pedidos de mostrador registrados.</p>}
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      {hasMore && <button type="button" onClick={loadMore} disabled={loading} className="mt-4 rounded-full border border-slate/20 px-4 py-2 text-sm font-semibold disabled:opacity-50">{loading ? "Cargando pedidos…" : "Cargar más pedidos de mostrador"}</button>}
    </div>
  );
}
