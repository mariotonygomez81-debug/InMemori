"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function logout() {
    setBusy(true);
    const { error } = await createClient().auth.signOut();
    setBusy(false);
    if (!error) {
      router.replace("/login");
      router.refresh();
    }
  }

  return <button type="button" onClick={logout} disabled={busy} className="rounded-full border border-slate/15 px-4 py-2 text-sm font-semibold transition hover:border-gold disabled:opacity-60">{busy ? "Saliendo..." : "Cerrar sesión"}</button>;
}
