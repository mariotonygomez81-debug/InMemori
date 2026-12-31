"use client";
import { useCallback,useEffect,useRef,useState,type FormEvent } from "react";

type Msg={id:string;sender_role:"user"|"admin";body:string;created_at:string};
type Ticket={id:string;user_id:string;subject:string;category:string;status:string;last_activity_at:string;profiles:{full_name:string|null;email:string|null}|null};
type MessagePage={messages:Msg[];hasMore:boolean;nextOffset:number};
const labels:Record<string,string>={open:"Abierta",in_progress:"En revisión",waiting_user:"Esperando al titular",resolved:"Resuelta",closed:"Cerrada"};
const date=(value:string)=>{
  const parsed=new Date(value);
  return Number.isNaN(parsed.getTime())?null:new Intl.DateTimeFormat("es-AR",{dateStyle:"medium",timeStyle:"short"}).format(parsed);
};

export function SupportInbox(){
  const [tickets,setTickets]=useState<Ticket[]>([]);
  const [selectedId,setSelectedId]=useState("");
  const [mobileDetailOpen,setMobileDetailOpen]=useState(false);
  const [filter,setFilter]=useState("open");
  const [category,setCategory]=useState("all");
  const [searchInput,setSearchInput]=useState("");
  const [search,setSearch]=useState("");
  const [reply,setReply]=useState("");
  const [nextStatus,setNextStatus]=useState("waiting_user");
  const [loading,setLoading]=useState(true);
  const [loadingMore,setLoadingMore]=useState(false);
  const [hasMore,setHasMore]=useState(false);
  const [nextOffset,setNextOffset]=useState(0);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const requestId=useRef(0);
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
      const params=new URLSearchParams({status:filter,offset:"0"});
      if(category!=="all")params.set("category",category);
      if(search)params.set("q",search);
      const response=await fetch(`/api/admin/support/tickets?${params.toString()}`,{cache:"no-store"});
      const data=await response.json();
      if(id!==requestId.current)return;
      if(!response.ok)throw new Error(data.error||"No se pudo cargar la bandeja.");
      const next=(data.tickets??[]) as Ticket[];
      setTickets(next);setHasMore(Boolean(data.hasMore));setNextOffset(Number(data.nextOffset??next.length));
      setSelectedId(current=>preferred&&next.some(ticket=>ticket.id===preferred)?preferred:next.some(ticket=>ticket.id===current)?current:next[0]?.id??"");
    }catch(cause){
      if(id!==requestId.current)return;
      setTickets([]);setHasMore(false);setNextOffset(0);
      setError(cause instanceof Error?cause.message:"No se pudo cargar soporte.");
    }finally{if(id===requestId.current)setLoading(false);}
  },[filter,search,category]);
  async function loadMore(){
    if(loadingMore||!hasMore)return;
    const id=requestId.current,offset=nextOffset;
    setLoadingMore(true);setError("");
    try{
      const params=new URLSearchParams({status:filter,offset:String(offset)});
      if(category!=="all")params.set("category",category);
      if(search)params.set("q",search);
      const response=await fetch(`/api/admin/support/tickets?${params.toString()}`,{cache:"no-store"});
      const data=await response.json();
      if(id!==requestId.current)return;
      if(!response.ok)throw new Error(data.error||"No se pudieron cargar más solicitudes.");
      setTickets(current=>{const known=new Set(current.map(ticket=>ticket.id));return [...current,...(data.tickets??[]).filter((ticket:Ticket)=>!known.has(ticket.id))];});
      setHasMore(Boolean(data.hasMore));setNextOffset(Number(data.nextOffset??offset));
    }catch(cause){if(id===requestId.current)setError(cause instanceof Error?cause.message:"No se pudieron cargar más solicitudes.");}
    finally{if(id===requestId.current)setLoadingMore(false);}
  }

  useEffect(()=>{void load();return()=>{requestId.current+=1;};},[load]);

  useEffect(()=>{
    const ticketId=selectedId;
    const id=++messageRequestId.current;
    if(!ticketId){setMessages([]);setMessagesHasMore(false);setMessagesNextOffset(0);setMessagesLoading(false);return;}
    setMessages([]);setMessagesHasMore(false);setMessagesNextOffset(0);setMessagesError("");setMessagesLoading(true);setMessagesLoadingMore(false);
    void (async()=>{
      try{
        const response=await fetch(`/api/admin/support/tickets/${ticketId}?offset=0`,{cache:"no-store"});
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
      const response=await fetch(`/api/admin/support/tickets/${ticketId}?offset=${offset}`,{cache:"no-store"});
      const data=await response.json() as MessagePage;
      if(id!==messageRequestId.current)return;
      if(!response.ok)throw new Error((data as unknown as {error?:string}).error||"No se pudieron cargar mensajes anteriores.");
      if(!Array.isArray(data.messages)||typeof data.hasMore!=="boolean"||!Number.isSafeInteger(data.nextOffset))throw new Error("La página recibida no es válida.");
      setMessages(current=>{const known=new Set(current.map(item=>item.id));return [...data.messages.filter(item=>!known.has(item.id)),...current];});
      setMessagesHasMore(data.hasMore);setMessagesNextOffset(data.nextOffset);
    }catch(cause){if(id===messageRequestId.current)setMessagesError(cause instanceof Error?cause.message:"No se pudieron cargar mensajes anteriores.");}
    finally{if(id===messageRequestId.current)setMessagesLoadingMore(false);}
  }

  function changeCategory(nextCategory:string){
    if(nextCategory===category||loading||busy)return;
    requestId.current+=1;setTickets([]);setSelectedId("");setHasMore(false);setNextOffset(0);setError("");setLoading(true);setLoadingMore(false);setCategory(nextCategory);
  }

  function applySearch(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const next=searchInput.trim();
    if(next===search){void load(selectedId);return;}
    requestId.current+=1;setTickets([]);setSelectedId("");setHasMore(false);setNextOffset(0);setError("");setLoading(true);setLoadingMore(false);setSearch(next);
  }
  function clearSearch(){
    setSearchInput("");
    if(!search){void load(selectedId);return;}
    requestId.current+=1;setTickets([]);setSelectedId("");setHasMore(false);setNextOffset(0);setError("");setLoading(true);setLoadingMore(false);setSearch("");
  }

  const selected=tickets.find(ticket=>ticket.id===selectedId)??null;
  async function respond(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(!selected)return;
    setBusy(true);setError("");setNotice("");
    try{
      const response=await fetch(`/api/admin/support/tickets/${selected.id}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({body:reply,status:nextStatus}),cache:"no-store"});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"No se pudo enviar la respuesta.");
      setReply("");setNotice("Respuesta y estado registrados.");setMessagesRefreshVersion(value=>value+1);await load(selected.id);
    }catch(cause){setError(cause instanceof Error?cause.message:"No se pudo responder.");}
    finally{setBusy(false);}
  }

  return <section className="mt-6 rounded-2xl border border-[#17232B]/10 bg-[#FAF9F6] p-5 sm:p-6" aria-busy={loading||loadingMore}>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><p className="text-xs font-bold uppercase tracking-[.16em] text-amber-700">Atención a titulares</p><h2 className="mt-1 font-display text-2xl font-semibold">Bandeja de soporte</h2><p className="mt-1 text-sm text-slate-500">Consultas privadas, respuestas y estados de seguimiento.</p></div>
      <div className="flex flex-wrap gap-2"><select aria-label="Filtrar por estado" value={filter} onChange={event=>{setMobileDetailOpen(false);setFilter(event.target.value);}} className="min-h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm"><option value="open">Abiertas</option><option value="in_progress">En revisión</option><option value="waiting_user">Esperando al titular</option><option value="resolved">Resueltas</option><option value="closed">Cerradas</option><option value="all">Todas</option></select><select aria-label="Tema" value={category} onChange={event=>changeCategory(event.target.value)} disabled={loading||busy} className="min-h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm disabled:opacity-50"><option value="all">Todos los temas</option><option value="account">Cuenta</option><option value="stories">Historias</option><option value="orders">Pedidos</option><option value="payments">Pagos</option><option value="technical">Problema técnico</option><option value="other">Otra consulta</option></select><button type="button" onClick={()=>void load(selectedId)} disabled={loading||busy} className="rounded-full border border-slate-200 px-3 text-xs font-semibold">Actualizar</button></div>
    </div>
    {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {notice&&<p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    <form onSubmit={applySearch} role="search" className="mt-4 flex flex-wrap items-end gap-2">
      <label className="min-w-[min(100%,16rem)] flex-1 text-xs font-semibold text-slate-600">Buscar por asunto<input aria-label="Buscar por asunto" type="search" maxLength={100} value={searchInput} onChange={event=>setSearchInput(event.target.value)} placeholder="Escribí parte del asunto" className="mt-1 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal"/></label>
      <button type="submit" disabled={loading||busy} className="min-h-11 rounded-full bg-[#17232B] px-5 text-xs font-semibold text-white disabled:opacity-50">Aplicar búsqueda</button>
      {(search||searchInput)&&<button type="button" onClick={clearSearch} disabled={loading||busy} className="min-h-11 rounded-full border border-slate-300 px-4 text-xs font-semibold text-slate-700 disabled:opacity-50">Limpiar</button>}
    </form>
    <div className="inmemori-support-master-detail mt-5 grid gap-4 lg:grid-cols-[minmax(260px,.8fr)_minmax(0,1.2fr)]">
      <div className={mobileDetailOpen?"inmemori-support-ticket-list hidden lg:block":"inmemori-support-ticket-list block"} aria-label="Solicitudes de soporte">
        {loading&&!tickets.length?<p className="text-sm text-slate-500">Cargando solicitudes…</p>:!tickets.length&&!error?<p className="rounded-xl bg-[#F4F0E8] p-4 text-sm text-slate-600">No hay solicitudes en este filtro.</p>:tickets.map(ticket=><button type="button" key={ticket.id} onClick={()=>{setSelectedId(ticket.id);setNextStatus(ticket.status==="open"?"in_progress":"waiting_user");setMobileDetailOpen(true);}} aria-pressed={selectedId===ticket.id} className={selectedId===ticket.id?"w-full rounded-xl border border-[#A66B4B] bg-[#F4F0E8] p-3 text-left":"w-full rounded-xl border border-slate-200 bg-white p-3 text-left"}><span className="block text-sm font-semibold">{ticket.subject}</span><span className="mt-1 block text-xs text-slate-500">{ticket.profiles?.full_name||"Titular"} · {ticket.profiles?.email||"Cuenta privada"}</span><span className="mt-1 block text-xs font-semibold text-amber-800">{labels[ticket.status]??ticket.status} · {date(ticket.last_activity_at)?<time dateTime={ticket.last_activity_at}>{date(ticket.last_activity_at)}</time>:"Actividad reciente sin fecha disponible"}</span></button>)}
        {hasMore&&<button type="button" onClick={()=>void loadMore()} disabled={loadingMore||loading} className="min-h-10 w-full rounded-full border border-slate-300 px-4 text-xs font-semibold disabled:opacity-50">{loadingMore?"Cargando…":"Cargar más solicitudes"}</button>}
        <p className="text-xs text-slate-500">{tickets.length} solicitudes cargadas.</p>
      </div>
      {selected&&<div className={!mobileDetailOpen?"inmemori-support-ticket-detail hidden lg:block min-w-0 rounded-xl border border-slate-200 bg-white p-4":"inmemori-support-ticket-detail block min-w-0 rounded-xl border border-slate-200 bg-white p-4"}><button type="button" className="inmemori-support-mobile-back mb-3 inline-flex min-h-10 items-center gap-2 rounded-full border border-[#4A5D4E]/20 px-4 text-xs font-semibold text-[#263A34] lg:hidden" onClick={()=>setMobileDetailOpen(false)}>← Volver a solicitudes</button><div className="border-b border-slate-100 pb-3"><h3 className="font-semibold">{selected.subject}</h3><p className="mt-1 text-xs text-slate-500">{selected.profiles?.full_name||"Titular"} · {selected.profiles?.email||"Cuenta privada"}</p><p className="mt-1 text-xs text-slate-500">Estado: {labels[selected.status]??selected.status} · Tema: {selected.category}</p></div>
        {messagesError&&<p role="alert" className="mt-3 text-xs text-red-700">{messagesError}</p>}
        {messagesLoading?<p className="py-4 text-sm text-slate-500">Cargando mensajes…</p>:<div className="max-h-[26rem] space-y-3 overflow-y-auto py-4">
          {messagesHasMore&&<button type="button" onClick={()=>void loadOlderMessages()} disabled={messagesLoadingMore} className="min-h-9 w-full rounded-full border border-slate-300 px-3 text-xs font-semibold disabled:opacity-50">{messagesLoadingMore?"Cargando…":"Cargar mensajes anteriores"}</button>}
          {messages.map(message=><article key={message.id} className={message.sender_role==="admin"?"ml-5 rounded-xl bg-[#F4F0E8] p-3":"mr-5 rounded-xl bg-slate-50 p-3"}><p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{message.sender_role==="admin"?"Equipo InMemori":"Titular"} · <time dateTime={message.created_at}>{date(message.created_at)??"Fecha no disponible"}</time></p><p className="mt-1 whitespace-pre-wrap text-sm leading-6">{message.body}</p></article>)}
          {!messages.length&&!messagesError&&<p className="text-sm text-slate-500">Todavía no hay mensajes en esta conversación.</p>}
        </div>}
        <form onSubmit={respond} className="space-y-3 border-t border-slate-100 pt-4"><label className="block text-xs font-semibold text-slate-600">Respuesta<textarea required maxLength={5000} rows={4} value={reply} onChange={event=>setReply(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal"/></label><label className="block text-xs font-semibold text-slate-600">Estado al responder<select value={nextStatus} onChange={event=>setNextStatus(event.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal"><option value="in_progress">En revisión</option><option value="waiting_user">Esperando al titular</option><option value="resolved">Resuelta</option><option value="closed">Cerrada</option></select></label><button disabled={busy||!reply.trim()} className="min-h-11 rounded-full bg-[#17232B] px-5 text-sm font-semibold text-white">{busy?"Enviando…":"Enviar respuesta y actualizar estado"}</button></form>
      </div>}
    </div>
    <p className="mt-4 text-xs text-slate-500">Las conversaciones y sus mensajes se cargan de forma incremental. El historial es append-only y no se puede editar ni borrar desde la interfaz.</p>
  </section>;
}
