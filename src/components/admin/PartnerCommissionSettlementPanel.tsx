"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { summarizeCommissionSelection } from "@/lib/partner-commissions";
import { PartnerCommissionExceptionInbox } from "@/components/admin/PartnerCommissionExceptionInbox";

type Partner = { id: string; full_name: string | null; email: string | null; partner_code: string; active: boolean };
type EligibleOrder = {
  id: string; partner_id: string; amount_ars: number; commission_ars: number;
  paid_at: string; created_at: string; plans: { name?: string; slug?: string } | null;
};
type PartnerAccount = { id: string; full_name: string | null; email: string | null; role: "user"; partnerAccount: { user_id: string; partner_code: string; commission_rate: number; active: boolean } | null };
type Settlement = {
  id: string; partner_id: string; partner_name: string; reference: string;
  total_ars: number; item_count: number; created_at: string;
};
type Page<T> = { items: T[]; nextOffset: number; hasMore: boolean };
type Payload = { partners: Page<Partner>; eligibleOrders: Page<EligibleOrder>; settlements: Page<Settlement> };
type Section = "partners" | "orders" | "settlements";

const emptyPage = <T,>(): Page<T> => ({ items: [], nextOffset: 0, hasMore: false });
const emptyPayload = (): Payload => ({
  partners: emptyPage<Partner>(), eligibleOrders: emptyPage<EligibleOrder>(), settlements: emptyPage<Settlement>()
});
const money = (value: number) => new Intl.NumberFormat("es-AR", {
  style: "currency", currency: "ARS", maximumFractionDigits: 0
}).format(value);
const date = (value: string) => new Intl.DateTimeFormat("es-AR", {
  dateStyle: "medium", timeStyle: "short"
}).format(new Date(value));

function appendUnique<T extends { id: string }>(current: T[], incoming: T[]) {
  const known = new Set(current.map(item => item.id));
  return [...current, ...incoming.filter(item => !known.has(item.id))];
}

export function PartnerCommissionSettlementPanel({ canManagePartners = false }: { canManagePartners?: boolean }) {
  const [payload, setPayload] = useState<Payload>(emptyPayload);
  const [partnerId, setPartnerId] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingSection, setLoadingSection] = useState<Section | "">("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const partnerRequestVersion = useRef(0);
  const accountRequestVersion = useRef(0);
  const [accounts, setAccounts] = useState<PartnerAccount[]>([]);
  const [accountsQuery, setAccountsQuery] = useState("");
  const [accountsAppliedQuery, setAccountsAppliedQuery] = useState("");
  const [accountsHasMore, setAccountsHasMore] = useState(false);
  const [accountsNextOffset, setAccountsNextOffset] = useState(0);
  const [accountsLoading, setAccountsLoading] = useState(false);
  const [accountsError, setAccountsError] = useState("");
  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [partnerCode, setPartnerCode] = useState("");
  const [commissionPercent, setCommissionPercent] = useState("20");
  const [partnerActive, setPartnerActive] = useState(true);
  const [accountSaving, setAccountSaving] = useState(false);
  const [accountNotice, setAccountNotice] = useState("");

  const request = useCallback(async (params: URLSearchParams) => {
    const suffix = params.size ? `?${params.toString()}` : "";
    const response = await fetch(`/api/admin/commissions${suffix}`, { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "No se pudo cargar el estado de comisiones.");
    return data;
  }, []);

  const loadAccounts = useCallback(async (query = "", offset = 0, append = false) => {
    if (!canManagePartners) return;
    const version = ++accountRequestVersion.current;
    setAccountsLoading(true);
    setAccountsError("");
    try {
      const params = new URLSearchParams({ section: "accounts", accountOffset: String(offset) });
      if (query) params.set("q", query);
      const response = await fetch("/api/admin/commissions?" + params.toString(), { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo consultar el directorio de usuarios.");
      if (version !== accountRequestVersion.current) return;
      const incoming = Array.isArray(data.accounts) ? data.accounts as PartnerAccount[] : [];
      setAccounts(current => append ? appendUnique(current, incoming) : incoming);
      setAccountsAppliedQuery(query);
      setAccountsHasMore(data.page?.hasMore === true);
      setAccountsNextOffset(typeof data.page?.nextOffset === "number" ? data.page.nextOffset : offset + incoming.length);
    } catch (cause) {
      if (version === accountRequestVersion.current) setAccountsError(cause instanceof Error ? cause.message : "No se pudo consultar el directorio de usuarios.");
    } finally {
      if (version === accountRequestVersion.current) setAccountsLoading(false);
    }
  }, [canManagePartners]);

  function selectAccount(account: PartnerAccount) {
    setSelectedAccountId(account.id);
    setPartnerCode(account.partnerAccount?.partner_code ?? "");
    setCommissionPercent(account.partnerAccount ? String(Number(account.partnerAccount.commission_rate) * 100) : "20");
    setPartnerActive(account.partnerAccount?.active ?? true);
    setAccountNotice("");
    setAccountsError("");
  }

  async function savePartnerAccount() {
    const selectedAccount = accounts.find(item => item.id === selectedAccountId);
    const normalizedCode = partnerCode.trim().toUpperCase();
    const percent = Number(commissionPercent);
    if (!selectedAccount || !/^[A-Z0-9][A-Z0-9_-]{1,39}$/.test(normalizedCode)
      || !Number.isFinite(percent) || percent < 0 || percent > 100 || Math.round(percent * 100) !== percent * 100) {
      setAccountsError("Revisá el código (2–40 caracteres) y la comisión (0–100%, hasta dos decimales).");
      return;
    }
    setAccountSaving(true);
    setAccountsError("");
    setAccountNotice("");
    try {
      const response = await fetch("/api/admin/commissions", {
        method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
        body: JSON.stringify({
          action: "manage_partner_account", partnerId: selectedAccount.id,
          partnerCode: normalizedCode, commissionRate: percent / 100, active: partnerActive
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "No se pudo guardar la relación comercial.");
      setAccountNotice(result.partnerAccount?.created
        ? "Relación comercial creada y auditada."
        : result.partnerAccount?.changed ? "Relación comercial actualizada y auditada." : "No hubo cambios; la relación ya tenía esos datos.");
      await loadAccounts(accountsAppliedQuery, 0, false);
      await load();
    } catch (cause) {
      setAccountsError(cause instanceof Error ? cause.message : "No se pudo guardar la relación comercial.");
    } finally {
      setAccountSaving(false);
    }
  }

  const searchAccounts = () => {
    setSelectedAccountId("");
    void loadAccounts(accountsQuery.trim(), 0, false);
  };
  const loadMoreAccounts = () => void loadAccounts(accountsAppliedQuery, accountsNextOffset, true);

  const load = useCallback(async () => {
    const version = ++partnerRequestVersion.current;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (partnerId) params.set("partnerId", partnerId);
      const data = await request(params);
      if (version !== partnerRequestVersion.current) return;
      setPayload(data);
      setPartnerId(current => current || data.selectedPartnerId || data.partners?.items?.[0]?.id || "");
      setSelectedIds([]);
    } catch (cause) {
      if (version === partnerRequestVersion.current) {
        setError(cause instanceof Error ? cause.message : "No se pudo cargar el estado de comisiones.");
      }
    } finally {
      if (version === partnerRequestVersion.current) setLoading(false);
    }
  }, [partnerId, request]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (canManagePartners) void loadAccounts("", 0, false); }, [canManagePartners, loadAccounts]);

  const eligible = payload.eligibleOrders.items;
  const selected = useMemo(
    () => eligible.filter(order => selectedIds.includes(order.id)),
    [eligible, selectedIds]
  );
  const summary = summarizeCommissionSelection(selected);
  const partner = payload.partners.items.find(item => item.id === partnerId);

  async function loadMore(section: Section) {
    if (loadingSection || !payload[section === "partners" ? "partners" : section === "orders" ? "eligibleOrders" : "settlements"].hasMore) return;
    const partnerVersion = partnerRequestVersion.current;
    setLoadingSection(section);
    setError("");
    try {
      const params = new URLSearchParams({ section });
      if (section === "partners") params.set("partnerOffset", String(payload.partners.nextOffset));
      if (section === "orders") {
        params.set("partnerId", partnerId);
        params.set("orderOffset", String(payload.eligibleOrders.nextOffset));
      }
      if (section === "settlements") params.set("settlementOffset", String(payload.settlements.nextOffset));
      const data = await request(params);
      if (section === "orders" && partnerVersion !== partnerRequestVersion.current) return;
      if (section === "partners") setPayload(current => ({
        ...current, partners: {
          ...data.partners,
          items: appendUnique(current.partners.items, data.partners.items)
        }
      }));
      if (section === "orders") setPayload(current => ({
        ...current, eligibleOrders: {
          ...data.eligibleOrders,
          items: appendUnique(current.eligibleOrders.items, data.eligibleOrders.items)
        }
      }));
      if (section === "settlements") setPayload(current => ({
        ...current, settlements: {
          ...data.settlements,
          items: appendUnique(current.settlements.items, data.settlements.items)
        }
      }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo cargar la página siguiente.");
    } finally {
      setLoadingSection("");
    }
  }

  async function selectPartner(nextPartnerId: string) {
    const version = ++partnerRequestVersion.current;
    setPartnerId(nextPartnerId);
    setSelectedIds([]);
    setError("");
    setPayload(current => ({ ...current, eligibleOrders: emptyPage<EligibleOrder>() }));
    try {
      const params = new URLSearchParams({ section: "orders", partnerId: nextPartnerId });
      const data = await request(params);
      if (version === partnerRequestVersion.current) {
        setPayload(current => ({ ...current, eligibleOrders: data.eligibleOrders }));
      }
    } catch (cause) {
      if (version === partnerRequestVersion.current) {
        setError(cause instanceof Error ? cause.message : "No se pudieron consultar las comisiones del aliado.");
      }
    }
  }

  function toggleOrder(id: string, checked: boolean) {
    setSelectedIds(current => checked
      ? (current.includes(id) || current.length >= 200 ? current : [...current, id])
      : current.filter(value => value !== id));
  }

  async function submit() {
    if (!partnerId || !selected.length || reference.trim().length < 3 || selected.length > 200) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/commissions", {
        method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
        body: JSON.stringify({
          partnerId, orderIds: selected.map(order => order.id),
          reference: reference.trim(), notes: notes.trim() || undefined
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "No se pudo registrar la liquidación.");
      setNotice(`Liquidación registrada: ${money(Number(result.settlement.total_ars))} · ${result.settlement.item_count} órdenes.`);
      setSelectedIds([]); setReference(""); setNotes("");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo registrar la liquidación.");
    } finally { setBusy(false); }
  }

  return <section className="mt-6 space-y-5">
    {canManagePartners && <article className="rounded-2xl border border-slate/10 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-display text-2xl font-semibold">Administrar relaciones comerciales</h2><p className="mt-2 max-w-3xl text-sm leading-6 text-slate/60">Vinculá usuarios existentes como aliados, actualizá su código y comisión o suspendé/reactivá la relación. Esto no cambia el tipo de cuenta ni concede permisos administrativos. La nueva comisión se aplica a futuras órdenes; las anteriores conservan su porcentaje original.</p></div><button type="button" onClick={() => void loadAccounts(accountsAppliedQuery, 0, false)} disabled={accountsLoading || accountSaving} className="rounded-full border border-slate/20 px-4 py-2 text-sm font-semibold disabled:opacity-50">{accountsLoading ? "Actualizando…" : "Actualizar usuarios"}</button></div>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row"><input value={accountsQuery} onChange={event => setAccountsQuery(event.target.value)} onKeyDown={event => { if (event.key === "Enter") searchAccounts(); }} maxLength={120} placeholder="Buscar usuario por nombre, correo o UUID" aria-label="Buscar usuario para administrar su relación comercial" className="min-w-0 flex-1 rounded-xl border border-slate/15 px-3 py-2 text-sm" /><button type="button" onClick={searchAccounts} disabled={accountsLoading || accountSaving} className="min-h-10 rounded-xl bg-[#17232B] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{accountsLoading ? "Buscando…" : "Buscar usuarios"}</button></div>
      {accountsError && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">{accountsError}</p>}{accountNotice && <p role="status" className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{accountNotice}</p>}
      <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm"><thead><tr className="border-b border-slate/10 text-xs text-slate/55"><th className="p-3">Usuario</th><th className="p-3">Relación</th><th className="p-3">Código</th><th className="p-3">Comisión</th><th className="p-3">Acción</th></tr></thead><tbody>{accounts.map(account => <tr key={account.id} className="border-b border-slate/5"><td className="p-3"><p className="font-semibold">{account.full_name || "Usuario"}</p><p className="text-xs text-slate/55">{account.email || account.id}</p></td><td className="p-3">{!account.partnerAccount ? "Sin relación" : account.partnerAccount.active ? "Activa" : "Suspendida"}</td><td className="p-3">{account.partnerAccount?.partner_code ?? "—"}</td><td className="p-3">{account.partnerAccount ? `${(Number(account.partnerAccount.commission_rate) * 100).toLocaleString("es-AR")}%` : "—"}</td><td className="p-3"><button type="button" onClick={() => selectAccount(account)} className="rounded-full border border-slate/20 px-3 py-2 text-xs font-semibold">{selectedAccountId === account.id ? "Seleccionado" : account.partnerAccount ? "Editar" : "Vincular"}</button></td></tr>)}</tbody></table>{!accounts.length && <p className="py-5 text-sm text-slate/55">{accountsLoading ? "Consultando usuarios…" : "No hay usuarios para este criterio."}</p>}</div>
      {accountsHasMore && <button type="button" onClick={loadMoreAccounts} disabled={accountsLoading || accountSaving} className="mt-3 rounded-full border border-slate/20 px-4 py-2 text-xs font-semibold disabled:opacity-50">{accountsLoading ? "Cargando…" : "Cargar más usuarios"}</button>}
      {selectedAccountId && <div className="mt-5 rounded-xl border border-amber-200 bg-[#FAF9F6] p-4"><h3 className="font-semibold">Configuración de la relación comercial</h3><p className="mt-1 text-xs text-slate/55">{accounts.find(item => item.id === selectedAccountId)?.full_name || accounts.find(item => item.id === selectedAccountId)?.email || selectedAccountId}</p><div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="block text-sm font-medium">Código de aliado<input value={partnerCode} onChange={event => setPartnerCode(event.target.value.toUpperCase())} maxLength={40} autoComplete="off" placeholder="MARMOLERIA_X" className="mt-2 w-full rounded-xl border border-slate/15 bg-white p-3" /></label><label className="block text-sm font-medium">Comisión (%)<input type="number" min="0" max="100" step="0.01" value={commissionPercent} onChange={event => setCommissionPercent(event.target.value)} className="mt-2 w-full rounded-xl border border-slate/15 bg-white p-3" /></label></div><label className="mt-4 flex items-center gap-3 text-sm font-medium"><input type="checkbox" checked={partnerActive} onChange={event => setPartnerActive(event.target.checked)} /> Relación comercial activa</label><div className="mt-4 flex flex-wrap gap-2"><button type="button" onClick={() => void savePartnerAccount()} disabled={accountSaving || accountsLoading} className="min-h-10 rounded-full bg-[#17232B] px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">{accountSaving ? "Guardando…" : "Guardar relación"}</button><button type="button" onClick={() => { setSelectedAccountId(""); setPartnerCode(""); setCommissionPercent("20"); setPartnerActive(true); setAccountNotice(""); setAccountsError(""); }} disabled={accountSaving} className="min-h-10 rounded-full border border-slate/20 px-5 py-2 text-sm font-semibold disabled:opacity-50">Cancelar selección</button></div></div>}
    </article>}
    <article className="rounded-2xl border border-slate/10 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="font-display text-2xl font-semibold">Liquidación de comisiones B2B</h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate/60">Registrá una transferencia o pago al aliado que ya se realizó por fuera de InMemori. Esta operación crea el comprobante interno y marca las órdenes como liquidadas; no transfiere dinero.</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={busy || loading || Boolean(loadingSection)} className="rounded-full border border-slate/20 px-4 py-2 text-sm font-semibold disabled:opacity-50">
          {loading ? "Actualizando…" : "Actualizar"}
        </button>
      </div>
      {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {notice && <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <label className="block text-sm font-medium">Aliado
          <select value={partnerId} onChange={event => void selectPartner(event.target.value)} disabled={loading || busy || Boolean(loadingSection) || !payload.partners.items.length} className="mt-2 w-full rounded-xl border border-slate/15 bg-white p-3">
            {payload.partners.items.map(item => <option key={item.id} value={item.id}>{item.full_name || item.email || item.partner_code} · {item.partner_code} · {item.active ? "Activa" : "Suspendida"}</option>)}
          </select>
        </label>
        <div className="rounded-xl bg-alabaster p-3 text-sm">
          <p className="text-slate/55">Comisiones elegibles en este historial</p>
          <p className="mt-1 text-xl font-semibold">{eligible.length} órdenes cargadas · {money(eligible.reduce((sum, order) => sum + Number(order.commission_ars), 0))}</p>
          <p className="mt-1 text-xs text-slate/50">La selección puede abarcar varias páginas; cada orden se valida nuevamente al registrar.</p>
        </div>
      </div>
      {payload.partners.hasMore && <button type="button" onClick={() => void loadMore("partners")} disabled={Boolean(loadingSection) || busy} className="mt-3 rounded-full border border-slate/20 px-4 py-2 text-xs font-semibold disabled:opacity-50">{loadingSection === "partners" ? "Cargando aliados…" : "Cargar más aliados"}</button>}
      <div className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead><tr className="border-b border-slate/10 text-xs text-slate/55"><th className="p-3">Incluir</th><th className="p-3">Orden / pago</th><th className="p-3">Plan</th><th className="p-3">Venta</th><th className="p-3">Comisión</th></tr></thead>
          <tbody>{eligible.map(order => <tr key={order.id} className="border-b border-slate/5">
            <td className="p-3"><input aria-label={`Incluir orden ${order.id}`} type="checkbox" checked={selectedIds.includes(order.id)} onChange={event => toggleOrder(order.id, event.target.checked)} disabled={busy || (!selectedIds.includes(order.id) && selectedIds.length >= 200)} /></td>
            <td className="p-3"><p className="font-medium">{order.id.slice(0, 8)}</p><p className="text-xs text-slate/50">Pago {date(order.paid_at)}</p></td>
            <td className="p-3">{order.plans?.name ?? "Plan"}</td>
            <td className="p-3">{money(Number(order.amount_ars))}</td>
            <td className="p-3 font-semibold">{money(Number(order.commission_ars))}</td>
          </tr>)}</tbody>
        </table>
        {!eligible.length && <p className="py-6 text-sm text-slate/55">{partner ? "Este aliado no tiene comisiones pendientes de liquidación." : "No hay aliados disponibles."}</p>}
      </div>
      {payload.eligibleOrders.hasMore && <button type="button" onClick={() => void loadMore("orders")} disabled={Boolean(loadingSection) || busy} className="mt-3 rounded-full border border-slate/20 px-4 py-2 text-sm font-semibold disabled:opacity-50">{loadingSection === "orders" ? "Cargando comisiones…" : "Cargar más comisiones"}</button>}
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <label className="block text-sm font-medium">Referencia del comprobante
          <input value={reference} onChange={event => setReference(event.target.value)} maxLength={120} placeholder="Transferencia / comprobante / operación" className="mt-2 w-full rounded-xl border border-slate/15 p-3" />
        </label>
        <label className="block text-sm font-medium">Nota interna (opcional)
          <input value={notes} onChange={event => setNotes(event.target.value)} maxLength={500} placeholder="Detalle de conciliación" className="mt-2 w-full rounded-xl border border-slate/15 p-3" />
        </label>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate/10 pt-4">
        <div><p className="text-sm text-slate/55">Selección: {summary.orderCount} órdenes · {money(summary.salesArs)} en ventas</p><p className="text-xl font-semibold">A liquidar: {money(summary.totalArs)}</p></div>
        <button type="button" onClick={() => void submit()} disabled={busy || !partnerId || !selected.length || selected.length > 200 || reference.trim().length < 3} className="rounded-full bg-slate px-5 py-3 text-sm font-semibold text-white disabled:opacity-40">{busy ? "Registrando…" : "Registrar liquidación realizada"}</button>
      </div>
      <p className="mt-3 text-xs leading-5 text-slate/50">Solo se ofrecen órdenes con pago Mercado Pago aprobado y comisión positiva. Cada orden puede liquidarse una sola vez. El registro queda inmutable y auditado.</p>
    </article>

    <article className="rounded-2xl border border-slate/10 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-semibold">Liquidaciones registradas</h2>
        <p className="text-xs text-slate/50">{payload.settlements.items.length} comprobantes cargados</p>
      </div>
      <div className="mt-4 divide-y divide-slate/10">
        {payload.settlements.items.map(item => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div><p className="font-semibold">{item.partner_name}</p><p className="text-xs text-slate/55">{item.reference} · {item.item_count} órdenes · {date(item.created_at)}</p></div>
          <p className="font-semibold tabular-nums">{money(Number(item.total_ars))}</p>
        </div>)}
        {!payload.settlements.items.length && <p className="py-5 text-sm text-slate/55">{loading ? "Cargando liquidaciones…" : "Todavía no hay liquidaciones registradas."}</p>}
      </div>
      {payload.settlements.hasMore && <button type="button" onClick={() => void loadMore("settlements")} disabled={Boolean(loadingSection) || busy} className="mt-4 rounded-full border border-slate/20 px-4 py-2 text-sm font-semibold disabled:opacity-50">{loadingSection === "settlements" ? "Cargando liquidaciones…" : "Cargar más liquidaciones"}</button>}
    </article>
    <PartnerCommissionExceptionInbox />
  </section>;
}
