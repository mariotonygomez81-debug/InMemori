import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getOwnedPreviewDraft, PREVIEW_BUCKET, previewCookieName } from "@/lib/preview-drafts";
import { samePhotoBytes } from "@/lib/preview-upload-progress";

export const maxDuration = 300;

type Context = { params: { id: string } };

export async function POST(_request: Request, { params }: Context) {
  if (!z.string().uuid().safeParse(params.id).success) return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
  let admin: ReturnType<typeof createAdminClient> | null = null;
  let claimCommitted = false;
  let claimToken: string | null = null;
  let transferId: string | null = null;
  let transferGeneration: number | null = null;
  try {
    const userClient = await createClient();
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Iniciá sesión para guardar el homenaje en tu cuenta." }, { status: 401 });

    const draft = await getOwnedPreviewDraft(params.id, { allowClaimLease: true });
    admin = createAdminClient();
    if (!draft) {
      const { data: already } = await admin.from("preview_drafts").select("claimed_user_id,claimed_memorial_id")
        .eq("id", params.id).maybeSingle();
      if (already?.claimed_user_id === user.id && already.claimed_memorial_id) {
        const response = NextResponse.json({ memorial_id: already.claimed_memorial_id, already_claimed: true });
        response.cookies.set(previewCookieName(params.id), "", { path: "/api/preview-drafts/" + params.id, maxAge: 0 });
        return response;
      }
      return NextResponse.json({ error: "La vista previa venció o no te pertenece." }, { status: 404 });
    }

    claimToken = crypto.randomUUID();
    const { data: claimReserved, error: claimReserveError } = await admin.rpc("reserve_preview_draft_claim", {
      p_draft_id: params.id, p_token_hash: draft.token_hash, p_claim_token: claimToken
    });
    if (claimReserveError || claimReserved !== true) {
      claimToken = null;
      return NextResponse.json({ error: "La vista previa está siendo procesada o ya no se encuentra disponible." }, { status: 409 });
    }

    const { data: photos, error: photoError } = await admin.from("preview_draft_photos")
      .select("id,storage_path,mime_type,byte_size,sort_order,upload_status").eq("draft_id", params.id).order("sort_order");
    if (photoError || (photos ?? []).some(photo => photo.upload_status !== "ready")) {
      await admin.rpc("release_preview_draft_claim", { p_draft_id: params.id, p_claim_token: claimToken });
      claimToken = null;
      return NextResponse.json({ error: "No se pudieron preparar las fotografías." }, { status: 503 });
    }
    const { data: leaseRow, error: leaseReadError } = await admin.from("preview_drafts")
      .select("claim_lease_generation").eq("id", params.id).eq("claim_lease_token", claimToken).maybeSingle();
    const leaseGeneration = leaseRow?.claim_lease_generation;
    if (leaseReadError || typeof leaseGeneration !== "number" || !Number.isSafeInteger(leaseGeneration) || leaseGeneration < 1) {
      throw new Error("No se pudo verificar la generación de la reserva.");
    }
    transferGeneration = leaseGeneration;
    const { data: resumedData, error: resumeError } = await admin.rpc("resume_preview_claim_transfer", {
      p_draft_id: params.id, p_token_hash: draft.token_hash, p_claim_token: claimToken,
      p_user_id: user.id, p_generation: transferGeneration
    });
    if (resumeError) throw new Error("No se pudo reconciliar el intento anterior.");
    const resumed = Array.isArray(resumedData) ? resumedData[0] : resumedData;
    let memorialId: string;
    if (resumed?.transfer_id) {
      transferId = resumed.transfer_id;
      memorialId = resumed.memorial_id;
      if (Number(resumed.generation) !== transferGeneration) throw new Error("La generación reconciliada no coincide.");
    } else {
      memorialId = crypto.randomUUID();
      const { data: transferData, error: transferError } = await admin.rpc("begin_preview_claim_transfer", {
        p_draft_id: params.id, p_token_hash: draft.token_hash, p_claim_token: claimToken,
        p_user_id: user.id, p_memorial_id: memorialId
      });
      const transfer = Array.isArray(transferData) ? transferData[0] : transferData;
      if (transferError || !transfer?.transfer_id || Number(transfer.generation) !== transferGeneration) {
        throw new Error("No se pudo registrar la transferencia durable.");
      }
      transferId = transfer.transfer_id;
    }
    const { data: journalItems, error: journalError } = await admin.from("preview_claim_transfer_items")
      .select("photo_id,source_storage_path,destination_storage_path,mime_type,byte_size,sort_order,status")
      .eq("transfer_id", transferId).order("sort_order");
    if (journalError || !Array.isArray(journalItems) || journalItems.length !== (photos ?? []).length) {
      throw new Error("El registro durable de fotografías está incompleto.");
    }
    const itemByPhoto = new Map(journalItems.map(item => [item.photo_id, item]));
    for (const photo of photos ?? []) {
      const extension = photo.mime_type === "image/jpeg" ? "jpg" : photo.mime_type === "image/png" ? "png" : "webp";
      const destination = `${user.id}/${memorialId}/${photo.id}.${extension}`;
      const item = itemByPhoto.get(photo.id);
      if (!item || item.source_storage_path !== photo.storage_path || item.mime_type !== photo.mime_type
        || item.byte_size !== photo.byte_size || item.sort_order !== photo.sort_order
        || item.destination_storage_path !== destination) {
        throw new Error("La fotografía no coincide con el snapshot durable.");
      }
      if (item.status === "uploaded") continue;
      const { data: started, error: startError } = await admin.rpc("mark_preview_claim_item_uploading", {
        p_transfer_id: transferId, p_photo_id: photo.id, p_claim_token: claimToken,
        p_generation: transferGeneration
      });
      if (startError || started !== true) throw new Error("No se pudo reservar el destino de una fotografía.");
      const { data: blob, error: downloadError } = await admin.storage.from(PREVIEW_BUCKET).download(photo.storage_path);
      if (downloadError || !blob) throw new Error("No se pudo recuperar una fotografía temporal.");
      const confirmExisting = async () => {
        const { data: existing } = await admin!.storage.from("memorial-uploads").download(destination);
        if (!existing) return false;
        const storedBytes = new Uint8Array(await existing.arrayBuffer());
        const submittedBytes = new Uint8Array(await blob.arrayBuffer());
        if (!samePhotoBytes(storedBytes, submittedBytes)) {
          throw new Error("El destino ya existe con contenido diferente; se conserva para revisión segura.");
        }
        return true;
      };
      let stored = await confirmExisting();
      if (!stored) {
        const { error: uploadError } = await admin.storage.from("memorial-uploads").upload(destination, blob, {
          contentType: photo.mime_type, cacheControl: "3600", upsert: false
        });
        if (uploadError) stored = await confirmExisting();
        if (uploadError && !stored) throw new Error("No se pudo confirmar la transferencia de una fotografía.");
      }
      const { data: acknowledged, error: ackError } = await admin.rpc("ack_preview_claim_item_upload", {
        p_transfer_id: transferId, p_photo_id: photo.id, p_claim_token: claimToken,
        p_generation: transferGeneration
      });
      if (ackError || acknowledged !== true) throw new Error("No se pudo registrar la confirmación de una fotografía.");
    }
    const { data: claimedId, error: claimError } = await userClient.rpc("finalize_preview_claim_transfer", {
      p_transfer_id: transferId, p_token_hash: draft.token_hash, p_claim_token: claimToken,
      p_generation: transferGeneration
    });
    if (claimError || !claimedId) {
      const { data: transferState, error: reconcileError } = await admin.from("preview_claim_transfers")
        .select("status,memorial_id,user_id").eq("id", transferId).maybeSingle();
      if (reconcileError) throw new Error("No se pudo reconciliar el resultado del claim; los destinos quedan registrados.");
      if (transferState?.status !== "committed" || transferState.user_id !== user.id || transferState.memorial_id !== memorialId) {
        throw new Error("El claim no se confirmó; la transferencia quedó preservada para reconciliación.");
      }
    }
    claimCommitted = true;
    const { data: oldPhotos } = await admin.from("preview_draft_photos").select("storage_path").eq("draft_id", params.id);
    const oldPaths = (oldPhotos ?? []).map(photo => photo.storage_path);
    if (oldPaths.length) {
      const { error: tempRemovalError } = await admin.storage.from(PREVIEW_BUCKET).remove(oldPaths);
      if (!tempRemovalError) await admin.from("preview_draft_photos").delete().eq("draft_id", params.id);
    }
    const response = NextResponse.json({ memorial_id: memorialId, already_claimed: false });
    response.cookies.set(previewCookieName(params.id), "", { path: `/api/preview-drafts/${params.id}`, maxAge: 0 });
    return response;
  } catch {
    if (admin && transferId && claimToken && transferGeneration !== null && !claimCommitted) {
      try {
        await admin.rpc("quarantine_preview_claim_transfer", {
          p_transfer_id: transferId, p_claim_token: claimToken, p_generation: transferGeneration
        });
      } catch { /* durable attempt and lease expiry remain the recovery path */ }
    } else if (admin && claimToken && !claimCommitted) {
      try { await admin.rpc("release_preview_draft_claim", { p_draft_id: params.id, p_claim_token: claimToken }); } catch { /* lease expiry is the recovery path */ }
    }
    return NextResponse.json({ error: "No se pudo vincular el borrador. La transferencia quedó preservada para reconciliación segura; reintentá en unos instantes." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
