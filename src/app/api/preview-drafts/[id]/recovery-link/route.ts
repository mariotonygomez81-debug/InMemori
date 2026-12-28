import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getOwnedPreviewDraft, hashPreviewToken, newPreviewToken, PREVIEW_TTL_SECONDS, previewCookieName } from "@/lib/preview-drafts";

type Context = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: Context) { const { id } = await params; 
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "Identificador inválido." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  try {
    // The existing HttpOnly cookie is the proof of ownership. Never issue a
    // portable bearer token from a draft ID alone.
    const draft = await getOwnedPreviewDraft(id);
    if (!draft) {
      return NextResponse.json({ error: "La vista previa venció o no te pertenece." }, { status: 404, headers: { "Cache-Control": "no-store" } });
    }

    const token = newPreviewToken();
    const claimLeaseCutoff = new Date().toISOString();
    const admin = createAdminClient();
    // Compare-and-swap prevents a concurrent claim/cleanup or another rotation
    // from reviving a draft after its authorization state has changed.
    const { data, error } = await admin.from("preview_drafts").update({
      token_hash: hashPreviewToken(token)
    }).eq("id", id).eq("token_hash", draft.token_hash)
      .gt("expires_at", new Date().toISOString()).is("claimed_at", null)
      .is("cleanup_lease_token", null)
      .or(`claim_lease_token.is.null,claim_lease_expires_at.lte.${claimLeaseCutoff}`)
      .select("id").maybeSingle();
    if (error || !data) {
      return NextResponse.json({ error: "No se pudo renovar el enlace de recuperación. Volvé a intentarlo." }, { status: 409, headers: { "Cache-Control": "no-store" } });
    }

    const response = NextResponse.json({ recovery_token: token }, { headers: { "Cache-Control": "no-store", "Vary": "Cookie" } });
    response.cookies.set(previewCookieName(id), token, {
      httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax",
      path: "/api/preview-drafts/" + id, maxAge: PREVIEW_TTL_SECONDS
    });
    return response;
  } catch {
    return NextResponse.json({ error: "No se pudo preparar el enlace de recuperación." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
