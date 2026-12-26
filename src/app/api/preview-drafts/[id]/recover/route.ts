import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashPreviewToken, PREVIEW_TTL_SECONDS, previewCookieName } from "@/lib/preview-drafts";
import { isPreviewClaimLeaseActive } from "@/lib/preview-validation";
import { readJsonBodyLimited, requestBodyErrorResponse } from "@/lib/security/request-body-limit";
import { consumePublicRateLimit } from "@/lib/security/public-rate-limit";

type Context = { params: Promise<{ id: string }> };
const bodySchema = z.object({ token: z.string().min(40).max(64).regex(/^[A-Za-z0-9_-]+$/) }).strict();
const MAX_RECOVERY_BODY_BYTES = 2048;

export async function POST(request: Request, { params }: Context) { const { id } = await params; 
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "Identificador inválido." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  // Bearer-token recovery is intentionally portable; bound anonymous attempts
  // by trusted client IP before parsing input or querying the draft table.
  const rate = await consumePublicRateLimit(request, "anonymous-preview-recovery", 20, 600);
  if (!rate.allowed) {
    if ("unavailable" in rate) {
      return NextResponse.json({ error: "La recuperación no está disponible temporalmente." }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({ error: "Demasiados intentos de recuperación. Intentá nuevamente más tarde." }, {
      status: 429,
      headers: { "Cache-Control": "no-store", "Retry-After": String(rate.retryAfterSeconds) }
    });
  }

  let body: unknown;
  try {
    body = await readJsonBodyLimited(request, MAX_RECOVERY_BODY_BYTES);
  } catch (error) {
    return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "Solicitud inválida." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "El enlace de recuperación no es válido." }, { status: 400, headers: { "Cache-Control": "no-store" } });

  try {
    const admin = createAdminClient();
    const { data, error } = await admin.from("preview_drafts")
      .select("token_hash,expires_at,claimed_at,cleanup_lease_token,claim_lease_token,claim_lease_expires_at")
      .eq("id", id).gt("expires_at", new Date().toISOString()).maybeSingle();
    if (error || !data || data.claimed_at || data.cleanup_lease_token || isPreviewClaimLeaseActive(data.claim_lease_token, data.claim_lease_expires_at)) {
      return NextResponse.json({ error: "El borrador no existe, venció o ya no se puede recuperar." }, { status: 404, headers: { "Cache-Control": "no-store" } });
    }
    const expected = Buffer.from(data.token_hash, "hex");
    const actual = Buffer.from(hashPreviewToken(parsed.data.token), "hex");
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      return NextResponse.json({ error: "El enlace de recuperación no es válido." }, { status: 404, headers: { "Cache-Control": "no-store" } });
    }

    const response = NextResponse.json({ recovered: true }, { headers: { "Cache-Control": "no-store", "Vary": "Cookie" } });
    response.cookies.set(previewCookieName(id), parsed.data.token, {
      httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax",
      path: "/api/preview-drafts/" + id, maxAge: PREVIEW_TTL_SECONDS
    });
    return response;
  } catch {
    return NextResponse.json({ error: "No se pudo recuperar el borrador temporal." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
