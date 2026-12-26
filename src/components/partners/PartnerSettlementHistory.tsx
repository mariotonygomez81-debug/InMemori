"use client";

import { useRef, useState } from "react";

type Settlement = { id: string; reference: string; total_ars: number; item_count: number; created_at: string };
type PageInfo = { offset: number; limit: number; hasMore: boolean; nextOffset: number | null; totalCount?: number };
const money = (value: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(value);

export function PartnerSettlementHistory({ settlements, initialPage, totalCount }: { settlements: Settlement[]; initialPage: PageInfo; totalCount: number }) {
  const [loaded, setLoaded] = useState(settlements);
  const [hasMore, setHasMore] = useState(initialPage.hasMore);
  const [nextOffset, setNextOffset] = useState(initialPage.nextOffset ?? settlements.length);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);

  async function loadMore() {
    if (!hasMore || inFlight.current) return;
    inFlight.current = true; setLoading(true); setError("");
    try {
      const response = await fetch(`/api/partner/overview?section=settlements&offset=${nextOffset}`, { cache: "no-store" });
      const result = await response.json() as { settlements?: Settlement[]; page?: PageInfo; error?: string };
      if (!response.ok || !Array.isArray(result.settlements) || !result.page || typeof result.page.hasMore !== "boolean") {
        throw new Error(result.error || "No se pudieron cargar las liquidaciones.");
      }
      setLoaded(current => {
        const ids = new Set(current.map(item => item.id));
        return [...current, ...result.settlements!.filter(item => !ids.has(item.id))];
      });
      setHasMore(result.page.hasMore);
      setNextOffset(typeof result.page.nextOffset === "number" ? result.page.nextOffset : nextOffset + result.settlements.length);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "No se pudieron cargar las liquidaciones."); }
    finally { inFlight.current = false; setLoading(false); }
  }

  return (
    <div className="mt-4">
      <p className="mb-3 text-xs text-slate/55">Mostrando {loaded.length.toLocaleString("es-AR")} de {totalCount.toLocaleString("es-AR")} liquidaciones registradas.</p>
      {loaded.length ? <ul className="divide-y divide-slate/10">{loaded.map(item => <li key={item.id} className="flex flex-wrap justify-between gap-3 py-3 text-sm"><span className="font-semibold">{item.reference}<span className="block text-xs font-normal text-slate/50">{item.item_count} órdenes incluidas · {new Date(item.created_at).toLocaleDateString("es-AR")}</span></span><span className="font-semibold">{money(Number(item.total_ars))}</span></li>)}</ul> : <p className="text-sm text-slate/60">Todavía no hay liquidaciones registradas.</p>}
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      {hasMore && <button type="button" onClick={loadMore} disabled={loading} className="mt-4 rounded-full border border-slate/20 px-4 py-2 text-sm font-semibold disabled:opacity-50">{loading ? "Cargando liquidaciones…" : "Cargar más liquidaciones"}</button>}
    </div>
  );
}
