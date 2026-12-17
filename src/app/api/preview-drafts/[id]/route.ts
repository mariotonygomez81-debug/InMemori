import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getOwnedPreviewDraft, PREVIEW_BUCKET } from "@/lib/preview-drafts";

type Context = { params: { id: string } };

export async function GET(_request: Request, { params }: Context) {
  if (!z.string().uuid().safeParse(params.id).success) return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
  try {
    const draft = await getOwnedPreviewDraft(params.id);
    if (!draft) return NextResponse.json({ error: "La vista previa no existe, venció o no te pertenece." }, { status: 404 });
    const admin = createAdminClient();
    const { data: photos, error } = await admin.from("preview_draft_photos")
      .select("id,storage_path,mime_type,sort_order").eq("draft_id", params.id).order("sort_order");
    if (error) return NextResponse.json({ error: "No se pudieron recuperar las fotografías." }, { status: 503 });
    const signedPhotos = await Promise.all((photos ?? []).map(async photo => {
      const { data } = await admin.storage.from(PREVIEW_BUCKET).createSignedUrl(photo.storage_path, 600);
      return { id: photo.id, url: data?.signedUrl ?? null, sort_order: photo.sort_order };
    }));
    return NextResponse.json({ draft: {
      id: draft.id, category: draft.category, full_name: draft.full_name,
      birth_date: draft.birth_date, death_date: draft.death_date, epitaph: draft.epitaph,
      biography_raw: draft.biography_raw, expires_at: draft.expires_at, photos: signedPhotos
    } }, { headers: { "Cache-Control": "no-store, max-age=0", "Vary": "Cookie" } });
  } catch { return NextResponse.json({ error: "No se pudo abrir la vista previa." }, { status: 503 }); }
}
