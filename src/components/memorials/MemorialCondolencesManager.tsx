"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Message = {
  id: string; author_name: string; message: string;
  moderation_status: "pending" | "approved" | "rejected";
  candle_lit: boolean; created_at: string;
};
type Payload = {
  messages: Message[]; showCondolences: boolean; published: boolean;
  hasMore: boolean; nextOffset: number | null;
};

export default function MemorialCondolencesManager({ memorialId, published }: { memorialId: string; published: boolean }) {
  const [data,setData] = useState<Payload | null>(null);
  const [loadedMemorialId,setLoadedMemorialId] = useState<string | null>(null);
  const [loading,setLoading] = useState(true);
  const [loadingMore,setLoadingMore] = useState(false);
  const [loadMoreError,setLoadMoreError] = useState("");
  const [busy,setBusy] = useState<string | null>(null);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const requestVersion = useRef(0);
  const activeMemorialId = useRef<string | null>(null);

  const refresh = useCallback(async (): Promise<boolean> => {
    if (activeMemorialId.current !== memorialId) return false;
    const requestedMemorialId = memorialId;
    const version = ++requestVersion.current;
    setLoading(true);
    setLoadingMore(false);
    setLoadMoreError("");
    setError("");
    try {
      const response = await fetch("/api/memorials/" + requestedMemorialId + "/condolences?offset=0",{cache:"no-store"});
      const body = await response.json();
      if (version !== requestVersion.current || activeMemorialId.current !== requestedMemorialId) return false;
      if (!response.ok) throw new Error(body.error || "No se pudieron cargar los mensajes.");
      if (!body || !Array.isArray(body.messages) || typeof body.hasMore !== "boolean" ||
          !(body.nextOffset === null || (Number.isSafeInteger(body.nextOffset) && body.nextOffset >= 0))) {
        throw new Error("La respuesta de mensajes no es válida.");
      }
      setData(body as Payload);
      setLoadedMemorialId(requestedMemorialId);
      return true;
    } catch (e) {
      if (version === requestVersion.current && activeMemorialId.current === requestedMemorialId) {
        setError(e instanceof Error ? e.message : "No se pudieron cargar los mensajes.");
      }
      return false;
    } finally {
      if (version === requestVersion.current && activeMemorialId.current === requestedMemorialId) setLoading(false);
    }
  },[memorialId]);

  useEffect(() => {
    activeMemorialId.current = memorialId;
    requestVersion.current += 1;
    setData(null);
    setLoadedMemorialId(null);
    setLoading(true);
    setLoadingMore(false);
    setLoadMoreError("");
    setBusy(null);
    setError("");
    setNotice("");
    void refresh();
    return () => {
      requestVersion.current += 1;
      if (activeMemorialId.current === memorialId) activeMemorialId.current = null;
    };
  },[refresh,memorialId]);

  async function loadMore() {
    if (!data?.hasMore || data.nextOffset === null || loadingMore || loading || busy) return;
    const requestedMemorialId = memorialId;
    const offset = data.nextOffset;
    const version = requestVersion.current;
    setLoadingMore(true);
    setLoadMoreError("");
    try {
      const response = await fetch("/api/memorials/" + requestedMemorialId + "/condolences?offset=" + offset,{cache:"no-store"});
      const body = await response.json();
      if (version !== requestVersion.current || activeMemorialId.current !== requestedMemorialId) return;
      if (!response.ok) throw new Error(body.error || "No se pudieron cargar más mensajes.");
      if (!body || !Array.isArray(body.messages) || typeof body.hasMore !== "boolean" ||
          !(body.nextOffset === null || (Number.isSafeInteger(body.nextOffset) && body.nextOffset > offset))) {
        throw new Error("La página de mensajes no es válida.");
      }
      setData(current => {
        if (!current || loadedMemorialId !== requestedMemorialId) return current;
        const seen = new Set(current.messages.map(item => item.id));
        const appended = (body.messages as Message[]).filter(item => !seen.has(item.id));
        return {...current,messages:[...current.messages,...appended],hasMore:body.hasMore,nextOffset:body.nextOffset};
      });
    } catch (e) {
      if (version === requestVersion.current && activeMemorialId.current === requestedMemorialId) {
        setLoadMoreError(e instanceof Error ? e.message : "No se pudieron cargar más mensajes.");
      }
    } finally {
      if (version === requestVersion.current && activeMemorialId.current === requestedMemorialId) setLoadingMore(false);
    }
  }

  async function act(key:string,method:"PATCH"|"DELETE",body:Record<string,unknown>) {
    const requestedMemorialId = memorialId;
    requestVersion.current += 1;
    setBusy(key);setError("");setNotice("");setLoadMoreError("");
    try {
      const response=await fetch("/api/memorials/" + requestedMemorialId + "/condolences",{
        method,headers:{"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store"
      });
      const result=await response.json();
      if(activeMemorialId.current!==requestedMemorialId)return;
      if(!response.ok)throw new Error(result.error || "No se pudo completar la acción.");
      setNotice("Cambios guardados.");
      const refreshed = await refresh();
      if (!refreshed && activeMemorialId.current===requestedMemorialId) {
        setError("La acción se guardó, pero no se pudo actualizar la lista. Podés reintentar la lectura.");
      }
    } catch(e) {
      if(activeMemorialId.current===requestedMemorialId)setError(e instanceof Error?e.message:"No se pudo completar la acción.");
    } finally {
      if(activeMemorialId.current===requestedMemorialId)setBusy(null);
    }
  }

  const visibleData = loadedMemorialId === memorialId ? data : null;
  if (!visibleData) return <section className="mt-4 rounded-xl border border-amber-200 bg-white p-4" aria-labelledby={"condolences-" + memorialId}>
    <h4 id={"condolences-" + memorialId} className="font-semibold">Libro de condolencias</h4>
    {loading ? <p className="mt-3 text-sm text-slate-500">Cargando mensajes…</p> : <>
      <p role="alert" className="mt-3 text-sm text-red-700">{error || "No se pudieron recuperar los mensajes. No se muestra un estado vacío hasta completar la lectura."}</p>
      <button type="button" onClick={() => void refresh()} className="mt-3 rounded-full border border-slate-300 px-4 py-2 text-sm font-semibold">Reintentar lectura</button>
    </>}
  </section>;

  const pending=visibleData.messages.filter(item=>item.moderation_status==="pending");
  const approved=visibleData.messages.filter(item=>item.moderation_status==="approved");
  const rejected=visibleData.messages.filter(item=>item.moderation_status==="rejected");

  return <section className="mt-4 rounded-xl border border-amber-200 bg-amber-50/40 p-4" aria-labelledby={"condolences-" + memorialId}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h4 id={"condolences-" + memorialId} className="font-semibold">Libro de condolencias</h4>
        <p className="mt-1 text-xs text-slate-600">Los mensajes nuevos siempre requieren tu aprobación.</p></div>
      <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-700">{pending.length} pendientes en los mensajes cargados</span>
    </div>
    <label className="mt-4 flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-3 text-sm">
      <input type="checkbox" className="mt-1 h-4 w-4 accent-amber-700" checked={visibleData.showCondolences}
        disabled={!visibleData.published || !published || busy==="consent"} onChange={event=>void act("consent","PATCH",{action:"consent",enabled:event.target.checked})}/>
      <span><strong>Habilitar el libro público</strong><span className="mt-1 block text-xs text-slate-600">Autoriza recibir mensajes y mostrar solamente los que apruebes. Podés retirar este consentimiento cuando quieras.</span>
      {!published && <span className="mt-1 block text-xs text-amber-800">Publicá primero el homenaje.</span>}</span>
    </label>
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    {notice && <p role="status" className="mt-3 text-sm text-emerald-700">{notice}</p>}
    {loading && <p className="mt-3 text-xs text-slate-500">Actualizando mensajes…</p>}
    {visibleData.messages.length===0
      ? <p className="mt-4 text-sm text-slate-500">Todavía no hay mensajes.</p>
      : <div className="mt-4 space-y-3">
        {pending.length>0 && <h5 className="text-xs font-bold uppercase tracking-wide text-amber-900">Requieren moderación</h5>}
        {visibleData.messages.map(item=><article key={item.id} className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-slate-900">{item.author_name}</p>
            <span className="text-xs text-slate-500">{item.moderation_status==="pending"?"Pendiente":item.moderation_status==="approved"?"Publicado":"Rechazado"}</span>
          </div>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{item.message}</p>
          {item.candle_lit && <p className="mt-2 text-xs text-amber-800">🕯️ Incluye una vela virtual.</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {item.moderation_status!=="approved" && <button type="button" disabled={busy===item.id || loadingMore} onClick={()=>void act(item.id,"PATCH",{action:"approve",condolenceId:item.id})} className="rounded-full bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Aprobar</button>}
            {item.moderation_status!=="rejected" && <button type="button" disabled={busy===item.id || loadingMore} onClick={()=>void act(item.id,"PATCH",{action:"reject",condolenceId:item.id})} className="rounded-full border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-50">Rechazar</button>}
            <button type="button" disabled={busy===item.id || loadingMore} onClick={()=>{if(window.confirm("¿Eliminar definitivamente este mensaje?"))void act(item.id,"DELETE",{condolenceId:item.id});}} className="rounded-full border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 disabled:opacity-50">Eliminar</button>
          </div>
        </article>)}
        {approved.length>0 && <p className="text-xs text-slate-500">{approved.length} publicados · {rejected.length} rechazados en los mensajes cargados.</p>}
      </div>}
    {loadMoreError && <p role="alert" className="mt-3 text-sm text-red-700">{loadMoreError}</p>}
    {visibleData.hasMore && <button type="button" onClick={()=>void loadMore()} disabled={loadingMore || loading || Boolean(busy)}
      className="mt-4 rounded-full border border-amber-300 bg-white px-4 py-2 text-sm font-semibold text-amber-900 disabled:opacity-50">
      {loadingMore?"Cargando…":loadMoreError?"Reintentar carga":"Cargar más mensajes"}
    </button>}
    <p className="mt-2 text-xs text-slate-500">Mostrando {visibleData.messages.length} mensajes{visibleData.hasMore?" · hay más mensajes por consultar":""}.</p>
  </section>;
}
