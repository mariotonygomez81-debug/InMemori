import { NextResponse } from "next/server";
import { anonymousPreviewSchema } from "@/lib/preview-validation";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashPreviewToken, newPreviewToken, PREVIEW_TTL_SECONDS, previewCookieName } from "@/lib/preview-drafts";
import { consumePublicRateLimit } from "@/lib/security/public-rate-limit";
import { readRequestBodyLimited } from "@/lib/security/request-body-limit";

const schema = anonymousPreviewSchema;
const MAX_PREVIEW_REQUEST_BYTES = 16 * 1024;

export async function POST(request: Request) {
  try {
    const declaredLength = Number(request.headers.get("content-length") || 0);
    if (Number.isFinite(declaredLength) && declaredLength > MAX_PREVIEW_REQUEST_BYTES) {
      return NextResponse.json({ error: "La solicitud supera el tamaño permitido." }, { status: 413, headers: { "Cache-Control": "no-store" } });
    }

    const rate = await consumePublicRateLimit(request, "anonymous-preview-create", 5, 600);
    if (!rate.allowed) {
      if ("unavailable" in rate) return NextResponse.json({ error: "La vista previa no está disponible temporalmente." }, { status: 503, headers: { "Cache-Control": "no-store" } });
      return NextResponse.json({ error: "Demasiadas solicitudes. Intentá nuevamente más tarde." }, {
        status: 429,
        headers: { "Cache-Control": "no-store", "Retry-After": String(rate.retryAfterSeconds) }
      });
    }

    const boundedBody = await readRequestBodyLimited(request, MAX_PREVIEW_REQUEST_BYTES);
    if (!boundedBody.ok) {
      return NextResponse.json({ error: "La solicitud supera el tamaño permitido." }, { status: 413, headers: { "Cache-Control": "no-store" } });
    }
    const rawBody = boundedBody.text;

    let body: unknown;
    try { body = JSON.parse(rawBody); } catch { return NextResponse.json({ error: "JSON inválido." }, { status: 400 }); }
    const parsed = schema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Revisá los datos ingresados.", fields: parsed.error.flatten().fieldErrors }, { status: 400 });

    const token = newPreviewToken();
    const admin = createAdminClient();
    const { data, error } = await admin.from("preview_drafts").insert({
      ...parsed.data,
      birth_date: parsed.data.birth_date || null,
      death_date: parsed.data.death_date || null,
      epitaph: parsed.data.epitaph || null,
      biography_raw: parsed.data.biography_raw || null,
      token_hash: hashPreviewToken(token),
      expires_at: new Date(Date.now() + PREVIEW_TTL_SECONDS * 1000).toISOString()
    }).select("id,expires_at").single();
    if (error || !data) return NextResponse.json({ error: "No se pudo crear la vista previa." }, { status: 503 });

    const response = NextResponse.json({ id: data.id, expires_at: data.expires_at }, { status: 201, headers: { "Cache-Control": "no-store" } });
    response.cookies.set(previewCookieName(data.id), token, {
      httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax",
      path: `/api/preview-drafts/${data.id}`, maxAge: PREVIEW_TTL_SECONDS
    });
    return response;
  } catch {
    return NextResponse.json({ error: "La vista previa gratuita no está disponible. Verificá la configuración del servidor." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
