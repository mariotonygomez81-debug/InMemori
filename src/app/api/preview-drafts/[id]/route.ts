import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getOwnedPreviewDraft, PREVIEW_BUCKET } from "@/lib/preview-drafts";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Context) { const { id } = await params; 
  if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
  try {
    const draft = await getOwnedPreviewDraft(id);
    if (!draft) return NextResponse.json({ error: "La vista previa no existe, venció o no te pertenece." }, { status: 404 });
    const admin = createAdminClient();
    const { data: photoRows, error } = await admin.from("preview_draft_photos")
      .select("id,storage_path,mime_type,sort_order,upload_status").eq("draft_id", id).order("sort_order");
    if (error || !Array.isArray(photoRows)) return NextResponse.json({ error: "No se pudieron recuperar las fotografías." }, { status: 503 });
    // Only a finalized row is evidence that its private object is ready to display.
    // Every other state (pending upload, deleting, or future non-ready states) must
    // remain visible to the preview UI so it cannot offer a misleading complete draft.
    const readyPhotos = photoRows.filter(photo => photo.upload_status === "ready");
    const pendingPhotoCount = photoRows.filter(photo => photo.upload_status !== "ready").length;
    const signedPhotos = await Promise.all(readyPhotos.map(async photo => {
      const { data, error: signedUrlError } = await admin.storage.from(PREVIEW_BUCKET).createSignedUrl(photo.storage_path, 600);
      if (signedUrlError || !data?.signedUrl) throw new Error("PREVIEW_PHOTO_SIGNING_FAILED");
      return { id: photo.id, url: data.signedUrl, sort_order: photo.sort_order };
    }));
    return NextResponse.json({ draft: {
      id: draft.id, category: draft.category, story_purpose: draft.story_purpose, life_status: draft.life_status, full_name: draft.full_name,
      birth_date: draft.birth_date, death_date: draft.death_date, epitaph: draft.epitaph,
      biography_raw: draft.biography_raw, expires_at: draft.expires_at,
      photos: signedPhotos, pending_photo_count: pendingPhotoCount
    } }, { headers: { "Cache-Control": "no-store, max-age=0", "Vary": "Cookie" } });
  } catch { return NextResponse.json({ error: "No se pudo abrir la vista previa." }, { status: 503 }); }
}
