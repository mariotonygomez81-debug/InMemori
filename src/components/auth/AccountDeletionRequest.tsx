"use client";

import { useCallback, useEffect, useState } from "react";

type RequestState = { id: string; status: string; consent_version: string; requested_at: string; updated_at: string; completed_at: string | null; canWithdraw: boolean };
type RequestEvent = { event_type: string; details: Record<string,unknown>; created_at: string };
const labels: Record<string,string> = {
  requested: "Solicitud recibida", reviewing: "En revisión", on_hold: "Retención pendiente de revisión",
  approved: "Aprobada para tratamiento", processing: "Tratamiento en curso",
  verification_failed: "Verificación pendiente de corrección", completed: "Tratamiento verificado",
  withdrawn: "Solicitud cancelada"
};
const formatTimestamp = (value: string | null | undefined): string | null => {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeStyle: "short" }).format(parsed);
};

export function AccountDeletionRequest({ email }: { email: string }) {
  const [request, setRequest] = useState<RequestState | null>(null);
  const [events, setEvents] = useState<RequestEvent[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoadFailed(false);
    try {
      const response = await fetch("/api/account/deletion", { cache: "no-store", credentials: "same-origin" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo consultar la solicitud.");
      setRequest(data.request ?? null);
      setEvents(data.events ?? []);
    } catch (cause) {
      setLoadFailed(true);
      setError(cause instanceof Error ? cause.message : "No se pudo consultar la solicitud.");
    } finally { setLoaded(true); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  async function submit(action: "request" | "withdraw") {
    setBusy(true); setError(""); setMessage("");
    try {
      const body = action === "request"
        ? { action, consent, confirmEmail }
        : { action, requestId: request?.id };
      const response = await fetch("/api/account/deletion", {
        method: "POST", cache: "no-store", credentials: "same-origin",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo actualizar la solicitud.");
      setConfirmEmail(""); setConsent(false);
      setMessage(action === "request"
        ? "Registramos tu solicitud. Esto no significa que tu cuenta o tus datos ya hayan sido eliminados."
        : "La solicitud fue cancelada antes de iniciar el tratamiento.");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo actualizar la solicitud.");
    } finally { setBusy(false); }
  }

  const requestedAt = formatTimestamp(request?.requested_at);

  return <section className="mt-6 rounded-2xl border border-amber-900/15 bg-[#FBF7EF] p-4 sm:p-5" aria-labelledby="account-deletion-title">
    <div className="max-w-3xl">
      <p className="text-[10px] font-bold uppercase tracking-[.18em] text-amber-800">Privacidad y control de tus datos</p>
      <h3 id="account-deletion-title" className="mt-1 font-display text-xl font-semibold text-[#17232B]">Solicitar eliminación de cuenta</h3>
      <p className="mt-2 text-sm leading-6 text-slate-700">La solicitud inicia una revisión, no un borrado inmediato. Antes de tratar los datos se revisan pedidos, obligaciones legales u operativas, archivos y evidencias que deban conservarse. No se fija un plazo legal automático.</p>
      <p className="mt-2 text-xs leading-5 text-slate-600">Podés descargar primero tu copia de datos. Los journals de transferencias y las evidencias de auditoría se preservan sin mantener datos personales innecesarios. La cuenta solo se considera eliminada después de tratar y verificar las categorías aplicables.</p>
    </div>
    {!loaded ? <p className="mt-4 text-sm text-slate-500">Consultando el estado…</p> : loadFailed ? <div className="mt-4 rounded-xl border border-amber-200 bg-white p-4"><p className="text-sm text-slate-700">No pudimos verificar si ya existe una solicitud. Para evitar duplicados, primero volvé a consultar el estado antes de enviar otra.</p><button type="button" onClick={() => void refresh()} className="mt-3 min-h-10 rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700">Volver a consultar</button></div> : request && !["withdrawn","completed"].includes(request.status) ? <div className="mt-4 rounded-xl border border-[#17232B]/10 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold text-[#17232B]">{labels[request.status] ?? "Estado en revisión"}</p><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">{request.status}</span></div>
      <p className="mt-2 text-xs text-slate-500">Solicitud registrada: {requestedAt
        ? <time dateTime={request.requested_at}>{requestedAt}</time>
        : "Fecha no disponible"}</p>
      {events.length > 0 && <div className="mt-3 border-t border-slate-100 pt-3"><p className="text-xs font-bold uppercase tracking-wider text-slate-500">Historial de la solicitud</p><ol className="mt-2 space-y-2">{events.map((event,index) => {
        const eventAt = formatTimestamp(event.created_at);
        return <li key={event.event_type + event.created_at + index} className="flex flex-wrap justify-between gap-2 text-xs text-slate-600"><span>{event.event_type.replace(/_/g," ")}</span>{eventAt
          ? <time dateTime={event.created_at}>{eventAt}</time>
          : <span>Fecha no disponible</span>}</li>;
      })}</ol></div>}
      {request.status === "approved" && <p className="mt-3 text-sm text-amber-900">{request.canWithdraw
        ? "La solicitud fue aprobada, pero el tratamiento todavía no comenzó. Podés cancelar y retirar tu consentimiento hasta que el worker inicie el procesamiento."
        : "La solicitud fue aprobada y el tratamiento ya tomó estado durable. La aprobación por sí sola no confirma que los datos hayan sido eliminados."}</p>}
      {request.status === "on_hold" && !request.canWithdraw && <p className="mt-3 text-sm text-amber-900">La retención detuvo el avance, pero el tratamiento ya había comenzado. La solicitud no puede cancelarse desde esta pantalla.</p>}
      {request.status === "completed" && <p className="mt-3 text-sm text-emerald-800">El sistema registró la finalización tras superar las verificaciones requeridas.</p>}
      {request.canWithdraw && <button type="button" disabled={busy} onClick={() => void submit("withdraw")} className="mt-4 min-h-11 rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50">{busy ? "Procesando…" : "Cancelar solicitud"}</button>}
    </div> : <div className="mt-4 space-y-3 rounded-xl border border-[#17232B]/10 bg-white p-4">
      <label className="block text-sm font-medium text-[#17232B]">Confirmá tu correo electrónico
        <input type="email" autoComplete="email" value={confirmEmail} onChange={event => setConfirmEmail(event.target.value)} placeholder={email} className="mt-1 min-h-11 w-full rounded-xl border border-slate-200 px-3 py-2" />
      </label>
      <label className="flex items-start gap-3 text-sm leading-5 text-slate-700">
        <input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} className="mt-1 size-4 accent-[#17232B]" />
        <span>Solicito expresamente que InMemori revise y tramite la eliminación de mi cuenta y los datos que no deban conservarse. Comprendo que puede haber retenciones legales u operativas y que esta solicitud no equivale a una eliminación ya realizada.</span>
      </label>
      <button type="button" disabled={busy || !consent || confirmEmail.trim().toLowerCase() !== email.toLowerCase()} onClick={() => void submit("request")} className="min-h-11 rounded-xl bg-[#17232B] px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-45">{busy ? "Registrando…" : "Enviar solicitud de eliminación"}</button>
    </div>}
    {message && <p className="mt-3 text-sm text-emerald-800" role="status">{message}</p>}
    {error && <p className="mt-3 text-sm text-red-700" role="alert">{error}</p>}
  </section>;
}
