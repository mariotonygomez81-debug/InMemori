import { NextResponse } from "next/server";
import { z } from "zod";
import { anonymousPreviewSchema } from "@/lib/preview-validation";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashPreviewToken, newPreviewToken, PREVIEW_TTL_SECONDS, previewCookieName } from "@/lib/preview-drafts";

const schema = anonymousPreviewSchema;

export async function POST(request: Request) {
  try {
    let body: unknown;
    try { body = await request.json(); } catch { return NextResponse.json({ error: "JSON inválido." }, { status: 400 }); }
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

    const response = NextResponse.json({ id: data.id, expires_at: data.expires_at }, { status: 201 });
    response.cookies.set(previewCookieName(data.id), token, {
      httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax",
      path: `/api/preview-drafts/${data.id}`, maxAge: PREVIEW_TTL_SECONDS
    });
    return response;
  } catch {
    return NextResponse.json({ error: "La vista previa gratuita no está disponible. Verificá la configuración del servidor." }, { status: 503 });
  }
}
