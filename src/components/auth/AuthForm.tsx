"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type AuthMode = "login" | "register";

export function AuthForm({ mode, previewId, nextPath }: { mode: AuthMode; previewId?: string; nextPath?: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
  function friendlyAuthError(cause: unknown): string {
    const code = cause && typeof cause === "object" && "code" in cause
      ? String((cause as { code?: unknown }).code ?? "")
      : "";
    if (code === "invalid_credentials") return "El correo o la contraseña no son correctos.";
    if (code === "email_not_confirmed") return "Antes de ingresar, confirmá tu correo desde el mensaje que te enviamos.";
    if (code === "user_already_exists") return "No pudimos crear la cuenta con esos datos. Probá iniciar sesión o recuperar el acceso.";
    if (code === "weak_password") return "Elegí una contraseña más segura, de al menos 8 caracteres.";
    if (code === "over_email_send_rate_limit") return "Se solicitaron demasiados correos en poco tiempo. Esperá unos minutos e intentá nuevamente.";
    return "No pudimos completar la operación. Revisá tus datos y tu conexión e intentá nuevamente.";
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
      setError(friendlyAuthError(cause));
    } finally {
      setBusy(false);
    }
  }

  const registering = mode === "register";

  return (
    <section className="inmemori-auth-card w-full max-w-md rounded-3xl border border-slate/10 bg-white p-7 shadow-xl shadow-slate/5 sm:p-9">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold">{registering ? "Empezá tu espacio" : "Tu espacio te espera"}</p>
      <h1 className="mt-3 font-display text-3xl font-semibold">{registering ? "Crear tu cuenta" : "Te damos la bienvenida"}</h1>
      <p className="mt-2 text-sm leading-6 text-slate/60">
        {registering ? "Comenzá a preparar un espacio para conservar una historia familiar." : "Ingresá para continuar con tus homenajes y recuerdos."}
      </p>

      <form className="inmemori-auth-form mt-7 space-y-4" onSubmit={handleSubmit}>
        {registering && (
          <label className="block text-sm font-medium">
            Nombre y apellido
            <input aria-label="Nombre y apellido" required minLength={2} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} className="mt-2 w-full rounded-xl border border-slate/15 bg-alabaster px-4 py-3 outline-none transition focus:border-gold focus:ring-2 focus:ring-gold/15" />
          </label>
        )}
        <label className="block text-sm font-medium">
          Correo electrónico
          <input aria-label="Correo electrónico" required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-2 w-full rounded-xl border border-slate/15 bg-alabaster px-4 py-3 outline-none transition focus:border-gold focus:ring-2 focus:ring-gold/15" />
        </label>
        <label className="block text-sm font-medium">
          Contraseña
          <div className="relative mt-2"><input id="auth-password" aria-label="Contraseña" required type={showPassword ? "text" : "password"} minLength={8} autoComplete={registering ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} className="w-full rounded-xl border border-slate/15 bg-alabaster px-4 py-3 pr-12 outline-none transition focus:border-gold focus:ring-2 focus:ring-gold/15" /><button type="button" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"} aria-pressed={showPassword} className="absolute inset-y-0 right-2 inline-flex w-10 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-600">{showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}</button></div>
          <span className="mt-1 block text-xs font-normal text-slate/50">Mínimo 8 caracteres.</span>
        </label>

        {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        {pendingPreviewClaimId && <button type="button" onClick={retryPreviewClaim} disabled={busy} className="w-full rounded-full border border-amber-300 px-5 py-3 text-sm font-semibold text-amber-950 disabled:opacity-50">{busy ? "Reintentando vinculación..." : "Reintentar guardar mi vista previa"}</button>}
        {message && <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</p>}

        <button type="submit" disabled={busy} className="flex w-full items-center justify-center rounded-full bg-slate px-5 py-3.5 font-semibold text-white transition hover:bg-slate/90 disabled:cursor-not-allowed disabled:opacity-60">
          {busy ? "Procesando..." : registering ? "Crear cuenta" : "Ingresar"}
        </button>
      </form>

      {registering && <p className="mt-4 rounded-xl border border-slate-100 bg-[#FAF9F6] px-4 py-3 text-xs leading-5 text-slate-500">Las cuentas de usuario se crean desde aquí. El acceso de <strong className="font-semibold text-slate-700">Administrador de la plataforma</strong> se habilita por autorización interna; no se puede elegir ni asignar desde el registro.</p>}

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
