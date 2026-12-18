import { NextResponse } from "next/server";
import { readRequestBytesLimited } from "@/lib/security/request-body-limit";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getOwnedPreviewDraft, MAX_PREVIEW_PHOTO_BYTES, PREVIEW_BUCKET } from "@/lib/preview-drafts";
import { validImageHeader } from "@/lib/preview-validation";

const paramsSchema = z.string().uuid();
const extensions: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const maxDuration = 300;

type Context = { params: { id: string } };

const MAX_MULTIPART_BODY_BYTES = 6 * 1024 * 1024;
async function readBoundedPhotoForm(request: Request): Promise<FormData | null> {
  const declared = request.headers.get("content-length");
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > MAX_MULTIPART_BODY_BYTES)) return null;
  const bounded = await readRequestBytesLimited(request, MAX_MULTIPART_BODY_BYTES);
  if (!bounded.ok) return null;
  try {
    const copy = new Request(request.url, {
      method: "POST",
      headers: request.headers,
      body: bounded.bytes.buffer as ArrayBuffer
    });
    return await copy.formData();
  } catch {
    return null;
  }
}


export async function POST(request: Request, { params }: Context) {
  if (!paramsSchema.safeParse(params.id).success) return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
  let admin: ReturnType<typeof createAdminClient> | null = null;
  let reservedId: string | null = null;
  let storagePath: string | null = null;
  let storageUploadStarted = false;
  try {
    const draft = await getOwnedPreviewDraft(params.id);
    if (!draft) return NextResponse.json({ error: "La vista previa no existe, venció o no te pertenece." }, { status: 404 });
    const form = await readBoundedPhotoForm(request);
    if (!form) return NextResponse.json({ error: "La solicitud supera el tamaño permitido o el formulario es inválido." }, { status: 413, headers: { "Cache-Control": "no-store" } });
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "Seleccioná una fotografía." }, { status: 400 });
    const extension = extensions[file.type];
    if (!extension) return NextResponse.json({ error: "Solo se permiten JPG, PNG o WebP." }, { status: 415 });
    if (file.size < 1 || file.size > MAX_PREVIEW_PHOTO_BYTES) return NextResponse.json({ error: "Cada fotografía debe pesar como máximo 5 MB." }, { status: 413 });
    const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    if (!validImageHeader(file.type, bytes)) return NextResponse.json({ error: "El contenido no coincide con una imagen JPG, PNG o WebP válida." }, { status: 415 });

    admin = createAdminClient();
    storagePath = `${params.id}/${crypto.randomUUID()}.${extension}`;
    const { data: reservationData, error: reserveError } = await admin.rpc("reserve_preview_photo", {
      p_draft_id: params.id, p_storage_path: storagePath, p_mime_type: file.type, p_byte_size: file.size
    }).single();
    const reservation = reservationData as { photo_id: string; sort_order: number } | null;
    if (reserveError || !reservation) {
      const status = reserveError?.message.includes("PREVIEW_PHOTO_LIMIT") ? 409 : 404;
      return NextResponse.json({ error: status === 409 ? "La vista previa admite hasta 3 fotografías." : "La vista previa venció o no está disponible." }, { status });
    }
    reservedId = reservation.photo_id;
    // From this point onward, Storage may materialize the object even if the
    // request fails or its response is lost. Keep the pending row as its durable
    // cleanup reference; never release it based on an ambiguous provider result.
    storageUploadStarted = true;
    const { error: uploadError } = await admin.storage.from(PREVIEW_BUCKET)
      .upload(storagePath, file, { contentType: file.type, cacheControl: "600", upsert: false });
    if (uploadError) throw new Error("No se pudo guardar la fotografía en el almacenamiento privado.");
    const { data: finalized, error: finalizeError } = await admin.rpc("finalize_preview_photo_upload", { p_photo_id: reservedId });
    if (finalizeError || finalized !== true) throw new Error("No se pudo confirmar la fotografía temporal.");
    return NextResponse.json({ photo_id: reservedId, sort_order: reservation.sort_order }, { status: 201 });
  } catch {
    // Cleanup must never mask the generic response or expose provider errors.
    if (admin && reservedId && !storageUploadStarted) {
      // The provider was never called, so releasing this unused reservation is safe.
      // The RPC keeps a deleting tombstone for the expiry worker; it does not delete inline.
      try { await admin.rpc("release_preview_photo", { p_photo_id: reservedId }); } catch { /* expiry cleanup is the fallback */ }
    }
    // Once upload invocation began, preserve the pending/ready metadata row. A
    // provider timeout/error is ambiguous: the object may still be written later.
    // The expired-draft worker owns removal using this durable storage_path.
    return NextResponse.json({ error: "No se pudo cargar la fotografía." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
