import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { readJsonBodyLimited, readRequestBytesLimited, requestBodyErrorResponse } from "@/lib/security/request-body-limit";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isPaidOrder } from "@/lib/memorial-wizard";
import { PAID_PHOTO_MAX_BYTES, paidPhotoExtension, paidPhotoPlanLimit, validPaidPhotoHeader } from "@/lib/paid-photo-validation";

const BUCKET = "memorial-uploads";
const uuidSchema = z.string().uuid();
type Context = { params: Promise<{ id: string }> };

export const maxDuration = 300;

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


async function getOwnerContext(memorialId: string, allowPublishedRead = false) {
  const userClient = await createClient();
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError) return { response: NextResponse.json({ error: "No se pudo verificar la sesión." }, { status: 503 }) };
  if (!user) return { response: NextResponse.json({ error: "Iniciá sesión." }, { status: 401 }) };
  const { data: memorial, error } = await userClient.from("memorials")
    .select("id,user_id,order_id,is_public,is_preview_draft,orders(id,user_id,status,paid_at,mp_payment_id,mp_provider_status,amount_ars,plans(slug,max_photos,price_ars))")
    .eq("id", memorialId).eq("user_id", user.id).maybeSingle();
  if (error) return { response: NextResponse.json({ error: "No se pudo verificar el homenaje." }, { status: 503 }) };
  const isPrivateDraft = memorial?.is_preview_draft === true && memorial.is_public === false;
  const isPublished = memorial?.is_preview_draft === false && memorial.is_public === true;
  if (!memorial || !memorial.order_id || (!isPrivateDraft && !(allowPublishedRead && isPublished))) {
    return { response: NextResponse.json({ error: "No se encontró un homenaje pago propio disponible." }, { status: 404 }) };
  }
  const order = Array.isArray(memorial.orders) ? memorial.orders[0] : memorial.orders;
  const plan = order && (Array.isArray(order.plans) ? order.plans[0] : order.plans);
  if (!order || order.user_id !== user.id ||
      !isPaidOrder(order.status, order.paid_at, order.mp_payment_id, order.mp_provider_status) ||
      !plan || Number(order.amount_ars) !== Number(plan.price_ars)) {
    return { response: NextResponse.json({ error: "La orden no tiene un pago aprobado y verificable." }, { status: 403 }) };
  }
  const limit = paidPhotoPlanLimit(plan.slug, Number(plan.max_photos));
  if (!limit) return { response: NextResponse.json({ error: "El plan contratado no tiene un cupo fotográfico válido." }, { status: 409 }) };
  return { userClient, user, memorial, order, plan, limit, isPublished };
}

function rpcStatus(message: string): number {
  if (/PAID_PHOTO_LIMIT|DUPLICATE_PHOTO|media_items_memorial_photo_hash_uidx/.test(message)) return 409;
  if (/PHOTO_NOT_FOUND|PHOTO_REPLACEMENT_NOT_FOUND|PAID_MEMORIAL_NOT_OWNED/.test(message)) return 404;
  if (/ORDER_PAYMENT_NOT_VERIFIED|ORDER_PLAN_INVALID/.test(message)) return 403;
  if (/INVALID_PHOTO_ORDER|INVALID_PAID_PHOTO_METADATA/.test(message)) return 400;
  return 500;
}

export async function GET(_request: Request, { params }: Context) { const { id } = await params; 
  const privateHeaders = { "Cache-Control": "private, no-store, max-age=0, must-revalidate", "Vary": "Cookie" };
  if (!uuidSchema.safeParse(id).success) return NextResponse.json({ error: "Identificador inválido." }, { status: 400, headers: privateHeaders });
  try {
    const ctx = await getOwnerContext(id, true);
    if ("response" in ctx && ctx.response) {
      for (const [name, value] of Object.entries(privateHeaders)) ctx.response.headers.set(name, value);
      return ctx.response;
    }
    const admin = createAdminClient();
    const { data, error } = await admin.from("media_items").select("id,storage_path,sort_order,created_at,mime_type,byte_size")
      .eq("memorial_id", id).eq("owner_id", ctx.user.id).eq("media_type", "photo").eq("upload_status", "ready").order("sort_order", { ascending: true });
    if (error) return NextResponse.json({ error: "No se pudo recuperar la galería. Intentá nuevamente." }, { status: 503, headers: { "Cache-Control": "private, no-store, max-age=0, must-revalidate", "Vary": "Cookie" } });
    const signedPhotos = await Promise.all((data ?? []).map(async photo => {
      const { data: signed, error: signedError } = await admin.storage.from(BUCKET).createSignedUrl(photo.storage_path, 900);
      return { photo, signedUrl: signed?.signedUrl, error: signedError };
    }));
    if (signedPhotos.some(item => item.error || typeof item.signedUrl !== "string" || !item.signedUrl)) {
      return NextResponse.json({ error: "No se pudieron preparar todas las fotografías de la galería." }, {
        status: 503,
        headers: { "Cache-Control": "private, no-store, max-age=0, must-revalidate", "Vary": "Cookie" }
      });
    }
    const photos = signedPhotos.map(({ photo, signedUrl }) => ({
      id: photo.id, sort_order: photo.sort_order, created_at: photo.created_at,
      mime_type: photo.mime_type, byte_size: photo.byte_size, url: signedUrl as string
    }));
    return NextResponse.json({ photos, limit: ctx.limit, count: photos.length, remaining: Math.max(0, ctx.limit - photos.length), plan: ctx.plan.slug, published: ctx.isPublished }, { headers: { "Cache-Control": "private, no-store, max-age=0, must-revalidate", "Vary": "Cookie" } });
  } catch { return NextResponse.json({ error: "La galería no está disponible." }, { status: 503, headers: { "Cache-Control": "private, no-store, max-age=0, must-revalidate", "Vary": "Cookie" } }); }
}

async function postFreePreviewPhoto(request: Request, memorialId: string, userId: string, userClient: Awaited<ReturnType<typeof createClient>>) {
  let reservedPhotoId: string | null = null;
  try {
    const form = await readBoundedPhotoForm(request);
    if (!form) return NextResponse.json({ error: "La solicitud supera el tamaño permitido o el formulario es inválido." }, { status: 413, headers: { "Cache-Control": "no-store" } });
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "Seleccioná una fotografía." }, { status: 400 });
    const extension = paidPhotoExtension(file.type);
    if (!extension) return NextResponse.json({ error: "Solo se permiten JPG, PNG o WebP." }, { status: 415 });
    if (file.size < 1 || file.size > PAID_PHOTO_MAX_BYTES) return NextResponse.json({ error: "Cada fotografía debe pesar como máximo 5 MB." }, { status: 413 });
    const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    if (!validPaidPhotoHeader(file.type, header)) return NextResponse.json({ error: "La firma binaria no coincide con la imagen." }, { status: 415 });

    // Persist a pending reference before Storage. Ambiguous responses remain recoverable.
    const storagePath = userId + "/" + memorialId + "/" + crypto.randomUUID() + "." + extension;
    const { data: reservation, error: reserveError } = await userClient.rpc("reserve_free_memorial_photo", {
      p_memorial_id: memorialId, p_owner_id: userId, p_storage_path: storagePath,
      p_mime_type: file.type, p_byte_size: file.size
    }).single();
    if (reserveError || !reservation) {
      const limited = /MEMORIAL_PHOTO_LIMIT/.test(reserveError?.message ?? "");
      return NextResponse.json({ error: limited ? "La vista previa gratuita admite hasta 3 fotografías." : "No se pudo reservar la fotografía." },
        { status: limited ? 409 : 503, headers: { "Cache-Control": "no-store" } });
    }
    reservedPhotoId = (reservation as { media_id: string }).media_id;
    const { error: uploadError } = await userClient.storage.from(BUCKET).upload(storagePath, file, {
      contentType: file.type, cacheControl: "3600", upsert: false
    });
    if (uploadError) throw new Error("FREE_PHOTO_UPLOAD_FAILED");

    const { data: finalized, error: finalizeError } = await userClient.rpc("finalize_free_memorial_photo", {
      p_media_id: reservedPhotoId, p_owner_id: userId
    });
    if (finalizeError || finalized !== true) {
      // A lost RPC response may hide a committed finalization. Reconcile before release.
      const { data: reconciled, error: reconcileError } = await userClient.from("media_items")
        .select("id,storage_path,media_type,created_at,upload_status")
        .eq("id", reservedPhotoId).eq("owner_id", userId).eq("memorial_id", memorialId)
        .eq("upload_status", "ready").maybeSingle();
      if (!reconcileError && reconciled?.storage_path === storagePath) {
        reservedPhotoId = null;
        const { upload_status: _uploadStatus, ...media } = reconciled;
        return NextResponse.json({ media }, { status: 201, headers: { "Cache-Control": "no-store" } });
      }
      throw new Error("FREE_PHOTO_FINALIZATION_UNCONFIRMED");
    }

    const { data: media, error: mediaError } = await userClient.from("media_items")
      .select("id,storage_path,media_type,created_at")
      .eq("id", reservedPhotoId).eq("owner_id", userId).eq("memorial_id", memorialId)
      .eq("upload_status", "ready").single();
    if (mediaError || !media) throw new Error("FREE_PHOTO_METADATA_READ_UNCONFIRMED");
    reservedPhotoId = null;
    return NextResponse.json({ media }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch {
    // Never remove Storage inline: an upload may finish after this response.
    // If release fails, pending remains for the bounded 15-minute stale sweep.
    if (reservedPhotoId) {
      try { await userClient.rpc("release_free_memorial_photo", { p_media_id: reservedPhotoId, p_owner_id: userId }); }
      catch { /* durable pending reservation remains the recovery reference */ }
    }
    return NextResponse.json({ error: "No se pudo cargar la fotografía. Intentá nuevamente." },
      { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

export async function POST(request: Request, { params }: Context) { const { id } = await params; 
  if (!uuidSchema.safeParse(id).success) return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
  let admin: ReturnType<typeof createAdminClient> | null = null;
  let mediaId: string | null = null;
  let storagePath: string | null = null;
  let ownerId: string | null = null;
  try {
    const userClient = await createClient();
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError) return NextResponse.json({ error: "No se pudo verificar la sesión. Intentá nuevamente." }, { status: 503 });
    if (!user) return NextResponse.json({ error: "Iniciá sesión." }, { status: 401 });
    const { data: ownedMemorial, error: ownedError } = await userClient.from("memorials")
      .select("id,order_id,is_preview_draft,is_public").eq("id",id).eq("user_id",user.id).maybeSingle();
    if (ownedError) return NextResponse.json({ error: "No se pudo verificar el borrador. Intentá nuevamente." }, { status: 503 });
    if (!ownedMemorial || !ownedMemorial.is_preview_draft || ownedMemorial.is_public) {
      return NextResponse.json({ error: "No se encontró un borrador propio editable." }, { status: 404 });
    }
    if (!ownedMemorial.order_id) return await postFreePreviewPhoto(request,id,user.id,userClient);
    const ctx = await getOwnerContext(id);
    if ("response" in ctx) return ctx.response;
    ownerId = ctx.user.id;
    const form = await readBoundedPhotoForm(request);
    if (!form) return NextResponse.json({ error: "La solicitud supera el tamaño permitido o el formulario es inválido." }, { status: 413, headers: { "Cache-Control": "no-store" } });
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "Seleccioná una fotografía." }, { status: 400 });
    const extension = paidPhotoExtension(file.type);
    if (!extension) return NextResponse.json({ error: "Solo se permiten JPG, PNG o WebP." }, { status: 415 });
    if (file.size < 1 || file.size > PAID_PHOTO_MAX_BYTES) return NextResponse.json({ error: "Cada fotografía debe pesar como máximo 5 MB." }, { status: 413 });
    const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    if (!validPaidPhotoHeader(file.type, header)) return NextResponse.json({ error: "La firma binaria no coincide con el tipo de imagen." }, { status: 415 });
    const replacementValue = form.get("replaceMediaId");
    const replacementId = replacementValue ? String(replacementValue) : null;
    if (replacementId && !uuidSchema.safeParse(replacementId).success) return NextResponse.json({ error: "Identificador de reemplazo inválido." }, { status: 400 });
    admin = createAdminClient();
    storagePath = `${ctx.user.id}/${id}/${crypto.randomUUID()}.${extension}`;
    const contentHash = createHash("sha256").update(Buffer.from(await file.arrayBuffer())).digest("hex");
    const { data: reservation, error: reserveError } = await admin.rpc("reserve_paid_memorial_photo", {
      p_memorial_id: id, p_owner_id: ctx.user.id, p_storage_path: storagePath,
      p_mime_type: file.type, p_byte_size: file.size, p_content_sha256: contentHash, p_replacement_id: replacementId
    }).single();
    if (reserveError || !reservation) {
      const message = reserveError?.message ?? "No se pudo reservar el cupo fotográfico.";
      if (/DUPLICATE_PHOTO|media_items_memorial_photo_hash_uidx/.test(message)) {
        // A previous POST may have committed its upload/finalization while its HTTP
        // response was lost. Treat the already-ready identical asset as an idempotent
        // replay; pending/deleting rows remain non-success and follow normal recovery.
        const { data: existingPhoto, error: duplicateLookupError } = await admin.from("media_items")
          .select("id,sort_order,created_at,mime_type,byte_size")
          .eq("memorial_id", id).eq("owner_id", ctx.user.id)
          .eq("media_type", "photo").eq("content_sha256", contentHash)
          .eq("upload_status", "ready").maybeSingle();
        if (!duplicateLookupError && existingPhoto) {
          return NextResponse.json({
            message: "La fotografía ya estaba cargada en esta galería.",
            alreadyPresent: true,
            photo: existingPhoto
          }, { status: 200, headers: { "Cache-Control": "no-store" } });
        }
      }
      return NextResponse.json({ error: /PAID_PHOTO_LIMIT/.test(message) ? `El plan admite hasta ${ctx.limit} fotografías.` : /DUPLICATE_PHOTO|media_items_memorial_photo_hash_uidx/.test(message) ? "Esta fotografía ya está en la galería o su carga anterior sigue en recuperación." : "No se pudo reservar la fotografía para este homenaje." }, { status: rpcStatus(message) });
    }
    mediaId = (reservation as { media_id: string }).media_id;
    const { error: uploadError } = await admin.storage.from(BUCKET).upload(storagePath, file, { contentType: file.type, cacheControl: "3600", upsert: false });
    if (uploadError) throw new Error("No se pudo guardar la fotografía en el almacenamiento privado.");
    const { data: finalized, error: finalizeError } = await admin.rpc("finalize_paid_memorial_photo", { p_media_id: mediaId, p_owner_id: ctx.user.id });
    if (finalizeError || finalized !== true) throw new Error("No se pudo confirmar la fotografía en la galería.");
    mediaId = null; storagePath = null;
    return NextResponse.json({ message: replacementId ? "Fotografía reemplazada." : "Fotografía agregada." }, { status: 201 });
  } catch {
    // Cleanup is best-effort; never replace the safe response with provider details.
    if (admin && mediaId && ownerId) {
      try { await admin.rpc("release_paid_memorial_photo", { p_media_id: mediaId, p_owner_id: ownerId }); } catch { /* reservation expiry remains the recovery path */ }
    }
    return NextResponse.json({ error: "No se pudo cargar la fotografía. Intentá nuevamente." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

export async function PATCH(request: Request, { params }: Context) { const { id } = await params; 
  if (!uuidSchema.safeParse(id).success) return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
  try {
    const ctx = await getOwnerContext(id);
    if ("response" in ctx) return ctx.response;
    let raw: unknown; try { raw = await readJsonBodyLimited(request, 8192); } catch (error) { return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "Orden de fotografías inválido." }, { status: 400 }); }
    const body = z.object({ photoIds: z.array(z.string().uuid()).max(60) }).strict().safeParse(raw);
    if (!body.success) return NextResponse.json({ error: "Orden de fotografías inválido." }, { status: 400 });
    const admin = createAdminClient();
    const { error } = await admin.rpc("reorder_paid_memorial_photos", { p_memorial_id: id, p_owner_id: ctx.user.id, p_photo_ids: body.data.photoIds });
    if (error) return NextResponse.json({ error: "No se pudo guardar el orden de la galería." }, { status: rpcStatus(error.message) });
    return NextResponse.json({ success: true });
  } catch { return NextResponse.json({ error: "No se pudo ordenar la galería." }, { status: 503 }); }
}

export async function DELETE(request: Request, { params }: Context) { const { id } = await params; 
  if (!uuidSchema.safeParse(id).success) return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
  try {
    const ctx = await getOwnerContext(id);
    if ("response" in ctx) return ctx.response;
    let raw: unknown; try { raw = await readJsonBodyLimited(request, 8192); } catch (error) { return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "Fotografía inválida." }, { status: 400 }); }
    const body = z.object({ mediaId: z.string().uuid() }).strict().safeParse(raw);
    if (!body.success) return NextResponse.json({ error: "Fotografía inválida." }, { status: 400 });
    const admin = createAdminClient();
    const { data: queued, error } = await admin.rpc("request_delete_paid_memorial_photo", {
      p_media_id: body.data.mediaId, p_owner_id: ctx.user.id
    });
    if (error || !queued) return NextResponse.json({ error: "No se pudo programar la eliminación segura de la fotografía." }, { status: error ? rpcStatus(error.message) : 503 });
    return NextResponse.json({ success: true, cleanupPending: true }, { status: 202 });
  } catch { return NextResponse.json({ error: "No se pudo eliminar la fotografía." }, { status: 503 }); }
}
