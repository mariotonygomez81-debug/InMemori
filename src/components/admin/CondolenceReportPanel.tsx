"use client";

import { useCallback,useEffect,useRef,useState } from "react";

type Report={report_id:string;memorial_slug:string;condolence_id:string|null;author_name:string|null;message:string|null;reason:string;details:string;status:string;created_at:string;version:number};
type ReportPage={reports?:Report[];nextOffset?:number|null;hasMore?:boolean;error?:string};
const PAGE_SIZE=50;
const reasonLabels:Record<string,string>={spam:"Spam o publicidad",harassment:"Acoso o amenazas",personal_information:"Datos personales",impersonation:"Suplantación",other:"Otro motivo"};
const resolutionLabels=[["reviewed","Revisión completada; mensaje sin cambios"],["no_action","No requiere otra medida"],["duplicate","Denuncia duplicada"],["insufficient_information","Información insuficiente"]] as const;
const date=(value:string)=>new Intl.DateTimeFormat("es-AR",{dateStyle:"medium",timeStyle:"short"}).format(new Date(value));

export function CondolenceReportPanel(){
 const [reports,setReports]=useState<Report[]>([]);
 const [loading,setLoading]=useState(true);
 const [loadingMore,setLoadingMore]=useState(false);
 const [busy,setBusy]=useState<string|null>(null);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [nextOffset,setNextOffset]=useState<number|null>(null);
 const [reasons,setReasons]=useState<Record<string,(typeof resolutionLabels)[number][0]>>({});
 const requestSequence=useRef(0);

 const refresh=useCallback(async(offset=0,append=false)=>{
  const requestId=++requestSequence.current;
  if(append)setLoadingMore(true);else setLoading(true);
  setError("");
  try{
   const response=await fetch(`/api/admin/condolence-reports?offset=${offset}`,{cache:"no-store"});
   const data:ReportPage=await response.json();
   if(!response.ok||!Array.isArray(data.reports))throw new Error(data.error||"No se pudo consultar la bandeja.");
   if(requestId!==requestSequence.current)return;
   if(append){
    setReports(current=>{
     const seen=new Set(current.map(report=>report.report_id));
     return [...current,...data.reports!.filter(report=>!seen.has(report.report_id))];
    });
   }else setReports(data.reports);
   setNextOffset(data.hasMore===true&&typeof data.nextOffset==="number"?data.nextOffset:null);
  }catch(cause){
   if(requestId===requestSequence.current)setError(cause instanceof Error?cause.message:"No se pudo consultar la bandeja.");
  }finally{
   if(requestId===requestSequence.current){setLoading(false);setLoadingMore(false);}
  }
 },[]);

 useEffect(()=>{void refresh();},[refresh]);

 async function decide(report:Report,decision:"resolved"|"dismissed"){
  if(busy)return;
  const reasonCode=reasons[report.report_id]??(decision==="resolved"?"reviewed":"no_action");
  if(!window.confirm(decision==="resolved"?"¿Confirmás que esta denuncia fue revisada y resuelta? El mensaje no se ocultará ni eliminará automáticamente.":"¿Confirmás que esta denuncia se descarta? El mensaje no se modificará."))return;
  setBusy(report.report_id);setError("");setNotice("");
  try{
   const response=await fetch("/api/admin/condolence-reports",{method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",body:JSON.stringify({reportId:report.report_id,expectedVersion:report.version,requestId:crypto.randomUUID(),decision,reasonCode})});
   const data:{error?:string}=await response.json();
   if(!response.ok)throw new Error(data.error||"No se pudo registrar la revisión.");
   setNotice(decision==="resolved"?"Denuncia marcada como revisada.":"Denuncia descartada.");
   await refresh();
  }catch(cause){setError(cause instanceof Error?cause.message:"No se pudo registrar la revisión.");}
  finally{setBusy(null);}
 }

 return <section className="mt-6 rounded-2xl border border-[#17232B]/10 bg-[#FAF9F6] p-5 sm:p-6" aria-labelledby="condolence-reports-title">
  <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-[#A66B4B]">Confianza y seguridad</p><h2 id="condolence-reports-title" className="mt-1 font-display text-2xl font-semibold">Denuncias de condolencias</h2><p className="mt-1 text-sm text-slate-600">Revisión administrativa de mensajes públicos reportados por visitantes.</p></div><button type="button" onClick={()=>void refresh()} disabled={loading||loadingMore||Boolean(busy)} className="min-h-10 rounded-full border border-slate-300 px-4 text-sm font-semibold disabled:opacity-50">{loading?"Actualizando…":"Actualizar"}</button></div>
  <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-950">Resolver o descartar una denuncia registra la revisión y su motivo. No elimina ni oculta el mensaje: la decisión sobre su publicación sigue correspondiendo al titular del homenaje.</p>
  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500"><span>{reports.length} denuncias cargadas</span><span>Orden: más antiguas primero · páginas de {PAGE_SIZE}</span></div>
  {error&&<p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}{notice&&<p role="status" className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
  <div className="mt-5 space-y-4">{reports.map(report=><article key={report.report_id} className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
   <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-bold uppercase tracking-wide text-amber-800">{reasonLabels[report.reason]??"Motivo no reconocido"}</p><time className="text-xs text-slate-500">{date(report.created_at)}</time></div>
   <p className="mt-2 text-xs text-slate-500">Homenaje: <span className="font-semibold">/m/{report.memorial_slug}</span>{report.author_name?" · Autor: "+report.author_name:""}</p>
   <blockquote className="mt-3 whitespace-pre-wrap rounded-lg bg-[#F7F3EB] p-3 text-sm leading-6 text-slate-800">{report.message??"El mensaje asociado ya no está disponible; se conserva la denuncia."}</blockquote>
   {report.details&&<p className="mt-3 text-sm text-slate-600"><span className="font-semibold">Detalle:</span> {report.details}</p>}
   <label className="mt-4 block text-xs font-semibold text-slate-700">Resultado de la revisión<select value={reasons[report.report_id]??"reviewed"} onChange={event=>setReasons(current=>({...current,[report.report_id]:event.target.value as (typeof resolutionLabels)[number][0]}))} disabled={busy===report.report_id} className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm">{resolutionLabels.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
   <div className="mt-4 flex flex-wrap gap-2"><button type="button" onClick={()=>void decide(report,"resolved")} disabled={Boolean(busy)} className="min-h-10 rounded-full bg-[#17232B] px-4 text-xs font-semibold text-white disabled:opacity-50">{busy===report.report_id?"Guardando…":"Marcar revisada"}</button><button type="button" onClick={()=>void decide(report,"dismissed")} disabled={Boolean(busy)} className="min-h-10 rounded-full border border-slate-300 px-4 text-xs font-semibold text-slate-700 disabled:opacity-50">Descartar denuncia</button></div>
  </article>)}
  {!loading&&!reports.length&&<p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">No hay denuncias pendientes de revisión.</p>}
  {loading&&!reports.length&&<p className="py-5 text-sm text-slate-500">Cargando denuncias…</p>}
  </div>
  {nextOffset!==null&&<div className="mt-5 flex justify-center"><button type="button" onClick={()=>void refresh(nextOffset,true)} disabled={loading||loadingMore||Boolean(busy)} className="min-h-11 rounded-full border border-[#17232B]/20 bg-white px-5 text-sm font-semibold text-[#17232B] disabled:opacity-50">{loadingMore?"Cargando…":"Cargar más denuncias"}</button></div>}
 </section>;
}
