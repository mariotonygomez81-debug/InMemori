import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getOwnedPreviewDraft, PREVIEW_BUCKET, previewCookieName } from "@/lib/preview-drafts";

export const maxDuration = 300;

type Context = { params: { id: string } };

export async function POST(_request: Request, { params }: Context) {
  if (!z.string().uuid().safeParse(params.id).success) return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
  let admin: ReturnType<typeof createAdminClient> | null = null;
  const destinations: string[] = [];
  let claimCommitted = false;
  let claimToken: string | null = null;
  let safeToCompensate = true;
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
      .select("id,storage_path,mime_type").eq("draft_id", params.id).order("sort_order");
    if (photoError) {
      if (claimToken) await admin.rpc("release_preview_draft_claim", { p_draft_id: params.id, p_claim_token: claimToken });
      claimToken = null;
      return NextResponse.json({ error: "No se pudieron preparar las fotografías." }, { status: 503 });
    }

    const memorialId = crypto.randomUUID();
    for (const photo of photos ?? []) {
      const extension = photo.mime_type === "image/jpeg" ? "jpg" : photo.mime_type === "image/png" ? "png" : "webp";
      const destination = `${user.id}/${memorialId}/${photo.id}.${extension}`;
      const { data: blob, error: downloadError } = await admin.storage.from(PREVIEW_BUCKET).download(photo.storage_path);
      if (downloadError || !blob) throw new Error("No se pudo recuperar una fotografía temporal.");
      // Track the attempt before the remote call: an error response may hide a committed upload.
      // Compensation can then remove every attempted immutable destination path.
      destinations.push(destination);
      const { error: uploadError } = await admin.storage.from("memorial-uploads").upload(destination, blob, {
        contentType: photo.mime_type, cacheControl: "3600", upsert: false
      });
      if (uploadError) throw new Error("No se pudo transferir una fotografía al espacio privado de tu cuenta.");
    }

    // Once the RPC starts, a transport failure may hide a committed transaction.
    // Do not delete destination objects until the database outcome is reconciled.
    safeToCompensate = false;
    const { data: claimedId, error: claimError } = await userClient.rpc("claim_preview_draft", {
      p_draft_id: params.id, p_memorial_id: memorialId, p_token_hash: draft.token_hash, p_claim_token: claimToken
    });
    if (claimError || !claimedId) {
      const { data: outcome, error: reconcileError } = await admin.from("preview_drafts")
        .select("claimed_user_id,claimed_memorial_id")
        .eq("id", params.id).maybeSingle();
      if (reconcileError) {
        return NextResponse.json({ error: "No pudimos confirmar el resultado de la vinculación. Tus archivos privados se conservaron para evitar pérdida de datos; reintentá en unos instantes." }, { status: 503 });
      }
      if (outcome?.claimed_user_id === user.id && outcome.claimed_memorial_id) {
        if (outcome.claimed_memorial_id === memorialId) {
          claimCommitted = true;
          const response = NextResponse.json({ memorial_id: memorialId, already_claimed: false });
          response.cookies.set(previewCookieName(params.id), "", { path: "/api/preview-drafts/" + params.id, maxAge: 0 });
          return response;
        }
        safeToCompensate = true;
        if (destinations.length) await admin.storage.from("memorial-uploads").remove(destinations);
        const response = NextResponse.json({ memorial_id: outcome.claimed_memorial_id, already_claimed: true });
        response.cookies.set(previewCookieName(params.id), "", { path: "/api/preview-drafts/" + params.id, maxAge: 0 });
        return response;
      }
      safeToCompensate = true;
      if (claimToken) await admin.rpc("release_preview_draft_claim", { p_draft_id: params.id, p_claim_token: claimToken });
      if (destinations.length) await admin.storage.from("memorial-uploads").remove(destinations);
      if (outcome?.claimed_user_id && outcome.claimed_user_id !== user.id) {
        return NextResponse.json({ error: "Esta vista previa ya fue vinculada a otra cuenta." }, { status: 409 });
      }
      if (claimError?.message.includes("PREVIEW_DRAFT_EXPIRED")) return NextResponse.json({ error: "La vista previa venció. Creá una nueva para continuar." }, { status: 410 });
      return NextResponse.json({ error: "No se pudo vincular el homenaje a tu cuenta." }, { status: 409 });
    }

    safeToCompensate = true;
    if (claimedId !== memorialId) {
      if (destinations.length) await admin.storage.from("memorial-uploads").remove(destinations);
      const response = NextResponse.json({ memorial_id: claimedId, already_claimed: true });
      response.cookies.set(previewCookieName(params.id), "", { path: "/api/preview-drafts/" + params.id, maxAge: 0 });
      return response;
    }

    claimCommitted = true;
    const { data: oldPhotos } = await admin.from("preview_draft_photos").select("storage_path").eq("draft_id", params.id);
    const oldPaths = (oldPhotos ?? []).map(photo => photo.storage_path);
    if (oldPaths.length) {
      const { error: tempRemovalError } = await admin.storage.from(PREVIEW_BUCKET).remove(oldPaths);
      if (!tempRemovalError) await admin.from("preview_draft_photos").delete().eq("draft_id", params.id);
    }
    const response = NextResponse.json({ memorial_id: claimedId, already_claimed: false });
    response.cookies.set(previewCookieName(params.id), "", { path: `/api/preview-drafts/${params.id}`, maxAge: 0 });
    return response;
  } catch (error) {
    if (admin && claimToken && !claimCommitted) { try { await admin.rpc("release_preview_draft_claim", { p_draft_id: params.id, p_claim_token: claimToken }); } catch { /* lease expiry is the recovery path */ } }
    if (admin && destinations.length && safeToCompensate && !claimCommitted) { try { await admin.storage.from("memorial-uploads").remove(destinations); } catch { /* preserve the original error; orphaned objects remain private */ } }
    return NextResponse.json({ error: "No se pudo vincular el borrador. Si el proceso quedó interrumpido, volvé a consultar el estado antes de reintentar." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
