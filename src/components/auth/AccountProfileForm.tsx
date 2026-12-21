"use client";

import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";

export function AccountProfileForm({
  userId,
  initialFullName,
  initialPhone,
  email,
  role
}: {
  userId: string;
  initialFullName: string;
  initialPhone: string;
  email: string;
  role: string;
}) {
  const [fullName, setFullName] = useState(initialFullName);
  const [phone, setPhone] = useState(initialPhone);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedName = fullName.trim();
    const normalizedPhone = phone.trim();
    setMessage("");
    setError("");

    if (normalizedName.length < 2 || normalizedName.length > 80) {
      setError("El nombre debe tener entre 2 y 80 caracteres.");
      return;
    }
    if (normalizedPhone.length > 40) {
      setError("El teléfono no puede superar los 40 caracteres.");
      return;
    }

    setBusy(true);
    try {
      const supabase = createClient();
      const { data, error: updateError } = await supabase
        .from("profiles")
        .update({ full_name: normalizedName, phone: normalizedPhone || null })
        .eq("id", userId)
        .select("id")
        .maybeSingle();
      if (updateError || !data) {
        throw new Error("No se pudieron guardar los datos de tu cuenta. Revisá la conexión e intentá nuevamente.");
      }
      setFullName(normalizedName);
      setPhone(normalizedPhone);
      setMessage("Tus datos se guardaron correctamente.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudieron guardar los datos. Intentá nuevamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-3 text-sm">
      <div>
        <label htmlFor="account-email" className="text-slate/50">Correo electrónico</label>
        <p id="account-email" className="font-medium">{email}</p>
        <p className="mt-1 text-xs text-slate/50">El correo se administra desde el acceso seguro de tu cuenta.</p>
      </div>
      <label className="block">
        <span className="text-slate/50">Nombre y apellido</span>
        <input required minLength={2} maxLength={80} autoComplete="name" value={fullName}
          onChange={event => setFullName(event.target.value)}
          className="mt-1 w-full rounded-xl border border-slate/15 bg-alabaster px-3 py-2.5 outline-none focus:border-gold focus:ring-2 focus:ring-gold/15" />
      </label>
      <label className="block">
        <span className="text-slate/50">Teléfono (opcional)</span>
        <input type="tel" maxLength={40} autoComplete="tel" value={phone}
          onChange={event => setPhone(event.target.value)}
          className="mt-1 w-full rounded-xl border border-slate/15 bg-alabaster px-3 py-2.5 outline-none focus:border-gold focus:ring-2 focus:ring-gold/15" />
      </label>
      <div>
        <span className="text-slate/50">Perfil</span>
        <p className="font-medium">{role}</p>
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-red-700">{error}</p>}
      {message && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-800">{message}</p>}
      <button type="submit" disabled={busy}
        className="rounded-full bg-slate px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate/90 disabled:cursor-not-allowed disabled:opacity-50">
        {busy ? "Guardando..." : "Guardar mis datos"}
      </button>
    </form>
  );
}
