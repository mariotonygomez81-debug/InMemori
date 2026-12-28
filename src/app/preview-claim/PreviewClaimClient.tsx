"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export function PreviewClaimClient({ id }: { id: string | null }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [retryAttempt, setRetryAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    if (!id) { setError("No se indicó qué vista previa vincular."); setLoading(false); return () => { active = false; }; }
    setLoading(true);
    setError("");
    fetch(`/api/preview-drafts/${id}/claim`, { method: "POST" }).then(async response => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "No se pudo vincular el homenaje.");
      if (!active) return;
      router.replace(`/dashboard/memorials/${result.memorial_id}`);
      router.refresh();
    }).catch(cause => { if (active) setError(cause instanceof Error ? cause.message : "No se pudo vincular el homenaje."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, retryAttempt, router]);
  return <main className="grid min-h-screen place-items-center px-5"><div className="max-w-md text-center"><h1 className="font-display text-3xl font-semibold">Guardando tu homenaje</h1>{error ? <><p role="alert" className="mt-3 text-sm text-red-700">{error}</p><button type="button" disabled={loading || !id} onClick={() => setRetryAttempt(attempt => attempt + 1)} className="mt-5 rounded-full bg-slate px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{loading ? "Reintentando..." : "Reintentar vinculación"}</button><Link href="/" className="mt-5 ml-3 inline-block font-semibold text-amber-800">Volver a InMemori</Link></> : <p className="mt-3 text-sm text-slate/60">{loading ? "Estamos vinculando el borrador y sus fotografías a tu cuenta..." : "La vinculación está pendiente."}</p>}</div></main>;
}
