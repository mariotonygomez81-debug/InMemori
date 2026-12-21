"use client";
import { useCallback,useEffect,useState } from "react";
type Event={event_id:string;actor_id:string;action:string;previous_status:string;next_status:string;reason_code:string;review_version:number;created_at:string;original_sha256:string;original_byte_size:number;observed_sha256:string|null;observed_byte_size:number|null;reconciliation_state:string;last_outcome:string|null};
type Cursor={createdAt:string;eventId:string}|null;
const date=(value:string)=>new Intl.DateTimeFormat("es-AR",{dateStyle:"medium",timeStyle:"medium"}).format(new Date(value));
const bytes=(value:number|null)=>value===null?"No disponible":new Intl.NumberFormat("es-AR").format(value)+" bytes";
export function RenderUploadReviewHistory({reviewId}:{reviewId:string}){
 const [open,setOpen]=useState(false),[events,setEvents]=useState<Event[]>([]),[cursor,setCursor]=useState<Cursor>(null),[more,setMore]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState("");
 const load=useCallback(async(reset:boolean,pageCursor:Cursor=null)=>{
  setLoading(true);setError("");
  try{
   const q=new URLSearchParams({reviewId,limit:"25"});
   if(!reset&&pageCursor){q.set("afterCreatedAt",pageCursor.createdAt);q.set("afterEventId",pageCursor.eventId);}
   const response=await fetch("/api/admin/render-upload-review-history?"+q.toString(),{cache:"no-store"});
   const body=await response.json();if(!response.ok)throw new Error(body.error||"No se pudo consultar el historial.");
   setEvents(current=>reset?body.events:[...current,...body.events]);setCursor(body.nextCursor??null);setMore(Boolean(body.hasMore));
  }catch(e){setError(e instanceof Error?e.message:"No se pudo consultar el historial.");}
  finally{setLoading(false);}
 },[reviewId]);
 useEffect(()=>{if(open&&events.length===0&&!loading)void load(true,null);},[open,events.length,loading,load]);
 return <div className="mt-4 border-t border-slate/10 pt-3">
  <button type="button" aria-expanded={open} onClick={()=>setOpen(value=>!value)} className="text-xs font-bold uppercase tracking-wide underline underline-offset-4">Historial de decisiones {open?"−":"+"}</button>
  {open&&<>
   {error&&<p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
   {loading&&events.length===0?<p className="mt-2 text-xs text-slate/55">Cargando historial…</p>:events.length===0?<p className="mt-2 text-xs text-slate/55">Todavía no hay decisiones registradas.</p>:
    <ol className="mt-3 space-y-3">{events.map(event=><li key={event.event_id} className="border-l-2 border-gold/40 pl-3 text-xs">
     <p className="font-semibold">{event.action.replaceAll("_"," ")} · versión {event.review_version}</p>
     <p className="mt-1 text-slate/60">{date(event.created_at)} · actor {event.actor_id}</p>
     <p className="mt-1">Estado: {event.previous_status} → {event.next_status} · motivo: {event.reason_code}</p>
     <p className="mt-1">Estado observado: {event.reconciliation_state} · resultado: {event.last_outcome??"Sin dato"}</p>
     <p className="mt-1 font-mono">Original {event.original_sha256.slice(0,16)}… · {bytes(event.original_byte_size)}</p>
     <p className="mt-1 font-mono">Observado {event.observed_sha256?.slice(0,16)??"No disponible"}… · {bytes(event.observed_byte_size)}</p>
    </li>)}</ol>}
   {more&&<button type="button" onClick={()=>void load(false,cursor)} disabled={loading} className="mt-3 rounded-full border px-3 py-2 text-xs">{loading?"Cargando…":"Ver eventos anteriores"}</button>}
  </>}
 </div>;
}
