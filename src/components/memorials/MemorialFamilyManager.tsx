"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type PublicLink = { id: string; slug: string; full_name: string; category: string; relationship: string };
type Incoming = { id: string; slug: string; full_name: string; category: string; relationship: string; created_at: string };
type State = { published: boolean; consentEnabled: boolean; familyLinks: PublicLink[]; incomingRequests: Incoming[]; outgoingRequests: Incoming[] };
const relationships = [
  ["parent","El otro homenaje es progenitor/a de este"],["child","El otro homenaje es hijo/a de este"],["spouse","El otro homenaje es cónyuge de este"],
  ["sibling","El otro homenaje es hermano/a de este"],["grandparent","El otro homenaje es abuelo/a de este"],["grandchild","El otro homenaje es nieto/a de este"],["other","Otro vínculo"]
] as const;
const labels: Record<string,string> = Object.fromEntries(relationships);

export default function MemorialFamilyManager({ memorialId }: { memorialId: string }) {
  const [state,setState] = useState<State | null>(null);
  const [targetSlug,setTargetSlug] = useState("");
  const [relationship,setRelationship] = useState<string>("sibling");
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const [error,setError] = useState("");
  const refreshVersion = useRef(0);
  const activeMemorialId = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    if (activeMemorialId.current !== memorialId) return;
    const requestVersion = ++refreshVersion.current;
    const requestedMemorialId = memorialId;
    setError("");
    try {
      const response = await fetch(`/api/memorials/${requestedMemorialId}/family`,{cache:"no-store"});
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo cargar el árbol familiar.");
      if (requestVersion !== refreshVersion.current || activeMemorialId.current !== requestedMemorialId) return;
      setState(data as State);
    } catch (e) {
      if (requestVersion !== refreshVersion.current || activeMemorialId.current !== requestedMemorialId) return;
      throw e;
    }
  },[memorialId]);
  useEffect(() => {
    activeMemorialId.current = memorialId;
    refreshVersion.current += 1;
    setState(null);
    setTargetSlug("");
    setRelationship("sibling");
    setBusy(false);
    setMessage("");
    setError("");
    void refresh().catch(e => {
      if (refreshVersion.current > 0) setError(e instanceof Error ? e.message : "No se pudo cargar el árbol familiar.");
    });
    return () => {
      refreshVersion.current += 1;
      if (activeMemorialId.current === memorialId) activeMemorialId.current = null;
    };
  },[refresh,memorialId]);

  async function act(url:string,method:string,body:unknown,success:string): Promise<boolean> {
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(url,{method,headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo completar la operación.");
      setMessage(success);
      try { await refresh(); }
      catch(e) { setError(e instanceof Error ? e.message : "La operación se confirmó, pero no se pudo actualizar la lectura."); }
      return true;
    } catch(e) {
      setError(e instanceof Error ? e.message : "No se pudo completar la operación.");
      return false;
    } finally { setBusy(false); }
  }

  if (!state) return <section className="mt-4 rounded-xl border border-slate-200 p-4 text-sm text-slate-500">
    {error ? <div className="space-y-3"><p role="alert" className="text-red-700">{error}</p><button type="button" onClick={() => refresh().catch(e => setError(e instanceof Error ? e.message : "No se pudo cargar el árbol familiar."))} className="rounded-full border border-slate-300 px-4 py-2 font-semibold text-slate-700">Reintentar lectura</button></div> : "Cargando administración familiar…"}
  </section>;
  return <section className="mt-4 rounded-xl border border-slate-200 bg-white p-4" aria-labelledby={`family-title-${memorialId}`}>
    <h4 id={`family-title-${memorialId}`} className="font-semibold">Árbol genealógico y vínculos familiares</h4>
    {!state.published ? <p className="mt-2 text-sm text-slate-600">Publicá primero este homenaje para administrar vínculos públicos.</p> : <>
      <label className="mt-3 flex items-start gap-3 text-sm leading-6">
        <input type="checkbox" className="mt-1" checked={state.consentEnabled} disabled={busy}
          onChange={e => {
            if (!e.target.checked && !window.confirm("Al retirar este consentimiento se ocultará el árbol y se revocarán todas las solicitudes y relaciones de este homenaje. ¿Continuar?")) return;
            void act(`/api/memorials/${memorialId}/family`,"PATCH",{action:"consent",enabled:e.target.checked},e.target.checked ? "Consentimiento familiar habilitado." : "Consentimiento retirado; los vínculos fueron revocados.");
          }} />
        <span><strong>Autorizo mostrar el árbol familiar de este homenaje.</strong><span className="block text-xs text-slate-500">Los vínculos solo serán visibles cuando ambos titulares hayan habilitado esta opción, ambos homenajes sigan publicados y la relación haya sido aprobada.</span></span>
      </label>
      {state.consentEnabled && <>
        <form className="mt-4 grid gap-2 sm:grid-cols-[1fr_1fr_auto]" onSubmit={async e => { e.preventDefault(); const confirmed = await act(`/api/memorials/${memorialId}/family`,"POST",{targetSlug:targetSlug.trim(),relationship},"Solicitud familiar enviada para aprobación."); if (confirmed) setTargetSlug(""); }}>
          <label className="text-xs text-slate-600">Slug del otro homenaje público
            <input value={targetSlug} onChange={e => setTargetSlug(e.target.value.toLowerCase())} maxLength={80} pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="ej. maria-gomez" required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
          <label className="text-xs text-slate-600">Relación del otro homenaje respecto de este
            <select value={relationship} onChange={e => setRelationship(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
              {relationships.map(([value,label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <button disabled={busy || !targetSlug.trim()} className="self-end rounded-full bg-[#0F172A] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-40">Solicitar vínculo</button>
        </form>
        <p className="mt-2 text-xs text-slate-500">La otra persona debe ser titular del homenaje de destino y aprobar la solicitud. Solo se aceptan slugs de perfiles actualmente publicados y con consentimiento familiar activo.</p>
      </>}
      {state.incomingRequests.length > 0 && <div className="mt-5 border-t border-slate-100 pt-4">
        <h5 className="text-sm font-semibold">Solicitudes recibidas</h5>
        <ul className="mt-2 space-y-2">{state.incomingRequests.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 p-3">
          <span className="text-sm"><strong>{item.full_name}</strong><span className="block text-xs text-slate-500">{labels[item.relationship] || "Vínculo familiar"} · /m/{item.slug}</span></span>
          <button type="button" disabled={busy || !state.consentEnabled} onClick={() => void act(`/api/memorials/${memorialId}/family`,"PATCH",{action:"approve",linkId:item.id},"Vínculo familiar aprobado.")} className="rounded-full border border-emerald-300 px-3 py-2 text-xs font-semibold text-emerald-800 disabled:opacity-40">Aprobar</button>
        </li>)}</ul>
      </div>}
      {state.outgoingRequests.length > 0 && <div className="mt-5 border-t border-slate-100 pt-4">
        <h5 className="text-sm font-semibold">Solicitudes enviadas pendientes</h5>
        <ul className="mt-2 space-y-2">{state.outgoingRequests.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 p-3">
          <span className="text-sm"><strong>{item.full_name}</strong><span className="block text-xs text-slate-500">{labels[item.relationship] || "Vínculo familiar"} · /m/{item.slug}</span></span>
          <button type="button" disabled={busy} onClick={() => void act(`/api/memorials/${memorialId}/family`,"DELETE",{linkId:item.id},"Solicitud retirada.")} className="text-xs font-semibold text-red-700 underline">Cancelar solicitud</button>
        </li>)}</ul>
      </div>}
      {state.familyLinks.length > 0 && <div className="mt-5 border-t border-slate-100 pt-4">
        <h5 className="text-sm font-semibold">Vínculos públicos aprobados</h5>
        <ul className="mt-2 space-y-2">{state.familyLinks.map(item => <li key={item.slug} className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <span><strong>{item.full_name}</strong><span className="block text-xs text-slate-500">{labels[item.relationship] || "Vínculo familiar"} · /m/{item.slug}</span></span>
          <button type="button" disabled={busy} onClick={() => {
            if (window.confirm("¿Retirar este vínculo familiar de ambos árboles públicos?")) void act(`/api/memorials/${memorialId}/family`,"DELETE",{linkId:item.id},"Vínculo retirado.");
          }} className="text-xs font-semibold text-red-700 underline">Retirar</button>
        </li>)}</ul>
      </div>}
    </>}
    {message && <p role="status" className="mt-3 text-sm text-emerald-800">{message}</p>}
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
  </section>;
}
