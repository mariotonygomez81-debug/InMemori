"use client";

import { useEffect, useState } from "react";

export function ReferralCapture() {
  const [message, setMessage] = useState("");
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("ref");
    if (!code) return;
    let active = true;
    fetch("/api/referrals/capture", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, plan: params.get("plan") ?? "esencial" })
    }).then(async (response) => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "No se pudo validar el referido.");
      if (active) setMessage("Beneficio de aliado reconocido para esta visita.");
    }).catch((error: unknown) => {
      if (active) setMessage(error instanceof Error ? error.message : "No se pudo validar el referido.");
    });
    return () => { active = false; };
  }, []);
  return message ? <p role="status" aria-live="polite" className="sr-only">{message}</p> : null;
}
