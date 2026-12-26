"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { RenderUploadReviewHistory } from "./RenderUploadReviewHistory";

type Review = {
  review_id:string; job_id:string; storage_status:"pending"|"verified";
  reconciliation_state:"identical_manual_review"|"different_manual_review"|"manual_review";
  reconciliation_attempts:number; last_outcome:"absent"|"identical"|"different"|"uncertain"|null;
  original_sha256:string; original_byte_size:number; observed_sha256:string|null; observed_byte_size:number|null;
  reconciliation_error_code:string|null; created_at:string; reconciled_at:string|null;
  review_status:"open"|"escalated"|"resolved"; review_version:number;
  review_decision:string|null; review_reason_code:string|null; reviewed_at:string|null;
};
type Cursor={createdAt:string;reviewId:string}|null;
type Filter="open"|"escalated"|"resolved";
const formatDate=(v:string|null)=>v?new Intl.DateTimeFormat("es-AR",{dateStyle:"medium",timeStyle:"short"}).format(new Date(v)):"Sin fecha";
const shortHash=(v:string|null)=>v?v.slice(0,16)+"…":"No disponible";
const size=(v:number|null)=>v===null?"No disponible":new Intl.NumberFormat("es-AR").format(v)+" bytes";
const reconciliationLabel=(value:string)=>({
  identical_manual_review:"Coincidencia exacta · revisión manual",
  different_manual_review:"Contenido diferente · revisión manual",
  manual_review:"Revisión manual requerida"
} as Record<string,string>)[value]??"Estado de reconciliación no reconocido";
const outcomeLabel=(value:string|null)=>({
  absent:"Objeto no encontrado en la última consulta",
  identical:"Contenido idéntico",
  different:"Contenido diferente",
  uncertain:"Resultado no concluyente"
} as Record<string,string>)[value??""]??"Sin resultado disponible";
const storageLabel=(value:string)=>({
  pending:"Carga pendiente de verificación",
  verified:"Carga verificada"
} as Record<string,string>)[value]??"Estado de carga no reconocido";
const decisionLabel=(value:string|null)=>({
  acknowledge_preserve_evidence:"Revisado · evidencia conservada",
  confirm_absent:"Ausencia confirmada por revisión humana",
  escalate:"Escalado para segunda revisión"
} as Record<string,string>)[value??""]??"Sin decisión";


export function RenderUploadReviewPanel(){
  const [status,setStatus]=useState<Filter>("open");
  const [reviews,setReviews]=useState<Review[]>([]);
  const [cursor,setCursor]=useState<Cursor>(null);
  const [hasMore,setHasMore]=useState(false);
  const [loading,setLoading]=useState(true);
  const [loadingMore,setLoadingMore]=useState(false);
  const [busyId,setBusyId]=useState<string|null>(null);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const requestVersion=useRef(0);
  const pendingRequests=useRef(new Map<string,{requestId:string;decision:string;reasonCode:string}>());

  const load=useCallback(async(reset:boolean,pageCursor:Cursor=null)=>{
    const version=++requestVersion.current;
    if(reset)setLoading(true);else setLoadingMore(true);
    setError("");
    try{
      const params=new URLSearchParams({status,limit:"25"});
      if(!reset&&pageCursor){params.set("afterCreatedAt",pageCursor.createdAt);params.set("afterReviewId",pageCursor.reviewId);}
      const response=await fetch("/api/admin/render-upload-reviews?"+params.toString(),{cache:"no-store"});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"No se pudo consultar la cola.");
      if(version!==requestVersion.current)return;
      setReviews(current=>reset?(data.reviews??[]):[...current,...(data.reviews??[])]);
      setCursor(data.nextCursor??null);setHasMore(Boolean(data.hasMore));
    }catch(cause){
      if(version!==requestVersion.current)return;
      setError(cause instanceof Error?cause.message:"No se pudo consultar la cola.");
      if(reset){setReviews([]);setCursor(null);setHasMore(false);}
    }finally{
      if(version===requestVersion.current){setLoading(false);setLoadingMore(false);}
    }
  },[status]);
  useEffect(()=>{void load(true,null);},[load]);

  async function decide(review:Review,decision:"acknowledge_preserve_evidence"|"confirm_absent"|"escalate"){
    if(busyId)return;
    setBusyId(review.review_id);setError("");setNotice("");
    const reasonCode=decision==="confirm_absent"?"absence_confirmed":decision==="escalate"?"needs_second_review":"preserve_evidence";
    const previous=pendingRequests.current.get(review.review_id);
    const requestId=previous&&previous.decision===decision&&previous.reasonCode===reasonCode
      ?previous.requestId:crypto.randomUUID();
    pendingRequests.current.set(review.review_id,{requestId,decision,reasonCode});
    try{
      const response=await fetch("/api/admin/render-upload-reviews",{method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",
        body:JSON.stringify({reviewId:review.review_id,expectedVersion:review.review_version,requestId,decision,reasonCode})});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"No se pudo registrar la decisión.");
      pendingRequests.current.delete(review.review_id);
      setNotice(decision==="escalate"?"La revisión quedó escalada para una segunda revisión.":"La decisión humana quedó registrada. El objeto y la evidencia no fueron modificados.");
      await load(true,null);
    }catch(cause){setError(cause instanceof Error?cause.message:"No se pudo registrar la decisión.");}
    finally{setBusyId(null);}
  }

  return <section className="mt-6 rounded-2xl border border-slate/10 bg-white p-5">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-display text-2xl font-semibold">Revisión de MP4 privados</h2>
      <p className="mt-1 max-w-3xl text-sm text-slate/60">Evidencias de intentos anteriores a un render completado. Esta herramienta registra decisiones humanas; nunca descarga, modifica ni elimina objetos.</p></div>
      <button type="button" onClick={()=>void load(true,null)} disabled={loading||loadingMore} className="rounded-full border border-slate/20 px-3 py-2 text-xs font-semibold disabled:opacity-50">Actualizar cola</button></div>
    <div className="mt-4 flex flex-wrap gap-2" aria-label="Estado de revisiones">
      {(["open","escalated","resolved"] as Filter[]).map(value=><button key={value} type="button" onClick={()=>{if(value!==status){setStatus(value);setCursor(null);setReviews([]);}}} disabled={busyId!==null} aria-pressed={status===value}
        className={status===value?"rounded-full bg-slate px-3 py-2 text-xs font-semibold text-white":"rounded-full border border-slate/15 px-3 py-2 text-xs font-semibold"}>
        {value==="open"?"Pendientes":value==="escalated"?"Escaladas":"Resueltas"}</button>)}</div>
    {error&&<p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {notice&&<p role="status" className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    {loading?<p className="py-8 text-sm text-slate/55">Cargando revisiones…</p>:reviews.length===0?<p className="py-8 text-sm text-slate/55">No hay revisiones en este estado.</p>:
      <div className="mt-4 space-y-4">{reviews.map(review=><article key={review.review_id} className="rounded-xl border border-slate/10 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wider text-gold">{reconciliationLabel(review.reconciliation_state)}</p>
          <h3 className="mt-1 text-sm font-semibold">Trabajo {review.job_id.slice(0,8)} · Revisión {review.review_version}</h3>
          <p className="mt-1 text-xs text-slate/55">Creada {formatDate(review.created_at)} · Observada {formatDate(review.reconciled_at)} · Intentos {review.reconciliation_attempts}</p></div>
          <span className="rounded-full bg-slate/5 px-3 py-1 text-xs">{review.review_status==="escalated"?"Escalada":review.review_status==="resolved"?"Resuelta":"Pendiente"}</span></div>
        <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
          <div><dt className="text-slate/55">Hash original · tamaño</dt><dd className="mt-1 font-mono">{shortHash(review.original_sha256)} · {size(review.original_byte_size)}</dd></div>
          <div><dt className="text-slate/55">Hash observado · tamaño</dt><dd className="mt-1 font-mono">{shortHash(review.observed_sha256)} · {size(review.observed_byte_size)}</dd></div>
          <div><dt className="text-slate/55">Última observación</dt><dd className="mt-1">{outcomeLabel(review.last_outcome)} · {review.reconciliation_error_code??"Sin error de lectura"}</dd></div>
          <div><dt className="text-slate/55">Estado de la intención</dt><dd className="mt-1">{storageLabel(review.storage_status)}</dd></div>
        </dl>
        {review.review_status!=="resolved"&&<div className="mt-4 flex flex-wrap gap-2">
          {review.last_outcome==="absent"&&review.reconciliation_state==="manual_review"&&<button type="button" disabled={busyId!==null} onClick={()=>void decide(review,"confirm_absent")} className="rounded-full border border-slate/20 px-3 py-2 text-xs font-semibold disabled:opacity-50">Confirmar ausencia observada</button>}
          <button type="button" disabled={busyId!==null} onClick={()=>void decide(review,"acknowledge_preserve_evidence")} className="rounded-full border border-slate/20 px-3 py-2 text-xs font-semibold disabled:opacity-50">Revisado · conservar evidencia</button>
          {review.review_status!=="escalated"&&<button type="button" disabled={busyId!==null} onClick={()=>void decide(review,"escalate")} className="rounded-full border border-amber-200 px-3 py-2 text-xs font-semibold text-amber-900 disabled:opacity-50">Escalar</button>}
          {busyId===review.review_id&&<span className="self-center text-xs text-slate/55">Guardando…</span>}
        </div>}
        {review.review_status==="resolved"&&<p className="mt-3 text-xs text-slate/55">Decisión {decisionLabel(review.review_decision)} · {formatDate(review.reviewed_at)}</p>}
        <RenderUploadReviewHistory reviewId={review.review_id}/>
      </article>)}</div>}
    {hasMore&&<button type="button" onClick={()=>void load(false,cursor)} disabled={loadingMore} className="mt-4 rounded-full border border-slate/20 px-4 py-2 text-sm font-semibold disabled:opacity-50">{loadingMore?"Cargando…":"Cargar más revisiones"}</button>}
    <p className="mt-4 text-xs leading-5 text-slate/50">No se muestran rutas de Storage ni tokens de ejecución. Confirmar ausencia describe únicamente la última observación y no activa borrado. Toda decisión requiere un administrador con alcance global vigente y queda en un historial append-only.</p>
  </section>;
}
