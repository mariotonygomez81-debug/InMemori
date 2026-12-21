"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export function PasswordRecoveryForm({ mode }: { mode: "request" | "update" }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    try {
      const supabase = createClient();
      if (mode === "request") {
        const normalizedEmail = email.trim().toLowerCase();
        if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(normalizedEmail)) throw new Error("Ingresá un correo electrónico válido.");
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent("/reset-password")}`
        });
        if (resetError) throw resetError;
        setMessage("Si existe una cuenta asociada a ese correo, vas a recibir un enlace para restablecer la contraseña.");
      } else {
        if (password.length < 8) throw new Error("La contraseña debe tener al menos 8 caracteres.");
        if (password !== confirmation) throw new Error("Las contraseñas no coinciden.");
        const { error: updateError } = await supabase.auth.updateUser({ password });
        if (updateError) throw updateError;
        setMessage("Tu contraseña fue actualizada. Ya podés ingresar con ella.");
        window.setTimeout(() => { router.replace("/login"); router.refresh(); }, 900);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo completar la operación.");
    } finally { setBusy(false); }
  }

  return <main className="grid min-h-screen place-items-center bg-[#FAF9F6] px-5 py-12">
    <section className="w-full max-w-md rounded-3xl border border-slate/10 bg-white p-7 shadow-xl shadow-slate/5 sm:p-9">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-700">Cuenta InMemori</p>
      <h1 className="mt-3 font-display text-3xl font-semibold">{mode === "request" ? "Recuperar acceso" : "Crear nueva contraseña"}</h1>
      <p className="mt-2 text-sm leading-6 text-slate/60">{mode === "request" ? "Te enviaremos un enlace seguro al correo asociado a tu cuenta." : "Elegí una contraseña nueva para volver a tu espacio InMemori."}</p>
      <form onSubmit={submit} className="mt-7 space-y-4">
        {mode === "request" ? <label className="block text-sm font-medium">Correo electrónico<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} className="mt-2 w-full rounded-xl border border-slate/15 bg-[#FAF9F6] px-4 py-3 outline-none focus:border-amber-600"/></label> : <>
          <label className="block text-sm font-medium">Nueva contraseña<input required type="password" minLength={8} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} className="mt-2 w-full rounded-xl border border-slate/15 bg-[#FAF9F6] px-4 py-3 outline-none focus:border-amber-600"/></label>
          <label className="block text-sm font-medium">Repetir contraseña<input required type="password" minLength={8} autoComplete="new-password" value={confirmation} onChange={e=>setConfirmation(e.target.value)} className="mt-2 w-full rounded-xl border border-slate/15 bg-[#FAF9F6] px-4 py-3 outline-none focus:border-amber-600"/></label>
        </>}
        {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {message && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
        <button disabled={busy} className="w-full rounded-full bg-slate px-5 py-3.5 font-semibold text-white disabled:opacity-50">{busy ? "Procesando…" : mode === "request" ? "Enviar enlace seguro" : "Actualizar contraseña"}</button>
      </form>
      <Link href="/login" className="mt-6 block text-center text-sm font-semibold text-amber-800 hover:underline">Volver a iniciar sesión</Link>
    </section>
  </main>;
}
