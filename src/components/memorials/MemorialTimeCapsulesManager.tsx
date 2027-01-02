"use client";

import TimeCapsuleMedia from "./TimeCapsuleMedia";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";

type Capsule = {
  id:string; title:string; message:string; unlock_date:string;
  release_status:"locked"|"released"|"withdrawn"; public_release_enabled:boolean;
  public_consent_at:string|null; released_at:string|null; created_at:string; updated_at:string;
};
type Payload = { capsules:Capsule[]; published:boolean };
const dateLabel=(value:string)=>new Intl.DateTimeFormat("es-AR",{dateStyle:"medium",timeStyle:"short"}).format(new Date(value));
const localInput=(value:string)=>{const date=new Date(value);return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);};

export default function MemorialTimeCapsulesManager({memorialId,published}:{memorialId:string;published:boolean}) {
  const [capsules,setCapsules]=useState<Capsule[]|null>(null);
  const [loaded,setLoaded]=useState(false);
  const [loadedMemorialId,setLoadedMemorialId]=useState<string|null>(null);
  const requestVersion=useRef(0);
  const activeMemorialId=useRef<string|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [title,setTitle]=useState("");
  const [body,setBody]=useState("");
  const [unlockAt,setUnlockAt]=useState("");
  const [editing,setEditing]=useState<string|null>(null);

  const refresh=useCallback(async()=>{
    if(activeMemorialId.current!==memorialId)return false;
    const requestedMemorialId=memorialId;
    const version=++requestVersion.current;
    setError("");
    try{
      const response=await fetch(`/api/memorials/${requestedMemorialId}/time-capsules`,{cache:"no-store"});
      const data=await response.json();
      if(version!==requestVersion.current||activeMemorialId.current!==requestedMemorialId)return false;
      if(!response.ok)throw new Error(data.error||"No se pudieron cargar las cápsulas.");
      if(!data||!Array.isArray(data.capsules))throw new Error("La respuesta de cápsulas no es válida.");
      setCapsules(data.capsules as Capsule[]);
      setLoadedMemorialId(requestedMemorialId);
      return true;
    }catch(e){
      // Keep the last confirmed snapshot visible if a post-mutation refresh fails.
      if(version!==requestVersion.current||activeMemorialId.current!==requestedMemorialId)return false;
      setError(e instanceof Error?e.message:"No se pudieron cargar las cápsulas.");
      setLoadedMemorialId(requestedMemorialId);
      return false;
    }finally{
      if(version===requestVersion.current&&activeMemorialId.current===requestedMemorialId)setLoaded(true);
    }
  },[memorialId]);
  useEffect(()=>{
    activeMemorialId.current=memorialId;
    requestVersion.current+=1;
    setCapsules(null);
    setLoaded(false);
    setLoadedMemorialId(null);
    setBusy(false);
    setError("");
    setMessage("");
    resetForm();
    void refresh();
    return ()=>{
      requestVersion.current+=1;
      if(activeMemorialId.current===memorialId)activeMemorialId.current=null;
    };
  },[refresh,memorialId]);

  async function act(method:string,bodyData:unknown,success:string):Promise<boolean> {
    const requestedMemorialId=memorialId;
    setBusy(true);setError("");setMessage("");
    try{
      const response=await fetch(`/api/memorials/${requestedMemorialId}/time-capsules`,{method,headers:{"Content-Type":"application/json"},body:JSON.stringify(bodyData),cache:"no-store"});
      const data=await response.json();
      if(activeMemorialId.current!==requestedMemorialId)return false;
      if(!response.ok)throw new Error(data.error||"No se pudo completar la operación.");
      // The mutation is confirmed by the server; a failed follow-up read must not
      // turn it into a retryable failure (especially for capsule creation).
      setMessage(success);
      await refresh();
      return true;
    }catch(e){
      if(activeMemorialId.current===requestedMemorialId)setError(e instanceof Error?e.message:"No se pudo completar la operación.");
      return false;
    }finally{
      if(activeMemorialId.current===requestedMemorialId)setBusy(false);
    }
  }
  function resetForm(){setTitle("");setBody("");setUnlockAt("");setEditing(null);}
  async function submit(e:FormEvent){
    e.preventDefault();
    if(!title.trim()||!unlockAt)return;
    const date=new Date(unlockAt);
    if(!Number.isFinite(date.getTime())){setError("Elegí una fecha y hora válida.");return;}
    const saved=editing
      ? await act("PATCH",{capsuleId:editing,title,message:body,unlockDate:date.toISOString()},"Cápsula actualizada.")
      : await act("POST",{title,message:body,unlockDate:date.toISOString()},"Cápsula creada y guardada en privado.");
    if(saved)resetForm();
  }
  if(!loaded||loadedMemorialId!==memorialId)return <section className="mt-4 rounded-xl border border-slate-200 p-4 text-sm text-slate-500">Cargando cápsulas del tiempo…</section>;
  if(!capsules)return <section className="mt-4 rounded-xl border border-red-200 bg-white p-4 text-sm text-red-800" role="alert">
    <p>{error||"No se pudieron cargar las cápsulas del tiempo."}</p>
    <button type="button" onClick={()=>{void refresh();}} className="mt-3 rounded-full border border-red-300 px-4 py-2 font-semibold">Reintentar lectura</button>
  </section>;
  return <section className="mt-4 rounded-xl border border-amber-200 bg-white p-4 sm:p-5" aria-labelledby={`capsules-title-${memorialId}`}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h4 id={`capsules-title-${memorialId}`} className="font-semibold">Cápsulas del tiempo</h4><p className="mt-1 text-xs text-slate-500">Hasta 10 cápsulas por homenaje · Solo el titular puede leerlas antes de su apertura.</p></div>
      <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">{capsules.length}/10</span>
    </div>
    <div className="mt-3 rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-600">
      La fecha de apertura se verifica en el servidor. La publicación es independiente: cada cápsula requiere tu autorización expresa y el homenaje debe seguir publicado. Si retirás el perfil, se revocan las publicaciones de sus cápsulas.
    </div>
    {error&&<p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    {message&&<p role="status" className="mt-3 text-sm text-emerald-700">{message}</p>}
    <form onSubmit={submit} className="mt-4 grid gap-3">
      <h5 className="text-sm font-semibold">{editing?"Editar cápsula":"Crear una cápsula privada"}</h5>
      <label className="text-xs font-medium text-slate-600">Título
        <input value={title} onChange={e=>setTitle(e.target.value)} maxLength={100} required disabled={busy} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="Un mensaje para el futuro"/>
      </label>
      <label className="text-xs font-medium text-slate-600">Mensaje
        <textarea value={body} onChange={e=>setBody(e.target.value)} maxLength={5000} rows={4} disabled={busy} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="Opcional: escribí un mensaje o agregá recuerdos multimedia."/>
        <span className="mt-1 block text-xs leading-5 text-slate-500">Podés guardar solo fotos, vídeos, audios o PDF y añadirlos después de crear la cápsula.</span>\n        <span className="mt-1 block text-right text-[11px] text-slate-400">{body.length}/5000</span>
      </label>
      <label className="text-xs font-medium text-slate-600">Fecha y hora de apertura (hora local)
        <input type="datetime-local" value={unlockAt} onChange={e=>setUnlockAt(e.target.value)} required disabled={busy} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
      </label>
      <div className="flex flex-wrap gap-2">
        <button disabled={busy||!title.trim()||!unlockAt||(!editing&&capsules.length>=10)} className="rounded-full bg-[#0F172A] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-40">{busy?"Guardando…":editing?"Guardar cambios":"Guardar en privado"}</button>
        {editing&&<button type="button" disabled={busy} onClick={resetForm} className="rounded-full border border-slate-300 px-4 py-2.5 text-sm">Cancelar edición</button>}
      </div>
    </form>
    {capsules.length>0&&<ul className="mt-5 space-y-3">{capsules.map(capsule=><li key={capsule.id} className="rounded-xl border border-slate-200 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2"><div><h5 className="font-semibold">{capsule.title}</h5><p className="mt-1 text-xs text-slate-500">Apertura: {dateLabel(capsule.unlock_date)}</p></div>
        <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${capsule.release_status==="released"?"bg-emerald-50 text-emerald-800":capsule.release_status==="withdrawn"?"bg-slate-100 text-slate-600":"bg-amber-50 text-amber-800"}`}>{capsule.release_status==="released"?"Liberada":capsule.release_status==="withdrawn"?"Retirada":"Privada / programada"}</span>
      </div>
      {capsule.message && <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">{capsule.message}</p>}{!capsule.message && <p className="mt-3 text-xs text-slate-500">Cápsula multimedia sin mensaje escrito.</p>}
      <TimeCapsuleMedia memorialId={memorialId} capsuleId={capsule.id} disabled={busy || capsule.release_status !== "locked"}/>
      <div className="mt-4 rounded-lg bg-slate-50 p-3">
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={capsule.public_release_enabled} disabled={busy||!published} onChange={e=>{
            const enabled=e.target.checked;
            if(!enabled&&!window.confirm("Se retirará el consentimiento público de esta cápsula. ¿Continuar?"))return;
            if(enabled&&!window.confirm("Autorizás que este mensaje sea visible públicamente después de la fecha programada, mientras el homenaje permanezca publicado. ¿Confirmás?"))return;
            void act("PATCH",{action:"publicConsent",capsuleId:capsule.id,enabled},enabled?"Consentimiento público registrado.":"La cápsula volvió a quedar privada.");
          }}/>
          <span><strong>Autorizar publicación al llegar la fecha</strong><span className="block text-xs text-slate-500">{published?"Desactivado por defecto. Requiere tu consentimiento para cada cápsula.":"El homenaje no está publicado; no se puede autorizar una cápsula pública."}</span></span>
        </label>
      </div>
      <div className="mt-3 flex flex-wrap gap-4 text-xs font-semibold">
        {capsule.release_status!=="released"&&<button type="button" disabled={busy} onClick={()=>{setEditing(capsule.id);setTitle(capsule.title);setBody(capsule.message);setUnlockAt(localInput(capsule.unlock_date));}} className="text-amber-800 underline">Editar</button>}
        <button type="button" disabled={busy} onClick={()=>{if(window.confirm("Eliminar definitivamente esta cápsula?"))void act("DELETE",{capsuleId:capsule.id},"Cápsula eliminada.");}} className="text-red-700 underline">Eliminar</button>
      </div>
    </li>)}</ul>}
    {capsules.length===0&&<p className="mt-4 text-sm text-slate-500">Todavía no creaste cápsulas. Los mensajes nuevos comienzan siempre en privado.</p>}
  </section>;
}
