"use client";
import { useCallback, useEffect, useRef, useState } from "react";

type Msg={id:string;sender_role:"user"|"admin";body:string;created_at:string};
type Ticket={id:string;subject:string;category:string;status:string;last_activity_at:string};
type MessagePage={messages:Msg[];hasMore:boolean;nextOffset:number};
type TicketFilter="all"|"active"|"waiting_user"|"resolved";
const ticketFilters:{value:TicketFilter;label:string}[]=[{value:"all",label:"Todas"},{value:"active",label:"Activas"},{value:"waiting_user",label:"Esperando tu respuesta"},{value:"resolved",label:"Resueltas"}];
const states:Record<string,string>={open:"Abierta",in_progress:"En revisión",waiting_user:"Esperando tu respuesta",resolved:"Resuelta",closed:"Cerrada"};
const topics:Record<string,string>={account:"Cuenta",stories:"Historias",orders:"Pedidos",payments:"Pagos",technical:"Problema técnico",other:"Otra consulta"};
const date=(value:string)=>{
  const parsed=new Date(value);
  return Number.isNaN(parsed.getTime())?null:new Intl.DateTimeFormat("es-AR",{dateStyle:"medium",timeStyle:"short"}).format(parsed);
};

export function SupportCenter(){
  const [tickets,setTickets]=useState<Ticket[]>([]);
  const [filter,setFilter]=useState<TicketFilter>("all");
  const [selectedId,setSelectedId]=useState("");
  const [subject,setSubject]=useState("");
  const [category,setCategory]=useState("other");
  const [body,setBody]=useState("");
  const [reply,setReply]=useState("");
  const [loading,setLoading]=useState(true);
  const [loadingMore,setLoadingMore]=useState(false);
  const [hasMore,setHasMore]=useState(false);
  const [nextOffset,setNextOffset]=useState(0);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const requestId=useRef(0);
  const appliedFilterRef=useRef<TicketFilter>("all");
  const skipFilterLoadRef=useRef(false);
  const messageRequestId=useRef(0);
  const [messages,setMessages]=useState<Msg[]>([]);
  const [messagesLoading,setMessagesLoading]=useState(false);
  const [messagesLoadingMore,setMessagesLoadingMore]=useState(false);
  const [messagesHasMore,setMessagesHasMore]=useState(false);
  const [messagesNextOffset,setMessagesNextOffset]=useState(0);
  const [messagesError,setMessagesError]=useState("");
  const [messagesRefreshVersion,setMessagesRefreshVersion]=useState(0);

  const load=useCallback(async(preferred?:string)=>{
    const id=++requestId.current;
    setLoading(true);setLoadingMore(false);setError("");
    try{
      const response=await fetch(`/api/support/tickets?status=${filter}&offset=0`,{cache:"no-store"});
      const data=await response.json();
      if(id!==requestId.current)return;
      if(!response.ok)throw new Error(data.error||"No se pudieron cargar tus solicitudes.");
      const next=(data.tickets??[]) as Ticket[];
      setTickets(next);setHasMore(Boolean(data.hasMore));setNextOffset(Number(data.nextOffset??next.length));appliedFilterRef.current=filter;
      setSelectedId(current=>preferred&&next.some(ticket=>ticket.id===preferred)?preferred:next.some(ticket=>ticket.id===current)?current:next[0]?.id??"");
    }catch(cause){
      if(id!==requestId.current)return;
      if(filter!==appliedFilterRef.current){skipFilterLoadRef.current=true;setFilter(appliedFilterRef.current);}
      setError(cause instanceof Error?cause.message:"No se pudo cargar soporte.");
    }finally{if(id===requestId.current)setLoading(false);}
  },[filter]);
  function changeFilter(nextFilter:TicketFilter){
    if(nextFilter===filter||loading||loadingMore||busy)return;
    requestId.current+=1;setNextOffset(0);setError("");setFilter(nextFilter);
  }
  async function loadMore(){
    if(loadingMore||!hasMore)return;
    const id=requestId.current,offset=nextOffset;
    setLoadingMore(true);setError("");
    try{
      const response=await fetch(`/api/support/tickets?status=${filter}&offset=${offset}`,{cache:"no-store"});
      const data=await response.json();
      if(id!==requestId.current)return;
      if(!response.ok)throw new Error(data.error||"No se pudieron cargar más solicitudes.");
      setTickets(current=>{const known=new Set(current.map(ticket=>ticket.id));return [...current,...(data.tickets??[]).filter((ticket:Ticket)=>!known.has(ticket.id))];});
      setHasMore(Boolean(data.hasMore));setNextOffset(Number(data.nextOffset??offset));
    }catch(cause){if(id===requestId.current)setError(cause instanceof Error?cause.message:"No se pudieron cargar más solicitudes.");}
    finally{if(id===requestId.current)setLoadingMore(false);}
  }

  useEffect(()=>{if(skipFilterLoadRef.current){skipFilterLoadRef.current=false;return;}void load();return()=>{requestId.current+=1;};},[load]);

  useEffect(()=>{
    const ticketId=selectedId;
    const id=++messageRequestId.current;
    if(!ticketId){setMessages([]);setMessagesHasMore(false);setMessagesNextOffset(0);setMessagesLoading(false);return;}
    setMessages([]);setMessagesHasMore(false);setMessagesNextOffset(0);setMessagesError("");setMessagesLoading(true);setMessagesLoadingMore(false);
    void (async()=>{
      try{
        const response=await fetch(`/api/support/tickets/${ticketId}/messages?offset=0`,{cache:"no-store"});
        const data=await response.json() as MessagePage;
        if(id!==messageRequestId.current)return;
        if(!response.ok)throw new Error((data as unknown as {error?:string}).error||"No se pudo cargar la conversación.");
        if(!Array.isArray(data.messages)||typeof data.hasMore!=="boolean"||!Number.isSafeInteger(data.nextOffset))throw new Error("El historial recibido no es válido.");
        setMessages(data.messages);setMessagesHasMore(data.hasMore);setMessagesNextOffset(data.nextOffset);
      }catch(cause){if(id===messageRequestId.current)setMessagesError(cause instanceof Error?cause.message:"No se pudo cargar la conversación.");}
      finally{if(id===messageRequestId.current)setMessagesLoading(false);}
    })();
    return()=>{if(messageRequestId.current===id)messageRequestId.current+=1;};
  },[selectedId,messagesRefreshVersion]);

  async function loadOlderMessages(){
    if(!selectedId||messagesLoadingMore||!messagesHasMore)return;
    const ticketId=selectedId,id=messageRequestId.current,offset=messagesNextOffset;
    setMessagesLoadingMore(true);setMessagesError("");
    try{
      const response=await fetch(`/api/support/tickets/${ticketId}/messages?offset=${offset}`,{cache:"no-store"});
      const data=await response.json() as MessagePage;
      if(id!==messageRequestId.current)return;
      if(!response.ok)throw new Error((data as unknown as {error?:string}).error||"No se pudieron cargar mensajes anteriores.");
      if(!Array.isArray(data.messages)||typeof data.hasMore!=="boolean"||!Number.isSafeInteger(data.nextOffset))throw new Error("La página recibida no es válida.");
      setMessages(current=>{const known=new Set(current.map(item=>item.id));return [...data.messages.filter(item=>!known.has(item.id)),...current];});
      setMessagesHasMore(data.hasMore);setMessagesNextOffset(data.nextOffset);
    }catch(cause){if(id===messageRequestId.current)setMessagesError(cause instanceof Error?cause.message:"No se pudieron cargar mensajes anteriores.");}
    finally{if(id===messageRequestId.current)setMessagesLoadingMore(false);}
  }

  async function send(url:string,payload:unknown,success:string,preferred?:string,creating=false){
    setBusy(true);setError("");setNotice("");
    try{
      const response=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload),cache:"no-store"});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"No se pudo completar la solicitud.");
      if(creating){setSubject("");setCategory("other");setBody("");}else setReply("");
      setNotice(success);
      setMessagesRefreshVersion(value=>value+1);
      await load(preferred??data.ticketId);
    }catch(cause){setError(cause instanceof Error?cause.message:"No se pudo completar la solicitud.");}
    finally{setBusy(false);}
  }

  const selected=tickets.find(ticket=>ticket.id===selectedId)??null;
  return <section className="rounded-[1.75rem] border border-[#17232B]/10 bg-[#FAF9F6] p-5 sm:p-7" aria-busy={loading||loadingMore}>
    <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-amber-700">Ayuda y acompañamiento</p><h2 className="mt-1 font-display text-2xl font-semibold">Centro de soporte</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Escribinos desde tu cuenta y seguí cada respuesta en una conversación privada.</p></div><button type="button" onClick={()=>void load(selectedId)} disabled={loading||busy} className="min-h-10 rounded-full border border-slate-200 px-4 text-xs font-semibold">Actualizar</button></div>
    {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {notice&&<p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    <div className="mt-5 flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar conversaciones">{ticketFilters.map(option=><button key={option.value} type="button" onClick={()=>changeFilter(option.value)} aria-pressed={filter===option.value} disabled={loading||loadingMore||busy} className={filter===option.value?"min-h-10 rounded-full bg-[#17232B] px-4 text-xs font-semibold text-white disabled:opacity-50":"min-h-10 rounded-full border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600 disabled:opacity-50"}>{option.label}</button>)}</div>
    <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(260px,.8fr)_minmax(0,1.2fr)]">
      <form onSubmit={event=>{event.preventDefault();void send("/api/support/tickets",{subject,category,body},"Tu solicitud quedó registrada.",undefined,true);}} className="space-y-3 rounded-2xl bg-[#F4F0E8] p-4">
        <h3 className="font-semibold">Nueva solicitud</h3>
        <label className="block text-xs font-semibold text-slate-600">Asunto<input required minLength={4} maxLength={120} value={subject} onChange={event=>setSubject(event.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal"/></label>
        <label className="block text-xs font-semibold text-slate-600">Tema<select value={category} onChange={event=>setCategory(event.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal">{Object.entries(topics).map(([key,value])=><option key={key} value={key}>{value}</option>)}</select></label>
        <label className="block text-xs font-semibold text-slate-600">¿En qué podemos ayudarte?<textarea required maxLength={5000} rows={5} value={body} onChange={event=>setBody(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal"/></label>
        <button disabled={busy||subject.trim().length<4||!body.trim()} className="min-h-11 rounded-full bg-[#17232B] px-5 text-sm font-semibold text-white disabled:opacity-50">{busy?"Enviando…":"Enviar solicitud"}</button>
      </form>
      <div className="min-w-0"><h3 className="font-semibold">Tus conversaciones</h3>
        {loading&&!tickets.length?<p className="mt-3 text-sm text-slate-500">Cargando solicitudes…</p>:!tickets.length&&!error?<div className="mt-3 rounded-xl bg-[#F4F0E8] p-4 text-sm text-slate-600"><p>{filter==="all"?"Todavía no abriste solicitudes de soporte.":"No hay conversaciones en este filtro."}</p>{filter!=="all"&&<button type="button" onClick={()=>changeFilter("all")} disabled={loading||busy} className="mt-3 inline-flex min-h-10 items-center rounded-full border border-[#17232B]/20 bg-white px-4 text-xs font-semibold text-[#17232B] transition hover:bg-[#FAF9F6] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A66B4B]">Ver todas las conversaciones</button>}</div>:tickets.length>0&&<div className="mt-3 grid gap-3 lg:grid-cols-[minmax(150px,.7fr)_minmax(0,1.3fr)]">
          <div className="space-y-2">{tickets.map(ticket=><button type="button" key={ticket.id} onClick={()=>setSelectedId(ticket.id)} aria-pressed={selectedId===ticket.id} className={selectedId===ticket.id?"w-full rounded-xl border border-[#A66B4B] bg-[#F4F0E8] p-3 text-left":"w-full rounded-xl border border-slate-200 bg-white p-3 text-left"}><span className="block text-sm font-semibold">{ticket.subject}</span><span className="mt-1 block text-xs text-slate-500">{states[ticket.status]??"Estado desconocido"} · {topics[ticket.category]??ticket.category}</span><time dateTime={ticket.last_activity_at} className="mt-2 block text-[11px] text-slate-500">{date(ticket.last_activity_at)??"Actividad reciente sin fecha disponible"}</time></button>)}
            {hasMore&&<button type="button" onClick={()=>void loadMore()} disabled={loadingMore||loading} className="min-h-10 w-full rounded-full border border-slate-300 px-4 text-xs font-semibold disabled:opacity-50">{loadingMore?"Cargando…":"Cargar más conversaciones"}</button>}
            <p className="text-xs text-slate-500">{tickets.length} conversaciones cargadas.</p>
          </div>
          {selected&&<div className="rounded-xl border border-slate-200 bg-white p-3"><div className="border-b border-slate-100 pb-3"><p className="font-semibold">{selected.subject}</p><p className="text-xs text-slate-500">{states[selected.status]??selected.status} · {topics[selected.category]??selected.category}</p></div>
            {messagesError&&<p role="alert" className="mt-3 text-xs text-red-700">{messagesError}</p>}
            {messagesLoading?<p className="py-4 text-sm text-slate-500">Cargando mensajes…</p>:<div className="max-h-72 space-y-3 overflow-y-auto py-3">
              {messagesHasMore&&<button type="button" onClick={()=>void loadOlderMessages()} disabled={messagesLoadingMore} className="min-h-9 w-full rounded-full border border-slate-300 px-3 text-xs font-semibold disabled:opacity-50">{messagesLoadingMore?"Cargando…":"Cargar mensajes anteriores"}</button>}
              {messages.map(message=><article key={message.id} className={message.sender_role==="user"?"ml-5 rounded-xl bg-[#F4F0E8] p-3":"mr-5 rounded-xl bg-slate-50 p-3"}><p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{message.sender_role==="user"?"Vos":"Equipo InMemori"} · <time dateTime={message.created_at}>{date(message.created_at)??"Fecha no disponible"}</time></p><p className="mt-1 whitespace-pre-wrap text-sm leading-6">{message.body}</p></article>)}
              {!messages.length&&!messagesError&&<p className="text-sm text-slate-500">Todavía no hay mensajes en esta conversación.</p>}
            </div>}
            {["resolved","closed"].includes(selected.status)?<p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">Esta conversación está cerrada. Si necesitás más ayuda, podés abrir una nueva solicitud.</p>:<form onSubmit={event=>{event.preventDefault();void send(`/api/support/tickets/${selected.id}/messages`,{body:reply},"Tu mensaje fue enviado.",selected.id);}} className="border-t border-slate-100 pt-3"><label className="block text-xs font-semibold text-slate-600">Responder<textarea required maxLength={5000} rows={3} value={reply} onChange={event=>setReply(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal"/></label><button disabled={busy||!reply.trim()} className="mt-2 min-h-10 rounded-full bg-[#17232B] px-4 text-xs font-semibold text-white">Enviar respuesta</button></form>}
          </div>}
        </div>}
      </div>
    </div>
  </section>;
}
