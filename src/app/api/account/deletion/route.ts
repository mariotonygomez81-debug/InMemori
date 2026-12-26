import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isCrossSiteMutation } from "@/lib/security/csrf";
import { readJsonBodyLimited, requestBodyErrorResponse } from "@/lib/security/request-body-limit";

export const dynamic = "force-dynamic";
export const revalidate = 0;
const noStore = { "Cache-Control": "private, no-store, max-age=0, must-revalidate", Vary: "Cookie" };
const CONSENT_VERSION = "account-erasure-v1";
const requestSchema = z.object({ action: z.literal("request"), consent: z.literal(true), confirmEmail: z.string().trim().email().max(254) }).strict();
const withdrawSchema = z.object({ action: z.literal("withdraw"), requestId: z.string().uuid() }).strict();

export async function GET() {
  const session = await createClient();
  const { data: { user }, error } = await session.auth.getUser();
  if (error || !user) return NextResponse.json({ error: "Iniciá sesión para consultar tu solicitud." }, { status: 401, headers: noStore });
  try {
    const admin = createAdminClient();
    const { data, error: queryError } = await admin.from("account_deletion_requests")
      .select("id,status,consent_version,requested_at,updated_at,completed_at")
      .eq("user_id", user.id).order("requested_at", { ascending: false }).limit(1).maybeSingle();
    if (queryError) return NextResponse.json({ error: "No se pudo consultar el estado de privacidad." }, { status: 503, headers: noStore });
    const { data: runs, error: runError } = data
      ? await admin.from("account_deletion_processing_runs").select("id").eq("request_id", data.id).limit(1)
      : { data: [], error: null };
    if (runError) return NextResponse.json({ error: "No se pudo verificar si el tratamiento ya comenzó." }, { status: 503, headers: noStore });
    const { data: events, error: eventError } = data
      ? await admin.from("account_deletion_request_events").select("event_type,details,created_at")
        .eq("request_id", data.id).order("created_at", { ascending: true })
      : { data: [], error: null };
    if (eventError) return NextResponse.json({ error: "No se pudo consultar el historial de privacidad." }, { status: 503, headers: noStore });
    const canWithdraw = Boolean(data
      && ["requested", "reviewing", "on_hold", "approved"].includes(data.status)
      && (runs ?? []).length === 0);
    return NextResponse.json({
      request: data ? { ...data, canWithdraw } : null,
      events: events ?? []
    }, { headers: noStore });
  } catch {
    return NextResponse.json({ error: "No se pudo consultar el estado de privacidad." }, { status: 503, headers: noStore });
  }
}

export async function POST(request: Request) {
  if (isCrossSiteMutation(request)) return NextResponse.json({ error: "Solicitud no autorizada." }, { status: 403, headers: noStore });
  const session = await createClient();
  const { data: { user }, error: authError } = await session.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Iniciá sesión para gestionar tu solicitud." }, { status: 401, headers: noStore });
  let raw: unknown;
  try { raw = await readJsonBodyLimited(request, 8192); }
  catch (error) { return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "Solicitud inválida." }, { status: 400, headers: noStore }); }
  const parsed = z.discriminatedUnion("action", [requestSchema, withdrawSchema]).safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Revisá la confirmación y el consentimiento de la solicitud." }, { status: 400, headers: noStore });

  try {
    const admin = createAdminClient();
    if (parsed.data.action === "withdraw") {
      const { error } = await admin.rpc("withdraw_account_deletion_request", { p_user_id: user.id, p_request_id: parsed.data.requestId });
      if (error) return NextResponse.json({ error: "La solicitud ya no puede cancelarse o no está disponible." }, { status: 409, headers: noStore });
      return NextResponse.json({ status: "withdrawn" }, { headers: noStore });
    }
    if (!user.email || parsed.data.confirmEmail.toLowerCase() !== user.email.toLowerCase()) {
      return NextResponse.json({ error: "El correo de confirmación no coincide con tu sesión." }, { status: 400, headers: noStore });
    }
    const emailDigest = createHash("sha256").update(user.email.trim().toLowerCase()).digest("hex");
    const { data, error } = await admin.rpc("create_account_deletion_request", {
      p_user_id: user.id, p_requester_email_sha256: emailDigest, p_consent_version: CONSENT_VERSION
    });
    if (error || typeof data !== "string") {
      const message = error?.message ?? "";
      return NextResponse.json({ error: message.includes("ADMIN_OR_PROFILE_BLOCKED")
        ? "Las cuentas administrativas requieren un proceso de continuidad de plataforma y no pueden tramitarse desde esta pantalla."
        : "No se pudo registrar la solicitud. Puede existir otra solicitud activa." }, { status: 409, headers: noStore });
    }
    return NextResponse.json({ requestId: data, status: "requested" }, { status: 201, headers: noStore });
  } catch {
    return NextResponse.json({ error: "No se pudo registrar la solicitud de privacidad." }, { status: 503, headers: noStore });
  }
}
