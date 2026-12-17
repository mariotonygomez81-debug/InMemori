"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

export default function PreviewClaimPage() {
  const params = useSearchParams();
  const router = useRouter();
  const id = params.get("id");
  const [error, setError] = useState("");
  useEffect(() => {
    if (!id) { setError("No se indicó qué vista previa vincular."); return; }
    fetch(`/api/preview-drafts/${id}/claim`, { method: "POST" }).then(async response => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "No se pudo vincular el homenaje.");
      router.replace(`/dashboard/memorials/${result.memorial_id}`);
      router.refresh();
    }).catch(cause => setError(cause instanceof Error ? cause.message : "No se pudo vincular el homenaje."));
  }, [id, router]);
  return <main className="grid min-h-screen place-items-center px-5"><div className="max-w-md text-center"><h1 className="font-display text-3xl font-semibold">Guardando tu homenaje</h1>{error ? <><p role="alert" className="mt-3 text-sm text-red-700">{error}</p><Link href="/" className="mt-5 inline-block font-semibold text-amber-800">Volver a InMemori</Link></> : <p className="mt-3 text-sm text-slate/60">Estamos vinculando el borrador y sus fotografías a tu cuenta...</p>}</div></main>;
}
