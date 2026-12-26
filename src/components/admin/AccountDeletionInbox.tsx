"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type RequestItem = { id:string; user_id:string; status:string; consent_version:string; requested_at:string; updated_at:string; completed_at:string|null };
type Hold = { id:string; request_id:string; category:string; basis:string; reason:string; review_at:string; hold_until:string|null; created_at:string; released_at:string|null; release_reason:string|null };
type EventItem = { id:string; request_id:string; actor_id:string|null; event_type:string; details:Record<string,unknown>; created_at:string };
type Verification = { id:string; request_id:string; check_code:string; result:string; evidence_sha256:string; checked_at:string };
type ProcessingRun = { id:string; request_id:string; status:string; manifest_item_count:number; started_at:string; updated_at:string; completed_at:string|null };
type WorkerStatus = { status:"ready"|"processing"|"disabled"|"degraded"|"unknown"; processAlive:boolean; heartbeatAgeSeconds:number|null; restartCount:number };
const statusLabel:Record<string,string>={requested:"Recibida",reviewing:"En revisión",on_hold:"En retención",approved:"Aprobada (no eliminada)",processing:"En tratamiento",verification_failed:"Verificación fallida",completed:"Verificada",withdrawn:"Cancelada"};
const categoryLabel:Record<string,string>={financial_records:"Registros financieros",paid_orders:"Pedidos pagados",support_records:"Soporte",public_content:"Contenido público",storage_reconciliation:"Archivos Storage",transfer_journal:"Journal de transferencias",legal_dispute:"Disputa legal",security_audit:"Auditoría de seguridad",other:"Otro"};
const basisLabel:Record<string,string>={statutory:"Legal",contractual:"Contractual",operational:"Operativa",dispute:"Disputa",security:"Seguridad",other:"Otra"};
const runLabel:Record<string,string>={inventorying:"Inventariando",manifest_ready:"Manifiesto sellado",storage_cleaned:"Storage reconciliado",data_treated:"Datos tratados",auth_removed:"Identidad Auth retirada",verified:"Verificaciones completas",completed:"Cierre completado",blocked:"Bloqueado por retención",failed:"Error recuperable"};

export function AccountDeletionInbox() {
  const [requests,setRequests]=useState<RequestItem[]>([]);
  const [holds,setHolds]=useState<Hold[]>([]);
  const [events,setEvents]=useState<EventItem[]>([]);
  const [verifications,setVerifications]=useState<Verification[]>([]);
  const [runs,setRuns]=useState<ProcessingRun[]>([]);
  const [worker,setWorker]=useState<WorkerStatus>({status:"unknown",processAlive:false,heartbeatAgeSeconds:null,restartCount:0});
  const [loading,setLoading]=useState(true);
  const [loadingMore,setLoadingMore]=useState(false);
  const [hasMore,setHasMore]=useState(false);
  const [nextOffset,setNextOffset]=useState(0);
  const [loadedCount,setLoadedCount]=useState(0);
  const requestId=useRef(0);
  const [busy,setBusy]=useState("");
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [holdDraft,setHoldDraft]=useState<{requestId:string;category:string;basis:string;reason:string;reviewAt:string;holdUntil:string}>({requestId:"",category:"paid_orders",basis:"statutory",reason:"",reviewAt:"",holdUntil:""});

  const refresh=useCallback(async()=>{
    const id=++requestId.current;
    setLoading(true);setLoadingMore(false);setError("");
    try{
      const response=await fetch("/api/admin/account-deletions?offset=0",{cache:"no-store"});
      const data=await response.json();
      if(id!==requestId.current)return;
      if(!response.ok)throw new Error(data.error||"No se pudo cargar la bandeja.");
      setRequests(data.requests??[]);setHolds(data.holds??[]);setEvents(data.events??[]);setVerifications(data.verifications??[]);setRuns(data.runs??[]);
      setHasMore(Boolean(data.hasMore));setNextOffset(Number(data.nextOffset??(data.requests??[]).length));setLoadedCount((data.requests??[]).length);
      setWorker(data.worker??{status:"unknown",processAlive:false,heartbeatAgeSeconds:null,restartCount:0});
    }catch(cause){if(id===requestId.current)setError(cause instanceof Error?cause.message:"No se pudo cargar la bandeja.");}
    finally{if(id===requestId.current)setLoading(false);}
  },[]);
  useEffect(()=>{void refresh();},[refresh]);

  async function loadMore(){
    if(loadingMore||!hasMore)return;
    const id=++requestId.current;
    setLoadingMore(true);setError("");
    try{
      const response=await fetch(`/api/admin/account-deletions?offset=${nextOffset}`,{cache:"no-store"});
      const data=await response.json();
      if(id!==requestId.current)return;
      if(!response.ok)throw new Error(data.error||"No se pudo cargar el historial de privacidad.");
      const merge=<T extends {id:string},>(current:T[],incoming:T[])=>{const known=new Set(current.map(item=>item.id));return [...current,...incoming.filter(item=>!known.has(item.id))];};
      const incomingRequests=(data.requests??[]) as RequestItem[];
      setRequests(current=>merge(current,incomingRequests));
      setHolds(current=>merge(current,(data.holds??[]) as Hold[]));
      setEvents(current=>merge(current,(data.events??[]) as EventItem[]));
      setVerifications(current=>merge(current,(data.verifications??[]) as Verification[]));
      setRuns(current=>merge(current,(data.runs??[]) as ProcessingRun[]));
      setHasMore(Boolean(data.hasMore));setNextOffset(Number(data.nextOffset??nextOffset+incomingRequests.length));
      setLoadedCount(current=>current+incomingRequests.length);
      setWorker(data.worker??{status:"unknown",processAlive:false,heartbeatAgeSeconds:null,restartCount:0});
    }catch(cause){if(id===requestId.current)setError(cause instanceof Error?cause.message:"No se pudo cargar el historial de privacidad.");}
    finally{if(id===requestId.current)setLoadingMore(false);}
  }


  async function mutate(key:string,body:Record<string,unknown>){
    setBusy(key);setError("");setNotice("");
    try{const response=await fetch("/api/admin/account-deletions",{method:"PATCH",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});const data=await response.json();if(!response.ok)throw new Error(data.error||"No se pudo actualizar.");setNotice("La revisión quedó registrada en el historial inmutable.");await refresh();}
    catch(cause){setError(cause instanceof Error?cause.message:"No se pudo actualizar.");}
    finally{setBusy("");}
  }

  return <section className="mt-6 rounded-2xl border border-[#17232B]/10 bg-[#FAF9F6] p-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#A66B4B]">Gobierno de datos</p><h2 className="mt-1 font-display text-2xl font-semibold">Solicitudes de eliminación</h2><p className="mt-1 text-sm text-slate-600">Solo alcance global. Revisá obligaciones y retenciones antes de aprobar el tratamiento.</p></div><button type="button" onClick={()=>void refresh()} disabled={loading} className="min-h-10 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold disabled:opacity-50">{loading?"Actualizando…":"Actualizar"}</button></div>

    <div aria-live="polite" className="mt-4 rounded-xl border border-[#17232B]/10 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><p className="text-xs font-bold uppercase tracking-wider text-slate-500">Supervisión operativa</p><h3 className="mt-1 text-sm font-semibold text-[#17232B]">Trabajador de privacidad</h3></div>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${worker.status==="ready"?"bg-emerald-50 text-emerald-800":worker.status==="processing"?"bg-sky-50 text-sky-800":worker.status==="disabled"?"bg-amber-50 text-amber-900":"bg-red-50 text-red-800"}`}>
          {worker.status==="ready"?"Disponible":worker.status==="processing"?"Procesando":worker.status==="disabled"?"Tratamiento deshabilitado":worker.status==="degraded"?"Degradado":"Estado desconocido"}
        </span>
      </div>
      <p className="mt-2 text-sm leading-6 text-slate-600">
        {worker.status==="ready"?"El proceso está activo y esperando solicitudes aprobadas.":worker.status==="processing"?"El proceso informa un tratamiento en curso.":worker.status==="disabled"?"El proceso está activo, pero la compuerta de seguridad está cerrada. No se ejecutan eliminaciones.":worker.status==="degraded"?"No se pudo confirmar un estado operativo saludable. No asumas que las solicitudes están siendo procesadas.":"No hay información verificable del trabajador. La disponibilidad no está confirmada."}
      </p>
      <p className="mt-2 text-xs text-slate-500">Proceso: {worker.processAlive?"activo":"no confirmado"} · Reinicios: {worker.restartCount} · Antigüedad del heartbeat: {worker.heartbeatAgeSeconds===null?"sin dato":`${Math.round(worker.heartbeatAgeSeconds)} s`}</p>
    </div>
    <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950">Aprobar una solicitud no elimina datos. El estado «Completada» está reservado al procesador de confianza y requiere ocho verificaciones recientes: identidad Auth, perfil, historias, pedidos, soporte, Storage, journal de transferencias y auditoría. Las retenciones activas bloquean el cierre.</div>
    {error&&<p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}{notice&&<p role="status" className="mt-3 text-sm text-emerald-800">{notice}</p>}
    <div className="mt-5 space-y-4">
      <p className="text-xs text-slate-500" aria-live="polite">{loadedCount} solicitudes cargadas</p>
      {requests.map(item=><article key={item.id} className="rounded-xl border border-[#17232B]/10 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-semibold text-[#17232B]">Solicitud {item.id.slice(0,8)}</p><p className="mt-1 text-xs text-slate-500">Titular ID: {item.user_id} · {new Date(item.requested_at).toLocaleString("es-AR")}</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">{statusLabel[item.status]??item.status}</span></div>
        {runs.filter(run=>run.request_id===item.id).map(run=><div key={run.id} className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3"><div className="flex flex-wrap justify-between gap-2 text-xs"><strong>Procesador: {runLabel[run.status]??run.status}</strong><span>{run.manifest_item_count} elementos inventariados</span></div><p className="mt-1 text-[11px] text-slate-500">Última actualización: {new Date(run.updated_at).toLocaleString("es-AR")}</p></div>)}
        {events.filter(e=>e.request_id===item.id).length>0&&<div className="mt-3 border-t border-slate-100 pt-3"><p className="text-xs font-bold uppercase tracking-wider text-slate-500">Trazabilidad</p><ol className="mt-2 space-y-1">{events.filter(e=>e.request_id===item.id).map(e=><li key={e.id} className="flex flex-wrap justify-between gap-2 text-xs text-slate-600"><span>{e.event_type.replace(/_/g," ")}{typeof e.details?.reason_code==="string"?` · ${e.details.reason_code}`:""}</span><time>{new Date(e.created_at).toLocaleString("es-AR")}</time></li>)}</ol></div>}
        {verifications.filter(v=>v.request_id===item.id).length>0&&<div className="mt-3 rounded-lg bg-slate-50 p-3"><p className="text-xs font-bold uppercase tracking-wider text-slate-500">Verificaciones del procesador</p><ul className="mt-2 grid gap-1 sm:grid-cols-2">{verifications.filter(v=>v.request_id===item.id).map(v=><li key={v.id} className="flex justify-between gap-2 text-xs"><span>{v.check_code.replace(/_/g," ")}</span><span className={v.result==="pass"?"font-semibold text-emerald-700":"font-semibold text-red-700"}>{v.result} · {new Date(v.checked_at).toLocaleDateString("es-AR")}</span></li>)}</ul></div>}
        <div className="mt-3 flex flex-wrap gap-2">
          {item.status==="requested"&&<button type="button" disabled={!!busy} onClick={()=>void mutate(item.id,{action:"review",requestId:item.id})} className="min-h-10 rounded-lg bg-[#17232B] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{busy===item.id?"Guardando…":"Iniciar revisión"}</button>}
          {item.status==="reviewing"&&<button type="button" disabled={!!busy} onClick={()=>void mutate(item.id,{action:"approve",requestId:item.id})} className="min-h-10 rounded-lg bg-[#17232B] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Aprobar tratamiento (no borra)</button>}
          {["requested","reviewing","approved","processing","verification_failed"].includes(item.status)&&<button type="button" onClick={()=>setHoldDraft(current=>({...current,requestId:item.id}))} className="min-h-10 rounded-lg border border-amber-300 px-3 py-2 text-xs font-semibold text-amber-900">Registrar retención</button>}
        </div>
        {holdDraft.requestId===item.id&&<div className="mt-4 grid gap-3 rounded-xl bg-[#F7F3EB] p-3 sm:grid-cols-2">
          <label className="text-xs font-semibold">Categoría<select value={holdDraft.category} onChange={e=>setHoldDraft(v=>({...v,category:e.target.value}))} className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 bg-white px-2">{Object.entries(categoryLabel).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
          <label className="text-xs font-semibold">Fundamento<select value={holdDraft.basis} onChange={e=>setHoldDraft(v=>({...v,basis:e.target.value}))} className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 bg-white px-2">{Object.entries(basisLabel).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
          <label className="text-xs font-semibold sm:col-span-2">Motivo y alcance<textarea value={holdDraft.reason} onChange={e=>setHoldDraft(v=>({...v,reason:e.target.value}))} maxLength={500} rows={2} className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2" placeholder="Describí qué categoría se conserva y por qué."/></label>
          <label className="text-xs font-semibold">Fecha de revisión<input type="date" value={holdDraft.reviewAt} onChange={e=>setHoldDraft(v=>({...v,reviewAt:e.target.value}))} className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 bg-white px-2"/></label>
          <label className="text-xs font-semibold">Fecha límite (opcional)<input type="date" value={holdDraft.holdUntil} onChange={e=>setHoldDraft(v=>({...v,holdUntil:e.target.value}))} className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 bg-white px-2"/></label>
          <div className="flex gap-2 sm:col-span-2"><button type="button" disabled={!!busy||holdDraft.reason.trim().length<8||!holdDraft.reviewAt} onClick={()=>void mutate(item.id,{action:"hold",requestId:item.id,category:holdDraft.category,basis:holdDraft.basis,reason:holdDraft.reason,reviewAt:new Date(holdDraft.reviewAt+"T12:00:00.000Z").toISOString(),...(holdDraft.holdUntil?{holdUntil:new Date(holdDraft.holdUntil+"T12:00:00.000Z").toISOString()}:{})})} className="min-h-10 rounded-lg bg-amber-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Guardar retención</button><button type="button" onClick={()=>setHoldDraft(v=>({...v,requestId:""}))} className="min-h-10 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold">Cerrar</button></div>
        </div>}
        {holds.filter(h=>h.request_id===item.id).length>0&&<div className="mt-4 space-y-2 border-t border-slate-100 pt-3"><p className="text-xs font-bold uppercase tracking-wider text-slate-500">Retenciones</p>{holds.filter(h=>h.request_id===item.id).map(h=><div key={h.id} className="rounded-lg bg-slate-50 p-3 text-xs"><div className="flex flex-wrap justify-between gap-2"><strong>{categoryLabel[h.category]??h.category} · {basisLabel[h.basis]??h.basis}</strong><span>{h.released_at?"Liberada":"Activa"}</span></div><p className="mt-1 text-slate-600">{h.reason}</p><p className="mt-1 text-slate-500">Revisión: {new Date(h.review_at).toLocaleDateString("es-AR")}{h.hold_until?" · Hasta: "+new Date(h.hold_until).toLocaleDateString("es-AR"):" · Sin fecha de vencimiento automática"}</p>{!h.released_at&&<button type="button" disabled={!!busy} onClick={()=>{const reason=window.prompt("Motivo para liberar esta retención (3 a 500 caracteres).");if(reason && reason.trim().length>=3)void mutate(h.id,{action:"release",holdId:h.id,reason:reason.trim()});}} className="mt-2 rounded-lg border border-slate-300 px-2 py-1.5 font-semibold">Liberar retención</button>}</div>)}</div>}
      </article>)}
      {!loading&&!requests.length&&!error&&<p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">No hay solicitudes registradas.</p>}
      {hasMore&&<button type="button" onClick={()=>void loadMore()} disabled={loading||loadingMore||!!busy} className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-[#17232B] disabled:opacity-50">{loadingMore?"Cargando solicitudes…":"Cargar más solicitudes"}</button>}
    </div>
  </section>;
}
