"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ReportPublicCondolence } from "@/components/memorials/ReportPublicCondolence";

export type PublicCondolence = {
  id: string; author_name: string; message: string; created_at: string; candle_lit: boolean;
};

export default function PublicCondolenceBook({
  slug,messages,acceptingMessages,initialHasMore=false,initialNextOffset=messages.length
}: {slug:string;messages:PublicCondolence[];acceptingMessages:boolean;initialHasMore?:boolean;initialNextOffset?:number}) {
  const [visibleMessages,setVisibleMessages]=useState(messages);
  const [hasMore,setHasMore]=useState(initialHasMore);
  const [nextOffset,setNextOffset]=useState(initialNextOffset);
  const [loadingMore,setLoadingMore]=useState(false);
  const [loadMoreError,setLoadMoreError]=useState("");
  const pageRequest=useRef(0);
  useEffect(()=>{
    pageRequest.current+=1;
    setVisibleMessages(messages);
    setHasMore(initialHasMore);
    setNextOffset(initialNextOffset);
    setLoadMoreError("");
  },[slug,messages,initialHasMore,initialNextOffset]);
  const [authorName,setAuthorName]=useState("");
  const [message,setMessage]=useState("");
  const [lightCandle,setLightCandle]=useState(false);
  const [website,setWebsite]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [submissionKey,setSubmissionKey]=useState<string|null>(null);
  const [uncertain,setUncertain]=useState(false);
  const storageKey=`inmemori:condolence-submission:${slug}`;

  async function loadMore() {
    if (loadingMore || !hasMore) return;
    const requestId=++pageRequest.current;
    setLoadingMore(true);setLoadMoreError("");
    try {
      const response=await fetch(`/api/public/memorials/${encodeURIComponent(slug)}/condolences?offset=${nextOffset}`,{cache:"no-store"});
      const data:unknown=await response.json();
      if(requestId!==pageRequest.current)return;
      if(!response.ok||!data||typeof data!=="object") {
        const detail=data&&typeof data==="object"&&"error" in data&&typeof data.error==="string"?data.error:"No se pudieron cargar más mensajes.";
        throw new Error(detail);
      }
      const payload=data as {messages?:unknown;hasMore?:unknown;nextOffset?:unknown};
      if(!Array.isArray(payload.messages)||typeof payload.hasMore!=="boolean"||
        !Number.isSafeInteger(payload.nextOffset)||Number(payload.nextOffset)<nextOffset||
        !payload.messages.every((item:unknown)=>!!item&&typeof item==="object"&&
          typeof (item as PublicCondolence).id==="string"&&typeof (item as PublicCondolence).author_name==="string"&&
          typeof (item as PublicCondolence).message==="string"&&typeof (item as PublicCondolence).created_at==="string"&&
          typeof (item as PublicCondolence).candle_lit==="boolean")) {
        throw new Error("La respuesta de mensajes está incompleta. Volvé a intentar.");
      }
      const incoming=payload.messages as PublicCondolence[];
      setVisibleMessages(current=>{
        const known=new Set(current.map(item=>item.id));
        return [...current,...incoming.filter(item=>!known.has(item.id))];
      });
      setHasMore(payload.hasMore);
      setNextOffset(Number(payload.nextOffset));
    } catch(cause) {
      if(requestId===pageRequest.current)setLoadMoreError(cause instanceof Error?cause.message:"No se pudieron cargar más mensajes.");
    } finally {
      if(requestId===pageRequest.current)setLoadingMore(false);
    }
  }

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);setError("");setNotice("");
    let key=submissionKey;
    if (!key) {
      try { key=sessionStorage.getItem(storageKey); } catch { /* memory-only fallback */ }
      if (!key || !/^[0-9a-f-]{36}$/i.test(key)) key=crypto.randomUUID();
      setSubmissionKey(key);
      try { sessionStorage.setItem(storageKey,key); } catch { /* keep the key in component state */ }
    }
    try {
      const response=await fetch(`/api/public/memorials/${encodeURIComponent(slug)}/condolences`,{
        method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",
        body:JSON.stringify({authorName,message,lightCandle,website,submissionKey:key})
      });
      let result: {error?:string};
      try { result=await response.json() as {error?:string}; }
      catch {
        setUncertain(true);
        setError("No pudimos confirmar la respuesta. Reenviá el mismo mensaje para comprobarlo sin duplicarlo.");
        return;
      }
      if(!response.ok) {
        if(response.status>=500) {
          setUncertain(true);
          setError("No pudimos confirmar si el mensaje quedó recibido. Reenviá el mismo contenido para comprobarlo sin duplicarlo.");
          return;
        }
        setSubmissionKey(null);setUncertain(false);
        try { sessionStorage.removeItem(storageKey); } catch { /* storage may be unavailable */ }
        setError(result.error||"No se pudo enviar el mensaje.");
        return;
      }
      setSubmissionKey(null);setUncertain(false);
      try { sessionStorage.removeItem(storageKey); } catch { /* storage may be unavailable */ }
      setAuthorName("");setMessage("");setLightCandle(false);setWebsite("");
      setNotice("Tu mensaje fue recibido. La familia lo revisará antes de publicarlo.");
    } catch {
      setUncertain(true);
      setError("No pudimos confirmar si el mensaje quedó recibido. Reenviá el mismo contenido para comprobarlo sin duplicarlo.");
    } finally {setBusy(false);}
  }

  return <section className="mx-auto mt-12 max-w-2xl rounded-2xl border border-amber-200 bg-white p-5 sm:p-7" aria-labelledby="condolence-book-title">
    <p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-700">Un espacio para acompañar</p>
    <h2 id="condolence-book-title" className="mt-1 font-display text-2xl font-semibold">Libro de condolencias</h2>
    <p className="mt-2 text-sm leading-6 text-slate-600">Compartí un recuerdo o unas palabras de afecto. Cada mensaje es revisado por la familia antes de hacerse público.</p>
    {visibleMessages.length>0 ? <ul className="mt-5 space-y-3">{visibleMessages.map((item,index)=><li key={item.id} className="rounded-xl border border-slate-200 bg-[#FAF9F6] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold text-slate-900">{item.author_name}</p>
        {item.candle_lit && <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900" aria-label="Vela virtual encendida">🕯️ Vela encendida</span>}</div>
      <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-slate-700">{item.message}</p>
      <p className="mt-2 text-xs text-slate-500">{new Intl.DateTimeFormat("es-AR",{dateStyle:"medium"}).format(new Date(item.created_at))}</p>
      <ReportPublicCondolence slug={slug} condolenceId={item.id}/>
    </li>)}</ul> : <p className="mt-5 rounded-xl bg-[#FAF9F6] p-4 text-sm text-slate-600">Todavía no hay mensajes publicados. Podés ser la primera persona en dejar unas palabras.</p>}
    {hasMore && <div className="mt-4">
      <button type="button" onClick={()=>void loadMore()} disabled={loadingMore} className="min-h-11 w-full rounded-full border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-800 disabled:opacity-50">
        {loadingMore ? "Cargando mensajes…" : "Cargar más mensajes"}
      </button>
      {loadMoreError && <p role="alert" className="mt-2 text-sm text-red-700">{loadMoreError}</p>}
    </div>}
    {acceptingMessages ? <form onSubmit={submit} className="mt-6 space-y-4 border-t border-slate-100 pt-5">
      <h3 className="font-semibold">Dejá tu mensaje</h3>
      {uncertain && <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Conservamos el mismo identificador de envío. No cambies el contenido: el reintento recupera la solicitud anterior si ya fue recibida.</p>}
      <div><label htmlFor="condolence-author" className="mb-1 block text-sm font-medium">Tu nombre</label>
        <input id="condolence-author" required minLength={2} maxLength={80} value={authorName} disabled={busy||uncertain} onChange={e=>setAuthorName(e.target.value)} autoComplete="name" className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-100"/></div>
      <div><label htmlFor="condolence-message" className="mb-1 block text-sm font-medium">Mensaje</label>
        <textarea id="condolence-message" required minLength={1} maxLength={1000} rows={4} value={message} disabled={busy||uncertain} onChange={e=>setMessage(e.target.value)} className="w-full resize-y rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-100" aria-describedby="condolence-message-count"/>
        <p id="condolence-message-count" className="mt-1 text-right text-xs text-slate-500">{message.length}/1000</p></div>
      <label className="flex items-start gap-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
        <input type="checkbox" checked={lightCandle} disabled={busy||uncertain} onChange={e=>setLightCandle(e.target.checked)} className="mt-1 h-4 w-4 accent-amber-700"/>
        <span><strong>Encender una vela virtual</strong><span className="mt-1 block text-xs">La vela quedará asociada a tu mensaje y solo se mostrará si la familia lo aprueba.</span></span>
      </label>
      <div aria-hidden="true" className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden">
        <label htmlFor="condolence-website">Dejá este campo vacío</label>
        <input id="condolence-website" tabIndex={-1} autoComplete="off" value={website} onChange={e=>setWebsite(e.target.value)}/>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      <button type="submit" disabled={busy||authorName.trim().length<2||!message.trim()} className="w-full rounded-full bg-[#0F172A] px-5 py-3 text-sm font-semibold text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50">{busy?"Enviando…":uncertain?"Reintentar envío seguro":"Enviar para revisión"}</button>
    </form> : <p className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">La familia no habilitó nuevos mensajes en este momento.</p>}
  </section>;
}
