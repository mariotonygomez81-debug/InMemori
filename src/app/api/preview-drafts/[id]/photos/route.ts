import { NextResponse } from "next/server";
import { readRequestBytesLimited } from "@/lib/security/request-body-limit";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getOwnedPreviewDraft, MAX_PREVIEW_PHOTO_BYTES, PREVIEW_BUCKET } from "@/lib/preview-drafts";
import { validImageHeader } from "@/lib/preview-validation";
import { samePhotoBytes } from "@/lib/preview-upload-progress";
import { consumePublicRateLimit } from "@/lib/security/public-rate-limit";

const paramsSchema = z.string().uuid();
const extensions: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const maxDuration = 300;

type Context = { params: Promise<{ id: string }> };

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


export async function POST(request: Request, { params }: Context) { const { id } = await params; 
  if (!paramsSchema.safeParse(id).success) return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
  let admin: ReturnType<typeof createAdminClient> | null = null;
  let reservedId: string | null = null;
  let storagePath: string | null = null;
  let storageUploadStarted = false;
  let reusedPendingReservation = false;
  try {
    const draft = await getOwnedPreviewDraft(id);
    if (!draft) return NextResponse.json({ error: "La vista previa no existe, venció o no te pertenece." }, { status: 404 });

    // Photo uploads have their own trusted-IP budget: a single draft is capped
    // at three images, but anonymous visitors can create multiple drafts.
    const rate = await consumePublicRateLimit(request, "anonymous-preview-photo-upload", 20, 600);
    if (!rate.allowed) {
      if ("unavailable" in rate) {
        return NextResponse.json({ error: "La carga de fotografías no está disponible temporalmente." }, {
          status: 503, headers: { "Cache-Control": "no-store" }
        });
      }
      return NextResponse.json({ error: "Demasiadas cargas de fotografías. Intentá nuevamente más tarde." }, {
        status: 429,
        headers: { "Cache-Control": "no-store", "Retry-After": String(rate.retryAfterSeconds) }
      });
    }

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
    const { data: rows, error: rowsError } = await admin.from("preview_draft_photos")
      .select("id,storage_path,mime_type,byte_size,sort_order,upload_status")
      .eq("draft_id", id).order("sort_order");
    if (rowsError || !Array.isArray(rows)) {
      return NextResponse.json({ error: "No se pudo recuperar el estado de las fotografías." }, { status: 503 });
    }
    const nonReadyRows = rows.filter(row => row.upload_status !== "ready");
    if (nonReadyRows.some(row => row.upload_status !== "pending")) {
      return NextResponse.json({ error: "Una fotografía está en proceso de retirada. Intentá nuevamente cuando termine la limpieza." }, { status: 409 });
    }
    if (nonReadyRows.length > 1) {
      return NextResponse.json({ error: "Hay varias cargas pendientes. Conservamos sus referencias para limpieza segura; no se crearán reservas duplicadas." }, { status: 409 });
    }

    let sortOrder: number;
    const pending = nonReadyRows[0];
    if (pending) {
      if (pending.mime_type !== file.type || pending.byte_size !== file.size) {
        return NextResponse.json({ error: "Volvé a seleccionar la misma fotografía que quedó pendiente, respetando su formato y tamaño." }, { status: 409 });
      }
      reservedId = pending.id;
      storagePath = pending.storage_path;
      sortOrder = pending.sort_order;
      reusedPendingReservation = true;

      // If the earlier timed-out upload actually completed, acknowledge that exact
      // object instead of uploading a duplicate or treating its signed URL as proof.
      const pendingStoragePath = pending.storage_path;
      const { data: existingObject } = await admin.storage.from(PREVIEW_BUCKET).download(pendingStoragePath);
      if (existingObject) {
        const storedBytes = new Uint8Array(await existingObject.arrayBuffer());
        const submittedBytes = new Uint8Array(await file.arrayBuffer());
        if (!samePhotoBytes(storedBytes, submittedBytes)) {
          return NextResponse.json({ error: "La fotografía pendiente no coincide con el archivo seleccionado. Conservamos la referencia original para limpieza segura." }, { status: 409 });
        }
        const { data: finalized, error: finalizeError } = await admin.rpc("finalize_preview_photo_upload", { p_photo_id: reservedId });
        if (finalizeError || finalized !== true) throw new Error("No se pudo confirmar la fotografía temporal.");
        return NextResponse.json({ photo_id: reservedId, sort_order: sortOrder, resumed: true }, { status: 200 });
      }
    } else {
      storagePath = `${id}/${crypto.randomUUID()}.${extension}`;
      const { data: reservationData, error: reserveError } = await admin.rpc("reserve_preview_photo", {
        p_draft_id: id, p_storage_path: storagePath, p_mime_type: file.type, p_byte_size: file.size
      }).single();
      const reservation = reservationData as { photo_id: string; sort_order: number } | null;
      if (reserveError || !reservation) {
        const status = reserveError?.message.includes("PREVIEW_PHOTO_LIMIT") ? 409 : 404;
        return NextResponse.json({ error: status === 409 ? "La vista previa admite hasta 3 fotografías." : "La vista previa venció o no está disponible." }, { status });
      }
      reservedId = reservation.photo_id;
      sortOrder = reservation.sort_order;
    }

    if (!reservedId || !storagePath) throw new Error("PREVIEW_PHOTO_RESERVATION_MISSING");
    const activePhotoId = reservedId;
    const activeStoragePath = storagePath;

    // Reuse the durable pending path. upsert:false prevents overwriting an object
    // that may have completed between the existence check and this retry.
    storageUploadStarted = true;
    const { error: uploadError } = await admin.storage.from(PREVIEW_BUCKET)
      .upload(activeStoragePath, file, { contentType: file.type, cacheControl: "600", upsert: false });
    if (uploadError) {
      // A concurrent/late first upload may have won the race. Confirm exact bytes
      // before finalizing; never acknowledge an object merely because it exists.
      const { data: racedObject } = await admin.storage.from(PREVIEW_BUCKET).download(activeStoragePath);
      if (!racedObject) throw new Error("No se pudo confirmar el resultado de la carga privada.");
      const storedBytes = new Uint8Array(await racedObject.arrayBuffer());
      const submittedBytes = new Uint8Array(await file.arrayBuffer());
      if (!samePhotoBytes(storedBytes, submittedBytes)) {
        throw new Error("La fotografía almacenada no coincide con el archivo seleccionado.");
      }
    }
    const { data: finalized, error: finalizeError } = await admin.rpc("finalize_preview_photo_upload", { p_photo_id: activePhotoId });
    if (finalizeError || finalized !== true) throw new Error("No se pudo confirmar la fotografía temporal.");
    return NextResponse.json({ photo_id: activePhotoId, sort_order: sortOrder, resumed: reusedPendingReservation }, { status: reusedPendingReservation ? 200 : 201 });
  } catch {
    // Cleanup must never mask the generic response or expose provider errors.
    if (admin && reservedId && !storageUploadStarted && !reusedPendingReservation) {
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
