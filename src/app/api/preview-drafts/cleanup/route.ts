import { NextResponse } from "next/server";
import { getRuntimeEnv } from "@/lib/runtime-env";
import { isValidBearerSecret } from "@/lib/security/bearer-secret";
import { createAdminClient } from "@/lib/supabase/admin";
import { PREVIEW_BUCKET } from "@/lib/preview-drafts";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(request: Request) {
  const secret = getRuntimeEnv("PREVIEW_CLEANUP_SECRET");
  if (!isValidBearerSecret(request.headers.get("authorization"), secret)) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  try {
    const admin = createAdminClient();
    const { data: claimed, error: claimError } = await admin.rpc("claim_expired_preview_drafts", { p_limit: 200 });
    if (claimError) return NextResponse.json({ error: "La limpieza segura no está disponible." }, { status: 503 });
    let removed = 0;
    let failedMetadata = 0;
    let failedStorage = 0;
    let failedDelete = 0;
    for (const draft of claimed ?? []) {
      const draftId = draft.draft_id as string;
      const leaseToken = draft.lease_token as string;
      const { data: photos, error: photosError } = await admin.from("preview_draft_photos")
        .select("storage_path").eq("draft_id", draftId);
      if (photosError) {
        failedMetadata += 1;
        await admin.rpc("release_expired_preview_draft_cleanup", { p_draft_id: draftId, p_lease_token: leaseToken });
        continue;
      }
      const paths = (photos ?? []).map(photo => photo.storage_path);
      if (paths.length) {
        const { error: storageError } = await admin.storage.from(PREVIEW_BUCKET).remove(paths);
        if (storageError) {
          failedStorage += 1;
          await admin.rpc("release_expired_preview_draft_cleanup", { p_draft_id: draftId, p_lease_token: leaseToken });
          continue;
        }
      }
      const { data: completed, error: completeError } = await admin.rpc("complete_expired_preview_draft_cleanup", {
        p_draft_id: draftId, p_lease_token: leaseToken
      });
      if (completeError || completed !== true) {
        // Keep the lease/reference for expiry-based retry; never report a stale lease as success.
        failedDelete += 1;
        continue;
      }
      removed += 1;
    }
    return NextResponse.json({ removed, checked: claimed?.length ?? 0, failures: { metadata: failedMetadata, storage: failedStorage, delete: failedDelete } },
      { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch { return NextResponse.json({ error: "No se pudo completar la limpieza." }, { status: 503 }); }
}
