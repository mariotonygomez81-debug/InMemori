"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, MailCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function PasswordRecoveryForm({ mode }: { mode: "request" | "update" }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const supabase = createClient();
      if (mode === "request") {
        const normalizedEmail = email.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) throw new Error("Ingresá un correo electrónico válido.");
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
    } catch (caught) {
      const localValidationMessages = [
        "Ingresá un correo electrónico válido.",
        "La contraseña debe tener al menos 8 caracteres.",
        "Las contraseñas no coinciden."
      ];
      const isLocalValidationError = caught instanceof Error && localValidationMessages.includes(caught.message);
      setError(isLocalValidationError
        ? (caught as Error).message
        : "No se pudo completar la operación. Verificá el enlace y tus datos, e intentá nuevamente.");
    } finally { setBusy(false); }
  }

  return (
    <section className="inmemori-auth-card inmemori-recovery-card w-full max-w-md rounded-3xl border border-slate/10 bg-white p-7 shadow-xl shadow-slate/5 sm:p-9">
      <div className="mb-4 grid h-11 w-11 place-items-center rounded-2xl bg-amber-50 text-amber-800"><MailCheck size={21} aria-hidden="true" /></div>
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-700">Seguridad de tu cuenta</p>
      <h1 className="mt-3 font-display text-3xl font-semibold">{mode === "request" ? "Recuperar acceso" : "Crear nueva contraseña"}</h1>
      <p className="mt-2 text-sm leading-6 text-slate/60">{mode === "request" ? "Te enviaremos un enlace seguro al correo asociado a tu cuenta." : "Elegí una contraseña nueva para volver a tu espacio InMemori."}</p>
      <form onSubmit={submit} className="inmemori-auth-form mt-7 space-y-4">
        {mode === "request" ? <label className="block text-sm font-medium">Correo electrónico
          <input aria-label="Correo electrónico" required type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} className="mt-2 w-full rounded-xl border border-slate/15 bg-[#FAF9F6] px-4 py-3 outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-600/15" />
        </label> : <>
          <label className="block text-sm font-medium">Nueva contraseña
            <div className="relative mt-2">
              <input aria-label="Nueva contraseña" required type={showPassword ? "text" : "password"} minLength={8} autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} className="w-full rounded-xl border border-slate/15 bg-[#FAF9F6] px-4 py-3 pr-12 outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-600/15" />
              <button type="button" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"} aria-pressed={showPassword} className="absolute inset-y-0 right-2 inline-flex w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-600">{showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}</button>
            </div>
          </label>
          <label className="block text-sm font-medium">Repetir contraseña
            <input aria-label="Repetir contraseña" required type={showPassword ? "text" : "password"} minLength={8} autoComplete="new-password" value={confirmation} onChange={event => setConfirmation(event.target.value)} className="mt-2 w-full rounded-xl border border-slate/15 bg-[#FAF9F6] px-4 py-3 outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-600/15" />
          </label>
          <p className="text-xs text-slate-500">Usá al menos 8 caracteres. Podés mostrar u ocultar la contraseña antes de guardarla.</p>
        </>}
        {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {message && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-full bg-slate px-5 py-3.5 font-semibold text-white transition hover:bg-slate/90 disabled:cursor-not-allowed disabled:opacity-50">{busy ? "Procesando…" : mode === "request" ? "Enviar enlace seguro" : "Actualizar contraseña"}</button>
      </form>
      <Link href="/login" className="mt-6 block min-h-10 text-center text-sm font-semibold text-amber-800 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-600">Volver a iniciar sesión</Link>
    </section>
  );
}
