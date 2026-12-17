"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function ClaimCounterIntake({ token }: { token: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function claimAndCheckout() {
    setBusy(true); setError("");
    try {
      const claimResponse = await fetch("/api/partner/claim-intake", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ token })
      });
      const claim = await claimResponse.json();
      if (!claimResponse.ok) throw new Error(claim.error || "No se pudo reclamar el pedido.");
      const checkoutResponse = await fetch("/api/checkout", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ plan: claim.plan, idempotencyKey: claim.checkoutIdempotencyKey })
      });
      const checkout = await checkoutResponse.json();
      if (!checkoutResponse.ok || typeof checkout.checkout_url !== "string") {
        throw new Error(checkout.error || "El pedido quedó vinculado a tu cuenta, pero no se pudo iniciar el checkout. Podés volver a intentarlo desde esta misma página.");
      }
      window.location.assign(checkout.checkout_url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo continuar.");
    } finally { setBusy(false); }
  }

  return (
    <section className="rounded-3xl border border-slate/10 bg-white p-7 shadow-sm sm:p-9">
      <p className="text-xs font-bold uppercase tracking-[.18em] text-gold">Pedido de aliado</p>
      <h1 className="mt-3 font-display text-3xl font-semibold">Continuá tu pedido InMemori</h1>
      <p className="mt-3 text-sm leading-6 text-slate/65">Al continuar, el pedido se vinculará a tu cuenta y se preparará el checkout con el plan y el importe definidos por InMemori. El aliado no recibe tus datos de acceso ni los datos de tu tarjeta.</p>
      {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <button type="button" onClick={claimAndCheckout} disabled={busy}
        className="mt-6 flex min-h-12 w-full items-center justify-center rounded-full bg-slate px-5 py-3 font-semibold text-white disabled:opacity-60">
        {busy ? "Vinculando pedido…" : "Vincular y continuar al checkout"}
      </button>
      <p className="mt-4 text-xs text-slate/45">El enlace vence y solo puede reclamarse una vez. Si ya lo reclamaste con esta misma cuenta, podés reintentar sin duplicar la orden.</p>
    </section>
  );
}
