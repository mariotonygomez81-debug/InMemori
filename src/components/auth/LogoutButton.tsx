"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function logout() {
    setBusy(true);
    setErrorMessage("");
    try {
      const { error } = await createClient().auth.signOut();
      if (error) {
        setErrorMessage("No se pudo cerrar la sesión. Revisá la conexión e intentá nuevamente.");
        return;
      }
      router.replace("/login");
      router.refresh();
    } catch {
      setErrorMessage("No se pudo cerrar la sesión. Revisá la conexión e intentá nuevamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button type="button" onClick={logout} disabled={busy} className="rounded-full border border-slate/15 px-4 py-2 text-sm font-semibold transition hover:border-gold disabled:opacity-60">
        {busy ? "Saliendo..." : "Cerrar sesión"}
      </button>
      {errorMessage && <p className="mt-2 text-xs text-red-700" role="alert">{errorMessage}</p>}
    </div>
  );
}
