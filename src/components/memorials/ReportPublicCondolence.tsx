"use client";

import { useState, type FormEvent } from "react";

const reasons = [
  ["spam","Spam o publicidad no solicitada"],
  ["harassment","Acoso, amenazas o lenguaje abusivo"],
  ["personal_information","Datos personales expuestos"],
  ["impersonation","Suplantación de identidad"],
  ["other","Otro motivo"]
] as const;

export function ReportPublicCondolence({ slug, condolenceId }: { slug: string; condolenceId: string }) {
  const [open,setOpen]=useState(false);
  const [reason,setReason]=useState<(typeof reasons)[number][0]>("spam");
  const [details,setDetails]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [reportKey,setReportKey]=useState<string|null>(null);
  const storageKey=`inmemori:condolence-report:${slug}:${condolenceId}`;

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(busy)return;
    setBusy(true);setError("");setNotice("");
    let key=reportKey;
    if(!key){
      try{key=sessionStorage.getItem(storageKey);}catch{/* session storage may be unavailable */}
      if(!key||!/^[0-9a-f-]{36}$/i.test(key))key=crypto.randomUUID();
      setReportKey(key);
      try{sessionStorage.setItem(storageKey,key);}catch{/* keep key in component state */}
    }
    try{
      const response=await fetch(`/api/public/memorials/${encodeURIComponent(slug)}/condolence-reports`,{
        method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",
        body:JSON.stringify({condolenceId,reportKey:key,reason,details})
      });
      const data: {error?:string;received?:boolean}=await response.json();
      if(!response.ok||!data.received){if(response.status===409){setReportKey(null);try{sessionStorage.removeItem(storageKey);}catch{/* ignore unavailable storage */}}throw new Error(data.error||"No se pudo recibir la denuncia.");}
      setNotice("Gracias. Recibimos la denuncia para revisión de la plataforma.");
      setOpen(false);setDetails("");setReportKey(null);
      try{sessionStorage.removeItem(storageKey);}catch{/* ignore unavailable storage */}
    }catch(cause){
      setError(cause instanceof Error?cause.message:"No se pudo recibir la denuncia. Intentá nuevamente.");
    }finally{setBusy(false);}
  }

  return <div className="mt-3 border-t border-slate-200/70 pt-3">
    {!open ? <button type="button" onClick={()=>{setOpen(true);setError("");setNotice("");}} className="min-h-9 rounded-lg px-2 text-xs font-semibold text-slate-500 underline decoration-slate-300 underline-offset-4 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-700">Denunciar este mensaje</button> :
      <form onSubmit={submit} className="space-y-3 rounded-xl bg-white p-3" aria-label="Denunciar mensaje público">
        <label className="block text-xs font-semibold text-slate-700">Motivo de la denuncia
          <select value={reason} onChange={event=>setReason(event.target.value as typeof reason)} disabled={busy} className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm">
            {reasons.map(([value,label])=><option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="block text-xs font-semibold text-slate-700">Detalles adicionales (opcional)
          <textarea value={details} onChange={event=>setDetails(event.target.value)} maxLength={500} rows={3} disabled={busy} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" placeholder="Contanos brevemente qué deberíamos revisar."/>
          <span className="mt-1 block text-right font-normal text-slate-500">{details.length}/500</span>
        </label>
        {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={busy} className="min-h-10 rounded-full bg-[#17232B] px-4 text-xs font-semibold text-white disabled:opacity-50">{busy?"Enviando…":"Enviar denuncia"}</button>
          <button type="button" disabled={busy} onClick={()=>setOpen(false)} className="min-h-10 rounded-full border border-slate-300 px-4 text-xs font-semibold text-slate-700">Cancelar</button>
        </div>
      </form>}
    {notice&&<p role="status" className="mt-2 text-xs text-emerald-800">{notice}</p>}
  </div>;
}
