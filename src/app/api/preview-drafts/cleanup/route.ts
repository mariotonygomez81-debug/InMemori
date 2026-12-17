import { NextResponse } from "next/server";
import { getRuntimeEnv } from "@/lib/runtime-env";
import { isValidBearerSecret } from "@/lib/security/bearer-secret";
import { createAdminClient } from "@/lib/supabase/admin";
import { PREVIEW_BUCKET } from "@/lib/preview-drafts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(request: Request) {
  const secret = getRuntimeEnv("PREVIEW_CLEANUP_SECRET");
  if (!isValidBearerSecret(request.headers.get("authorization"), secret)) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  try {
    const admin = createAdminClient();
    const { data: expired, error } = await admin.from("preview_drafts")
      .select("id").is("claimed_at", null).lt("expires_at", new Date().toISOString()).limit(200);
    if (error) return NextResponse.json({ error: "No se pudieron buscar borradores vencidos." }, { status: 503 });
    let removed = 0;
    let failedMetadata = 0;
    let failedStorage = 0;
    let failedDelete = 0;
    for (const draft of expired ?? []) {
      const { data: photos, error: photosError } = await admin.from("preview_draft_photos")
        .select("storage_path").eq("draft_id", draft.id);
      if (photosError) { failedMetadata += 1; continue; }
      const paths = (photos ?? []).map(photo => photo.storage_path);
      if (paths.length) {
        const { error: storageError } = await admin.storage.from(PREVIEW_BUCKET).remove(paths);
        if (storageError) { failedStorage += 1; continue; }
      }
      const { error: deleteError } = await admin.from("preview_drafts").delete().eq("id", draft.id).is("claimed_at", null);
      if (deleteError) { failedDelete += 1; continue; }
      removed += 1;
    }
    return NextResponse.json({ removed, checked: expired?.length ?? 0, failures: { metadata: failedMetadata, storage: failedStorage, delete: failedDelete } }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch { return NextResponse.json({ error: "No se pudo completar la limpieza." }, { status: 503 }); }
}
