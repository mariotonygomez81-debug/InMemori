"use client";

import { useState } from "react";

export function BiographyAiEditor({ memorialId, initialSource, initialBiography, consentAt }: {
  memorialId: string; initialSource: string | null; initialBiography: string | null; consentAt: string | null;
}) {
  const [source, setSource] = useState(initialSource ?? "");
  const [biography, setBiography] = useState(initialBiography ?? "");
  const [consent, setConsent] = useState(Boolean(consentAt));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function generate() {
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(`/api/memorials/${memorialId}/biography-ai`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceBiography: source, consent })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "No se pudo generar la biografía.");
      setBiography(result.biography); setMessage("Borrador generado. Revisalo y editá lo que quieras antes de guardarlo.");
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo generar la biografía."); }
    finally { setBusy(false); }
  }

  async function save() {
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(`/api/memorials/${memorialId}/biography-ai`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ biography })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "No se pudo guardar la biografía.");
      setMessage("Biografía revisada guardada en el borrador privado.");
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo guardar la biografía."); }
    finally { setBusy(false); }
  }

  return <section className="mt-8 border-t border-slate/10 pt-7" aria-labelledby="biography-ai-title">
    <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#D97706]">Paso 2 · Historia</p>
    <h2 id="biography-ai-title" className="mt-1 font-display text-2xl font-semibold">Biografía emotiva asistida por IA</h2>
    <p className="mt-2 text-sm leading-6 text-slate-600">Compartí recuerdos y datos reales. La IA propone una redacción; vos conservás el control y decidís qué guardar.</p>
    <label className="mt-5 block text-sm font-semibold">Historia y recuerdos aportados por la familia
      <textarea value={source} onChange={event => setSource(event.target.value)} rows={6} maxLength={5000} className="mt-2 w-full rounded-xl border border-slate/15 bg-white p-3 font-normal" placeholder="Contanos cómo era, qué disfrutaba, qué momentos quieren recordar..." />
      <span className="mt-1 block text-xs font-normal text-slate-500">{source.length}/5000 caracteres · mínimo 30</span>
    </label>
    <label className="mt-4 flex items-start gap-3 text-sm leading-5">
      <input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} className="mt-1" />
      <span>Autorizo expresamente a InMemori a enviar este texto al proveedor de IA configurado para redactar una propuesta de biografía. Entiendo que puedo editarla antes de guardarla.</span>
    </label>
    <button type="button" disabled={busy || !consent || source.trim().length < 30} onClick={generate} className="mt-4 rounded-full bg-[#0F172A] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">
      {busy ? "Procesando..." : "Redactar historia con IA"}
    </button>
    <label className="mt-6 block text-sm font-semibold">Propuesta editable
      <textarea value={biography} onChange={event => setBiography(event.target.value)} rows={8} maxLength={6000} className="mt-2 w-full rounded-xl border border-slate/15 bg-white p-3 font-normal" placeholder="La propuesta aparecerá aquí para que puedas revisarla y editarla..." />
      <span className="mt-1 block text-xs font-normal text-slate-500">{biography.length}/6000 caracteres</span>
    </label>
    <button type="button" disabled={busy || biography.trim().length < 30} onClick={save} className="mt-4 rounded-full border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-800 disabled:opacity-50">Guardar biografía revisada</button>
    {message && <p role="status" className="mt-3 text-sm text-emerald-700">{message}</p>}
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    <p className="mt-4 text-xs leading-5 text-slate-500">El texto original se conserva por separado. No se publica el homenaje ni se inicia el render desde este paso.</p>
  </section>;
}
