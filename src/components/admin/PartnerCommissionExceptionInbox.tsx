"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";

type ExceptionCase = {
  id: string; order_id: string; partner_id: string; partner_code: string; settlement_id: string;
  settlement_reference: string; plan_name: string; order_amount_ars: number;
  provider_status: "refunded" | "partially_refunded" | "charged_back";
  settled_commission_ars: number; case_status: "pending" | "reviewed";
  decision: "adjustment_recorded" | "no_adjustment_required" | null;
  review_reason: string | null; adjustment_ars: number | null; adjustment_reason_code: string | null;
  adjustment_reference: string | null; total_adjustment_ars: number; remaining_adjustable_ars: number;
  created_at: string; reviewed_at: string | null;
};
type Page = { offset: number; limit: number; hasMore: boolean; nextOffset: number };
type Decision = "adjustment_recorded" | "no_adjustment_required";
type Status = "all" | "pending" | "reviewed";
const money = (value: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(Number(value) || 0);
const date = (value: string) => new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
const statusLabel = (value: ExceptionCase["provider_status"]) => ({
  refunded: "Reembolsado", partially_refunded: "Reembolso parcial", charged_back: "Contracargo"
}[value]);
function appendUnique(current: ExceptionCase[], incoming: ExceptionCase[]) {
  const known = new Set(current.map(item => item.id));
  return [...current, ...incoming.filter(item => !known.has(item.id))];
}

export function PartnerCommissionExceptionInbox() {
  const [cases, setCases] = useState<ExceptionCase[]>([]);
  const [status, setStatus] = useState<Status>("pending");
  const [page, setPage] = useState<Page>({ offset: 0, limit: 50, hasMore: false, nextOffset: 0 });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busyCaseId, setBusyCaseId] = useState("");
  const [activeCaseId, setActiveCaseId] = useState("");
  const [decision, setDecision] = useState<Decision>("adjustment_recorded");
  const [adjustmentArs, setAdjustmentArs] = useState("");
  const [reasonCode, setReasonCode] = useState("partial_refund");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const requestVersion = useRef(0);

  const load = useCallback(async (offset = 0, append = false) => {
    const version = ++requestVersion.current;
    if (append) setLoadingMore(true); else setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ offset: String(offset), status });
      const response = await fetch("/api/admin/commissions/exceptions?" + params.toString(), { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudieron cargar las excepciones.");
      if (version !== requestVersion.current) return;
      const incoming = Array.isArray(data.cases) ? data.cases as ExceptionCase[] : [];
      setCases(current => append ? appendUnique(current, incoming) : incoming);
      setPage(data.page ?? { offset, limit: 50, hasMore: false, nextOffset: offset });
    } catch (cause) {
      if (version === requestVersion.current) setError(cause instanceof Error ? cause.message : "No se pudieron cargar las excepciones.");
    } finally {
      if (version === requestVersion.current) { setLoading(false); setLoadingMore(false); }
    }
  }, [status]);

  useEffect(() => {
    void load(0, false);
    return () => { requestVersion.current += 1; };
  }, [load]);

  function startReview(item: ExceptionCase) {
    setActiveCaseId(item.id);
    setDecision(item.remaining_adjustable_ars > 0 ? "adjustment_recorded" : "no_adjustment_required");
    setAdjustmentArs("");
    setReasonCode(item.provider_status === "charged_back" ? "chargeback" : item.provider_status === "refunded" ? "full_refund" : "partial_refund");
    setReference(""); setNotes(""); setError(""); setNotice("");
  }
  function closeReview() {
    setActiveCaseId(""); setAdjustmentArs(""); setReference(""); setNotes("");
  }

  async function submitReview(event: FormEvent<HTMLFormElement>, item: ExceptionCase) {
    event.preventDefault();
    if (busyCaseId) return;
    const amount = Number(adjustmentArs);
    if (decision === "adjustment_recorded" && (!Number.isSafeInteger(amount) || amount <= 0
      || amount > item.remaining_adjustable_ars || reference.trim().length < 3)) {
      setError("El importe debe ser positivo y no superar el límite documentable; ingresá una referencia externa.");
      return;
    }
    if (decision === "no_adjustment_required" && notes.trim().length < 3) {
      setError("Explicá por qué no corresponde registrar un ajuste."); return;
    }
    setBusyCaseId(item.id); setError(""); setNotice("");
    try {
      const body: Record<string, unknown> = { caseId: item.id, decision };
      if (decision === "adjustment_recorded") {
        body.adjustmentArs = amount; body.reasonCode = reasonCode; body.reference = reference.trim();
        if (notes.trim()) body.notes = notes.trim();
      } else body.notes = notes.trim();
      const response = await fetch("/api/admin/commissions/exceptions", {
        method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
        body: JSON.stringify(body)
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "No se pudo registrar la revisión.");
      setNotice(decision === "adjustment_recorded" ? "Ajuste documentado en el registro interno." : "Revisión registrada sin ajuste.");
      closeReview();
      await load(0, false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo registrar la revisión.");
    } finally { setBusyCaseId(""); }
  }

  return <section aria-labelledby="partner-commission-exceptions-title" className="rounded-2xl border border-slate/10 bg-white p-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 id="partner-commission-exceptions-title" className="font-display text-2xl font-semibold">Excepciones de comisiones ya liquidadas</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate/60">
          Casos generados cuando un reembolso o contracargo llega después de registrar una liquidación B2B.
          Los ajustes son anotaciones de conciliación interna: InMemori no transfiere, no recupera ni descuenta
          dinero de liquidaciones futuras.
        </p>
      </div>
      <label className="text-sm font-medium">Mostrar
        <select value={status} onChange={event => setStatus(event.target.value as Status)}
          disabled={loading || loadingMore || Boolean(busyCaseId)} className="mt-1 block rounded-xl border border-slate/15 bg-white p-2">
          <option value="pending">Pendientes de revisión</option><option value="reviewed">Revisadas</option><option value="all">Todas</option>
        </select>
      </label>
    </div>
    {error && <div role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">
      <p>{error}</p><button type="button" onClick={() => void load(0, false)} disabled={loading || loadingMore}
        className="mt-2 rounded-full border border-red-200 px-3 py-1.5 text-xs font-semibold">Reintentar</button>
    </div>}
    {notice && <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    <div className="mt-4 space-y-3">
      {cases.map(item => <article key={item.id} className="rounded-xl border border-slate/10 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-semibold">{item.partner_code} · {statusLabel(item.provider_status)}</p>
            <p className="mt-1 text-xs text-slate/55">Orden {item.order_id.slice(0, 8)} · {item.plan_name} · Liquidación {item.settlement_reference}</p>
            <p className="mt-1 text-xs text-slate/50">Evento registrado {date(item.created_at)}</p>
          </div>
          <span className={item.case_status === "pending" ? "rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800" : "rounded-full bg-slate/10 px-3 py-1 text-xs font-semibold text-slate/70"}>
            {item.case_status === "pending" ? "Pendiente" : "Revisada"}
          </span>
        </div>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
          <div><dt className="text-xs text-slate/55">Comisión liquidada original</dt><dd className="font-semibold">{money(item.settled_commission_ars)}</dd></div>
          <div><dt className="text-xs text-slate/55">Ajustes documentados del pedido</dt><dd className="font-semibold">{money(item.total_adjustment_ars)}</dd></div>
          <div><dt className="text-xs text-slate/55">Límite documentable restante</dt><dd className="font-semibold">{money(item.remaining_adjustable_ars)}</dd></div>
        </dl>
        {item.case_status === "reviewed" && <div className="mt-3 rounded-lg bg-alabaster p-3 text-sm">
          <p className="font-semibold">{item.decision === "adjustment_recorded" ? "Ajuste documentado" : "Revisada sin ajuste"}</p>
          {item.adjustment_ars !== null && <p className="mt-1">{money(item.adjustment_ars)} · {item.adjustment_reason_code} · {item.adjustment_reference}</p>}
          {item.review_reason && <p className="mt-1 text-slate/60">{item.review_reason}</p>}
        </div>}
        {item.case_status === "pending" && <div className="mt-3">
          {activeCaseId !== item.id ? <button type="button" onClick={() => startReview(item)}
            className="min-h-10 rounded-full bg-[#17232B] px-4 py-2 text-sm font-semibold text-white">Revisar excepción</button>
            : <form onSubmit={event => void submitReview(event, item)} className="mt-3 space-y-3 rounded-xl bg-alabaster p-4">
              <label className="block text-sm font-medium">Decisión
                <select value={decision} onChange={event => setDecision(event.target.value as Decision)} className="mt-1 w-full rounded-xl border border-slate/15 bg-white p-2">
                  <option value="adjustment_recorded" disabled={item.remaining_adjustable_ars <= 0}>Registrar ajuste documentado</option>
                  <option value="no_adjustment_required">Revisar sin ajuste</option>
                </select>
              </label>
              {decision === "adjustment_recorded" ? <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-sm font-medium">Importe del ajuste (ARS)
                    <input type="number" min="1" max={item.remaining_adjustable_ars} step="1" required value={adjustmentArs}
                      onChange={event => setAdjustmentArs(event.target.value)} className="mt-1 w-full rounded-xl border border-slate/15 bg-white p-3" />
                  </label>
                  <label className="block text-sm font-medium">Motivo
                    <select value={reasonCode} onChange={event => setReasonCode(event.target.value)} className="mt-1 w-full rounded-xl border border-slate/15 bg-white p-3">
                      <option value="full_refund">Reembolso total</option><option value="partial_refund">Reembolso parcial</option>
                      <option value="chargeback">Contracargo</option><option value="other">Otro</option>
                    </select>
                  </label>
                </div>
                <label className="block text-sm font-medium">Referencia externa
                  <input value={reference} onChange={event => setReference(event.target.value)} minLength={3} maxLength={120} required className="mt-1 w-full rounded-xl border border-slate/15 bg-white p-3" />
                </label>
                <label className="block text-sm font-medium">Nota interna (opcional)
                  <textarea value={notes} onChange={event => setNotes(event.target.value)} maxLength={500} rows={2} className="mt-1 w-full rounded-xl border border-slate/15 bg-white p-3" />
                </label>
              </> : <label className="block text-sm font-medium">Motivo para no registrar ajuste
                <textarea value={notes} onChange={event => setNotes(event.target.value)} minLength={3} maxLength={500} required rows={3} className="mt-1 w-full rounded-xl border border-slate/15 bg-white p-3" />
              </label>}
              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={busyCaseId === item.id} className="min-h-10 rounded-full bg-[#17232B] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                  {busyCaseId === item.id ? "Guardando…" : "Guardar revisión"}
                </button>
                <button type="button" onClick={closeReview} disabled={Boolean(busyCaseId)} className="min-h-10 rounded-full border border-slate/20 px-4 py-2 text-sm font-semibold disabled:opacity-50">Cancelar</button>
              </div>
            </form>}
        </div>}
      </article>)}
      {!cases.length && <p className="rounded-xl bg-alabaster p-5 text-sm text-slate/55">
        {loading ? "Cargando excepciones…" : status === "pending" ? "No hay excepciones pendientes de revisión." : "No hay casos para este filtro."}
      </p>}
    </div>
    {page.hasMore && <button type="button" onClick={() => void load(page.nextOffset, true)}
      disabled={loading || loadingMore || Boolean(busyCaseId)} className="mt-4 rounded-full border border-slate/20 px-4 py-2 text-sm font-semibold disabled:opacity-50">
      {loadingMore ? "Cargando…" : "Cargar más"}
    </button>}
  </section>;
}
