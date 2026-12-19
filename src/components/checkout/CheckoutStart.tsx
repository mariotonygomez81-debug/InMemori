"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ShieldCheck } from "lucide-react";
import type { CommercialPlanSlug } from "@/lib/commercial";
import { clearCheckoutIdempotencyKey, getCheckoutIdempotencyKey } from "@/lib/payments/checkout-session";

export function CheckoutStart({ plan, name, priceArs }: {
  plan: CommercialPlanSlug; name: string; priceArs: number;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null);

  async function startCheckout() {
    setBusy(true);
    setError("");
    try {
      let stableKey = idempotencyKey;
      if (!stableKey) {
        try {
          stableKey = getCheckoutIdempotencyKey(plan, window.sessionStorage, () => crypto.randomUUID());
        } catch {
          stableKey = crypto.randomUUID();
        }
        setIdempotencyKey(stableKey);
      }
      if (!idempotencyKey) setIdempotencyKey(stableKey);
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan, idempotencyKey: stableKey })
      });
      const result = await response.json();
      if (response.status === 401) {
        router.push("/login?next=" + encodeURIComponent("/checkout/" + plan));
        return;
      }
      if (!response.ok || typeof result.checkout_url !== "string") {
        if (response.status === 409 && String(result.error ?? "").includes("ya fue pagada")) {
          try { clearCheckoutIdempotencyKey(plan, window.sessionStorage); } catch { /* storage may be unavailable */ }
          setIdempotencyKey(null);
        }
        throw new Error(result.error || "No se pudo iniciar el checkout.");
      }
      try { clearCheckoutIdempotencyKey(plan, window.sessionStorage); } catch { /* storage may be unavailable */ }
      setIdempotencyKey(null);
      window.location.assign(result.checkout_url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo iniciar el checkout.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-3xl border border-slate/10 bg-white p-6 shadow-sm sm:p-8">
      <p className="text-xs font-bold uppercase tracking-[.18em] text-gold">Checkout seguro</p>
      <h2 className="mt-3 font-display text-3xl font-semibold">Plan {name}</h2>
      <p className="mt-3 text-4xl font-semibold">{new Intl.NumberFormat("es-AR",{style:"currency",currency:"ARS",maximumFractionDigits:0}).format(priceArs)}</p>
      <p className="mt-2 text-sm text-slate/60">El importe se vuelve a calcular en el servidor. La orden queda pendiente hasta que Mercado Pago confirme el pago.</p>
      <div className="mt-6 flex items-start gap-3 rounded-2xl bg-alabaster p-4 text-sm leading-6 text-slate/70">
        <ShieldCheck className="mt-0.5 shrink-0 text-gold" size={20}/>
        <p>No compartimos datos de tarjeta con InMemori. La confirmación se valida consultando el pago directamente al proveedor.</p>
      </div>
      {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <button type="button" onClick={startCheckout} disabled={busy}
        className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-slate px-6 py-3 font-semibold text-white transition hover:bg-slate/90 disabled:cursor-wait disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-gold">
        {busy ? "Preparando orden..." : "Continuar a Mercado Pago"} {!busy && <ArrowRight size={18}/>}
      </button>
      <p className="mt-3 text-center text-xs text-slate/45">La orden y su referido quedan asociados de forma segura. No se generan comisiones hasta la aprobación verificada.</p>
    </section>
  );
}
