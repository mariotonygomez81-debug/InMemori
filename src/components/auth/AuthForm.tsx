"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type AuthMode = "login" | "register";

export function AuthForm({ mode, previewId, nextPath }: { mode: AuthMode; previewId?: string; nextPath?: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pendingPreviewClaimId, setPendingPreviewClaimId] = useState<string | null>(null);

  async function claimPreview(id: string) {
    setPendingPreviewClaimId(id);
    const claim = await fetch("/api/preview-drafts/" + id + "/claim", { method: "POST" });
    const result = await claim.json();
    if (!claim.ok) throw new Error(result.error || "No se pudo vincular la vista previa.");
    setPendingPreviewClaimId(null);
    router.replace("/dashboard/memorials/" + result.memorial_id);
    router.refresh();
  }

  async function retryPreviewClaim() {
    if (!pendingPreviewClaimId || busy) return;
    setBusy(true);
    setError("");
    try {
      await claimPreview(pendingPreviewClaimId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo vincular la vista previa. Podés reintentar.");
    } finally {
      setBusy(false);
    }
  }
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError("Ingresá un correo electrónico válido.");
      return;
    }
    if (password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (mode === "register" && name.trim().length < 2) {
      setError("Ingresá tu nombre (al menos 2 caracteres).");
      return;
    }

    setBusy(true);
    try {
      const supabase = createClient();
      if (mode === "register") {
        const { data, error: authError } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            data: { full_name: name.trim() },
            emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(previewId ? "/preview-claim?id=" + previewId : (nextPath ?? "/dashboard"))}`
          }
        });
        if (authError) throw authError;
        if (data.session) {
          if (previewId) {
            await claimPreview(previewId);
          } else {
            router.replace(nextPath ?? "/dashboard");
            router.refresh();
          }
        } else {
          setMessage(previewId
            ? "Cuenta creada. Confirmá tu correo; después vincularemos automáticamente tu vista previa."
            : "Cuenta creada. Revisá tu correo y confirmá la dirección para activar el acceso.");
        }
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password
        });
        if (authError) throw authError;
        if (previewId) {
          await claimPreview(previewId);
        } else {
          router.replace(nextPath ?? "/dashboard");
          router.refresh();
        }
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No pudimos completar la operación. Intentá nuevamente.");
    } finally {
      setBusy(false);
    }
  }

  const registering = mode === "register";

  return (
    <section className="w-full max-w-md rounded-3xl border border-slate/10 bg-white p-7 shadow-xl shadow-slate/5 sm:p-9">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold">Cuenta InMemori</p>
      <h1 className="mt-3 font-display text-3xl font-semibold">{registering ? "Crear tu cuenta" : "Te damos la bienvenida"}</h1>
      <p className="mt-2 text-sm leading-6 text-slate/60">
        {registering ? "Comenzá a preparar un espacio para conservar una historia familiar." : "Ingresá para continuar con tus homenajes y recuerdos."}
      </p>

      <form className="mt-7 space-y-4" onSubmit={handleSubmit}>
        {registering && (
          <label className="block text-sm font-medium">
            Nombre y apellido
            <input required minLength={2} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} className="mt-2 w-full rounded-xl border border-slate/15 bg-alabaster px-4 py-3 outline-none transition focus:border-gold focus:ring-2 focus:ring-gold/15" />
          </label>
        )}
        <label className="block text-sm font-medium">
          Correo electrónico
          <input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-2 w-full rounded-xl border border-slate/15 bg-alabaster px-4 py-3 outline-none transition focus:border-gold focus:ring-2 focus:ring-gold/15" />
        </label>
        <label className="block text-sm font-medium">
          Contraseña
          <input required type="password" minLength={8} autoComplete={registering ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 w-full rounded-xl border border-slate/15 bg-alabaster px-4 py-3 outline-none transition focus:border-gold focus:ring-2 focus:ring-gold/15" />
          <span className="mt-1 block text-xs font-normal text-slate/50">Mínimo 8 caracteres.</span>
        </label>

        {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        {pendingPreviewClaimId && <button type="button" onClick={retryPreviewClaim} disabled={busy} className="w-full rounded-full border border-amber-300 px-5 py-3 text-sm font-semibold text-amber-950 disabled:opacity-50">{busy ? "Reintentando vinculación..." : "Reintentar guardar mi vista previa"}</button>}
        {message && <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</p>}

        <button type="submit" disabled={busy} className="flex w-full items-center justify-center rounded-full bg-slate px-5 py-3.5 font-semibold text-white transition hover:bg-slate/90 disabled:cursor-not-allowed disabled:opacity-60">
          {busy ? "Procesando..." : registering ? "Crear cuenta" : "Ingresar"}
        </button>
      </form>

      {!registering && <p className="mt-4 text-center text-sm"><Link href="/forgot-password" className="font-semibold text-amber-800 hover:underline">¿Olvidaste tu contraseña?</Link></p>}

      <p className="mt-6 text-center text-sm text-slate/60">
        {registering ? "¿Ya tenés una cuenta?" : "¿Todavía no tenés cuenta?"}{" "}
        <Link className="font-semibold text-amber-800 hover:underline" href={registering ? (previewId ? "/login?preview=" + previewId : (nextPath ? "/login?next=" + encodeURIComponent(nextPath) : "/login")) : (previewId ? "/register?preview=" + previewId : (nextPath ? "/register?next=" + encodeURIComponent(nextPath) : "/register"))}>
          {registering ? "Iniciar sesión" : "Crear cuenta"}
        </Link>
      </p>
      <div className="mt-5 border-t border-slate/10 pt-5 text-center">
        <Link href="/" className="text-sm text-slate/55 hover:text-gold">Volver al inicio</Link>
      </div>
    </section>
  );
}
