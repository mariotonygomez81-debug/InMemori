import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashPreviewToken, PREVIEW_TTL_SECONDS, previewCookieName } from "@/lib/preview-drafts";
import { readJsonBodyLimited, requestBodyErrorResponse } from "@/lib/security/request-body-limit";

type Context = { params: { id: string } };
const bodySchema = z.object({ token: z.string().min(40).max(64).regex(/^[A-Za-z0-9_-]+$/) }).strict();
const MAX_RECOVERY_BODY_BYTES = 2048;

export async function POST(request: Request, { params }: Context) {
  if (!z.string().uuid().safeParse(params.id).success) {
    return NextResponse.json({ error: "Identificador inválido." }, { status: 400, headers: { "Cache-Control": "no-store" } });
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
      .select("token_hash,expires_at,claimed_at,cleanup_lease_token,claim_lease_token")
      .eq("id", params.id).gt("expires_at", new Date().toISOString()).maybeSingle();
    if (error || !data || data.claimed_at || data.cleanup_lease_token || data.claim_lease_token) {
      return NextResponse.json({ error: "El borrador no existe, venció o ya no se puede recuperar." }, { status: 404, headers: { "Cache-Control": "no-store" } });
    }
    const expected = Buffer.from(data.token_hash, "hex");
    const actual = Buffer.from(hashPreviewToken(parsed.data.token), "hex");
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      return NextResponse.json({ error: "El enlace de recuperación no es válido." }, { status: 404, headers: { "Cache-Control": "no-store" } });
    }

    const response = NextResponse.json({ recovered: true }, { headers: { "Cache-Control": "no-store", "Vary": "Cookie" } });
    response.cookies.set(previewCookieName(params.id), parsed.data.token, {
      httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax",
      path: "/api/preview-drafts/" + params.id, maxAge: PREVIEW_TTL_SECONDS
    });
    return response;
  } catch {
    return NextResponse.json({ error: "No se pudo recuperar el borrador temporal." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
