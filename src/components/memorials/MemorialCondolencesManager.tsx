"use client";

import { useCallback, useEffect, useState } from "react";

type Message = {
  id: string; author_name: string; message: string;
  moderation_status: "pending" | "approved" | "rejected";
  candle_lit: boolean; created_at: string;
};
type Payload = { messages: Message[]; showCondolences: boolean; published: boolean };

export default function MemorialCondolencesManager({ memorialId, published }: { memorialId: string; published: boolean }) {
  const [data,setData] = useState<Payload | null>(null);
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState<string | null>(null);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    setData(null);
    try {
      const response = await fetch(`/api/memorials/${memorialId}/condolences`,{cache:"no-store"});
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "No se pudieron cargar los mensajes.");
      setData(body);
    } catch (e) {
      setData(null);
      setError(e instanceof Error ? e.message : "No se pudieron cargar los mensajes.");
    }
    finally { setLoading(false); }
  },[memorialId]);

  useEffect(() => { void refresh(); },[refresh]);

  async function act(key:string,method:"PATCH"|"DELETE",body:Record<string,unknown>) {
    setBusy(key);setError("");setNotice("");
    try {
      const response=await fetch(`/api/memorials/${memorialId}/condolences`,{
        method,headers:{"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store"
      });
      const result=await response.json();
      if(!response.ok)throw new Error(result.error || "No se pudo completar la acción.");
      setNotice("Cambios guardados.");
      await refresh();
    } catch(e) {setError(e instanceof Error?e.message:"No se pudo completar la acción.");}
    finally {setBusy(null);}
  }

  if (!data) return <section className="mt-4 rounded-xl border border-amber-200 bg-white p-4" aria-labelledby={`condolences-${memorialId}`}>
    <h4 id={`condolences-${memorialId}`} className="font-semibold">Libro de condolencias</h4>
    {loading ? <p className="mt-3 text-sm text-slate-500">Cargando mensajes…</p> : <>
      <p role="alert" className="mt-3 text-sm text-red-700">{error || "No se pudieron recuperar los mensajes. No se muestra un estado vacío hasta completar la lectura."}</p>
      <button type="button" onClick={() => void refresh()} className="mt-3 rounded-full border border-slate-300 px-4 py-2 text-sm font-semibold">Reintentar lectura</button>
    </>}
  </section>;

  const pending=data.messages.filter(item=>item.moderation_status==="pending");
  const approved=data.messages.filter(item=>item.moderation_status==="approved");
  const rejected=data.messages.filter(item=>item.moderation_status==="rejected");

  return <section className="mt-4 rounded-xl border border-amber-200 bg-amber-50/40 p-4" aria-labelledby={`condolences-${memorialId}`}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h4 id={`condolences-${memorialId}`} className="font-semibold">Libro de condolencias</h4>
        <p className="mt-1 text-xs text-slate-600">Los mensajes nuevos siempre requieren tu aprobación.</p></div>
      <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-700">{pending.length} pendientes</span>
    </div>
    <label className="mt-4 flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-3 text-sm">
      <input type="checkbox" className="mt-1 h-4 w-4 accent-amber-700" checked={data.showCondolences}
        disabled={!data.published || !published || busy==="consent"} onChange={event=>void act("consent","PATCH",{action:"consent",enabled:event.target.checked})}/>
      <span><strong>Habilitar el libro público</strong><span className="mt-1 block text-xs text-slate-600">Autoriza recibir mensajes y mostrar solamente los que apruebes. Podés retirar este consentimiento cuando quieras.</span>
      {!published && <span className="mt-1 block text-xs text-amber-800">Publicá primero el homenaje.</span>}</span>
    </label>
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    {notice && <p role="status" className="mt-3 text-sm text-emerald-700">{notice}</p>}
    {loading ? <p className="mt-4 text-sm text-slate-500">Cargando mensajes…</p> : data.messages.length===0
      ? <p className="mt-4 text-sm text-slate-500">Todavía no hay mensajes.</p>
      : <div className="mt-4 space-y-3">
        {pending.length>0 && <h5 className="text-xs font-bold uppercase tracking-wide text-amber-900">Requieren moderación</h5>}
        {data.messages.map(item=><article key={item.id} className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-slate-900">{item.author_name}</p>
            <span className="text-xs text-slate-500">{item.moderation_status==="pending"?"Pendiente":item.moderation_status==="approved"?"Publicado":"Rechazado"}</span>
          </div>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{item.message}</p>
          {item.candle_lit && <p className="mt-2 text-xs text-amber-800">🕯️ Incluye una vela virtual.</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {item.moderation_status!=="approved" && <button type="button" disabled={busy===item.id} onClick={()=>void act(item.id,"PATCH",{action:"approve",condolenceId:item.id})} className="rounded-full bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Aprobar</button>}
            {item.moderation_status!=="rejected" && <button type="button" disabled={busy===item.id} onClick={()=>void act(item.id,"PATCH",{action:"reject",condolenceId:item.id})} className="rounded-full border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-50">Rechazar</button>}
            <button type="button" disabled={busy===item.id} onClick={()=>{if(window.confirm("¿Eliminar definitivamente este mensaje?"))void act(item.id,"DELETE",{condolenceId:item.id});}} className="rounded-full border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 disabled:opacity-50">Eliminar</button>
          </div>
        </article>)}
        {approved.length>0 && <p className="text-xs text-slate-500">{approved.length} publicados · {rejected.length} rechazados.</p>}
      </div>}
  </section>;
}
