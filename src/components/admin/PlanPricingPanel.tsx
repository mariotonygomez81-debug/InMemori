"use client";

import { useCallback, useEffect, useState } from "react";

type Plan = {
  id: string;
  slug: string;
  name: string;
  price_ars: number;
  max_photos: number;
  includes_ai_video: boolean;
  includes_voice_narration: boolean;
  plaques_count: number;
  features: Record<string, unknown>;
};

const money = (value: number) => new Intl.NumberFormat("es-AR", {
  style: "currency", currency: "ARS", maximumFractionDigits: 0
}).format(value);

export function PlanPricingPanel() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/plans", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok || !Array.isArray(data.plans)) throw new Error(data.error || "No se pudo cargar el catálogo.");
      const next = data.plans as Plan[];
      setPlans(next);
      setDrafts(Object.fromEntries(next.map(plan => [plan.id, String(plan.price_ars)])));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo cargar el catálogo.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  async function save(plan: Plan) {
    const priceArs = Number(drafts[plan.id]);
    if (!Number.isSafeInteger(priceArs) || priceArs < 1 || priceArs > 100000000) {
      setError("Ingresá un precio entero entre $1 y $100.000.000.");
      return;
    }
    if (priceArs === plan.price_ars) return;
    if (!window.confirm(`¿Actualizar ${plan.name} de ${money(plan.price_ars)} a ${money(priceArs)}? El cambio solo afectará nuevas órdenes; las órdenes existentes conservarán su importe.`)) return;
    setBusy(plan.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/plans", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ planId: plan.id, priceArs })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo actualizar el precio.");
      setNotice(data.result?.updated ? "Precio actualizado y cambio registrado en auditoría." : "El precio ya tenía ese valor.");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo actualizar el precio.");
    } finally {
      setBusy(null);
    }
  }

  return <section className="mt-6 rounded-2xl border border-slate/10 bg-white p-5" aria-labelledby="admin-plans-title">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-gold">Catálogo comercial</p>
        <h2 id="admin-plans-title" className="mt-1 font-display text-2xl font-semibold">Planes y precios</h2>
        <p className="mt-1 text-sm text-slate/60">Los cambios rigen para nuevas órdenes. Los importes de órdenes existentes no se recalculan.</p>
      </div>
      <button type="button" onClick={() => void refresh()} disabled={loading || busy !== null} className="rounded-full border border-slate/20 px-4 py-2 text-sm font-semibold disabled:opacity-50">Actualizar catálogo</button>
    </div>
    {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {notice && <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    {loading ? <p className="mt-5 text-sm text-slate/60">Cargando planes…</p> : plans.length === 0 ? <p className="mt-5 text-sm text-slate/60">No hay planes disponibles.</p> : <div className="mt-5 grid gap-4 lg:grid-cols-3">
      {plans.map(plan => <article key={plan.id} className="rounded-xl border border-slate/15 p-4">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-amber-800">{plan.slug}</p>
        <h3 className="mt-1 font-display text-xl font-semibold">{plan.name}</h3>
        <p className="mt-3 text-sm text-slate/60">{plan.max_photos} fotografías · {plan.plaques_count} placa(s)</p>
        <p className="mt-1 text-xs text-slate/50">{plan.includes_ai_video ? "Video IA incluido" : "Sin video IA"} · {plan.includes_voice_narration ? "Narración incluida" : "Sin narración"}</p>
        <p className="mt-4 text-xs font-semibold text-slate/60">Precio vigente</p>
        <p className="mt-1 text-2xl font-semibold tabular-nums">{money(plan.price_ars)}</p>
        <label className="mt-4 block text-sm font-medium">Nuevo precio (ARS)
          <input type="number" min="1" max="100000000" step="1" inputMode="numeric" value={drafts[plan.id] ?? ""} disabled={busy !== null} onChange={event => setDrafts(current => ({ ...current, [plan.id]: event.target.value }))} className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-base"/>
        </label>
        <button type="button" onClick={() => void save(plan)} disabled={busy !== null || Number(drafts[plan.id]) === plan.price_ars || !drafts[plan.id]} className="mt-3 w-full rounded-full bg-[#0F172A] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40">{busy === plan.id ? "Guardando…" : "Actualizar precio"}</button>
      </article>)}
    </div>}
    <p className="mt-4 text-xs leading-5 text-slate/50">Cada cambio requiere administrador con alcance global y queda registrado con precio anterior, nuevo precio, plan y fecha en la auditoría administrativa. No modifica pagos, órdenes, comisiones ni planes ya adquiridos.</p>
  </section>;
}
