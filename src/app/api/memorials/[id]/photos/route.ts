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


async function getOwnerContext(memorialId: string) {
  const userClient = await createClient();
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user) return { response: NextResponse.json({ error: "Iniciá sesión." }, { status: 401 }) };
  const { data: memorial, error } = await userClient.from("memorials")
    .select("id,user_id,order_id,is_public,is_preview_draft,orders(id,user_id,status,paid_at,mp_payment_id,mp_provider_status,amount_ars,plans(slug,max_photos,price_ars))")
    .eq("id", memorialId).eq("user_id", user.id).maybeSingle();
  if (error || !memorial || !memorial.order_id || memorial.is_public || !memorial.is_preview_draft) {
    return { response: NextResponse.json({ error: "No se encontró un homenaje pago propio editable." }, { status: 404 }) };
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
  return { userClient, user, memorial, order, plan, limit };
}

function rpcStatus(message: string): number {
  if (/PAID_PHOTO_LIMIT|DUPLICATE_PHOTO|media_items_memorial_photo_hash_uidx/.test(message)) return 409;
  if (/PHOTO_NOT_FOUND|PHOTO_REPLACEMENT_NOT_FOUND|PAID_MEMORIAL_NOT_OWNED/.test(message)) return 404;
  if (/ORDER_PAYMENT_NOT_VERIFIED|ORDER_PLAN_INVALID/.test(message)) return 403;
  if (/INVALID_PHOTO_ORDER|INVALID_PAID_PHOTO_METADATA/.test(message)) return 400;
  return 500;
}

export async function GET(_request: Request, { params }: Context) {
  if (!uuidSchema.safeParse(params.id).success) return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
  try {
    const ctx = await getOwnerContext(params.id);
    if ("response" in ctx) return ctx.response;
    const admin = createAdminClient();
    const { data, error } = await admin.from("media_items").select("id,storage_path,sort_order,created_at,mime_type,byte_size")
      .eq("memorial_id", params.id).eq("owner_id", ctx.user.id).eq("media_type", "photo").eq("upload_status", "ready").order("sort_order", { ascending: true });
    if (error) return NextResponse.json({ error: "No se pudo recuperar la galería." }, { status: 500 });
    const photos = await Promise.all((data ?? []).map(async photo => {
      const { data: signed, error: signedError } = await admin.storage.from(BUCKET).createSignedUrl(photo.storage_path, 900);
      return { id: photo.id, sort_order: photo.sort_order, created_at: photo.created_at, mime_type: photo.mime_type, byte_size: photo.byte_size, url: signedError ? null : signed?.signedUrl ?? null };
    }));
    return NextResponse.json({ photos, limit: ctx.limit, count: photos.length, remaining: Math.max(0, ctx.limit - photos.length), plan: ctx.plan.slug }, { headers: { "Cache-Control": "no-store, max-age=0", "Vary": "Cookie" } });
  } catch { return NextResponse.json({ error: "La galería no está disponible." }, { status: 503 }); }
}

async function postFreePreviewPhoto(request: Request, memorialId: string, userId: string, userClient: Awaited<ReturnType<typeof createClient>>) {
  let storagePath: string | null = null;
  try {
    const form = await readBoundedPhotoForm(request);
    if (!form) return NextResponse.json({ error: "La solicitud supera el tamaño permitido o el formulario es inválido." }, { status: 413, headers: { "Cache-Control": "no-store" } });
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "Seleccioná una fotografía." }, { status: 400 });
    const extension = paidPhotoExtension(file.type);
    if (!extension) return NextResponse.json({ error: "Solo se permiten JPG, PNG o WebP." }, { status: 415 });
    if (file.size < 1 || file.size > PAID_PHOTO_MAX_BYTES) return NextResponse.json({ error: "Cada fotografía debe pesar como máximo 5 MB." }, { status: 413 });
    const header = new Uint8Array(await file.slice(0,12).arrayBuffer());
    if (!validPaidPhotoHeader(file.type,header)) return NextResponse.json({ error: "La firma binaria no coincide con la imagen." }, { status: 415 });
    const { count, error: countError } = await userClient.from("media_items").select("id",{count:"exact",head:true})
      .eq("memorial_id",memorialId).eq("owner_id",userId).eq("media_type","photo");
    if (countError) return NextResponse.json({ error: "No se pudo comprobar el límite gratuito." },{status:500});
    if ((count ?? 0)>=3) return NextResponse.json({ error: "La vista previa gratuita admite hasta 3 fotografías." },{status:409});
    storagePath = `${userId}/${memorialId}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await userClient.storage.from(BUCKET).upload(storagePath,file,{contentType:file.type,cacheControl:"3600",upsert:false});
    if (uploadError) return NextResponse.json({ error: "No se pudo cargar la fotografía privada." },{status:500});
    const { data: media,error: mediaError } = await userClient.from("media_items").insert({
      memorial_id:memorialId,owner_id:userId,media_type:"photo",storage_path:storagePath,sort_order:count ?? 0
    }).select("id,storage_path,media_type,created_at").single();
    if (mediaError) {
      await userClient.storage.from(BUCKET).remove([storagePath]); storagePath=null;
      return NextResponse.json({ error: mediaError.message.includes("MEMORIAL_PHOTO_LIMIT") ? "La vista previa gratuita admite hasta 3 fotografías." : "No se pudo asociar la fotografía." },
        {status:mediaError.message.includes("MEMORIAL_PHOTO_LIMIT") ? 409 : 500});
    }
    storagePath=null;
    return NextResponse.json({media},{status:201});
  } catch {
    if (storagePath) await userClient.storage.from(BUCKET).remove([storagePath]);
    return NextResponse.json({error:"No se pudo cargar la fotografía."},{status:503});
  }
}

export async function POST(request: Request, { params }: Context) {
  if (!uuidSchema.safeParse(params.id).success) return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
  let admin: ReturnType<typeof createAdminClient> | null = null;
  let mediaId: string | null = null;
  let storagePath: string | null = null;
  let ownerId: string | null = null;
  let replacedStoragePath: string | null = null;
  try {
    const userClient = await createClient();
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Iniciá sesión." }, { status: 401 });
    const { data: ownedMemorial, error: ownedError } = await userClient.from("memorials")
      .select("id,order_id,is_preview_draft,is_public").eq("id",params.id).eq("user_id",user.id).maybeSingle();
    if (ownedError || !ownedMemorial || !ownedMemorial.is_preview_draft || ownedMemorial.is_public) {
      return NextResponse.json({ error: "No se encontró un borrador propio editable." }, { status: 404 });
    }
    if (!ownedMemorial.order_id) return await postFreePreviewPhoto(request,params.id,user.id,userClient);
    const ctx = await getOwnerContext(params.id);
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
    if (replacementId) {
      const { data: previous, error: previousError } = await admin.from("media_items").select("storage_path")
        .eq("id",replacementId).eq("memorial_id",params.id).eq("owner_id",ctx.user.id).eq("upload_status","ready").maybeSingle();
      if (previousError || !previous) return NextResponse.json({ error: "La fotografía que querés reemplazar no existe." },{status:404});
      replacedStoragePath = previous.storage_path;
    }
    storagePath = `${ctx.user.id}/${params.id}/${crypto.randomUUID()}.${extension}`;
    const contentHash = createHash("sha256").update(Buffer.from(await file.arrayBuffer())).digest("hex");
    const { data: reservation, error: reserveError } = await admin.rpc("reserve_paid_memorial_photo", {
      p_memorial_id: params.id, p_owner_id: ctx.user.id, p_storage_path: storagePath,
      p_mime_type: file.type, p_byte_size: file.size, p_content_sha256: contentHash, p_replacement_id: replacementId
    }).single();
    if (reserveError || !reservation) {
      const message = reserveError?.message ?? "No se pudo reservar el cupo fotográfico.";
      return NextResponse.json({ error: /PAID_PHOTO_LIMIT/.test(message) ? `El plan admite hasta ${ctx.limit} fotografías.` : /DUPLICATE_PHOTO|media_items_memorial_photo_hash_uidx/.test(message) ? "Esta fotografía ya está en la galería." : "No se pudo reservar la fotografía para este homenaje." }, { status: rpcStatus(message) });
    }
    mediaId = (reservation as { media_id: string }).media_id;
    const { error: uploadError } = await admin.storage.from(BUCKET).upload(storagePath, file, { contentType: file.type, cacheControl: "3600", upsert: false });
    if (uploadError) throw new Error("No se pudo guardar la fotografía en el almacenamiento privado.");
    const { data: finalized, error: finalizeError } = await admin.rpc("finalize_paid_memorial_photo", { p_media_id: mediaId, p_owner_id: ctx.user.id });
    if (finalizeError || finalized !== true) throw new Error("No se pudo confirmar la fotografía en la galería.");
    mediaId = null; storagePath = null;
    if (replacedStoragePath) await admin.storage.from(BUCKET).remove([replacedStoragePath]);
    return NextResponse.json({ message: replacementId ? "Fotografía reemplazada." : "Fotografía agregada." }, { status: 201 });
  } catch {
    // Cleanup is best-effort; never replace the safe response with provider details.
    if (admin && mediaId && ownerId) {
      try { await admin.rpc("release_paid_memorial_photo", { p_media_id: mediaId, p_owner_id: ownerId }); } catch { /* reservation expiry remains the recovery path */ }
    }
    if (admin && storagePath) {
      try { await admin.storage.from(BUCKET).remove([storagePath]); } catch { /* private orphan remains eligible for cleanup */ }
    }
    return NextResponse.json({ error: "No se pudo cargar la fotografía. Intentá nuevamente." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

export async function PATCH(request: Request, { params }: Context) {
  if (!uuidSchema.safeParse(params.id).success) return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
  try {
    const ctx = await getOwnerContext(params.id);
    if ("response" in ctx) return ctx.response;
    let raw: unknown; try { raw = await readJsonBodyLimited(request, 8192); } catch (error) { return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "Orden de fotografías inválido." }, { status: 400 }); }
    const body = z.object({ photoIds: z.array(z.string().uuid()).max(60) }).strict().safeParse(raw);
    if (!body.success) return NextResponse.json({ error: "Orden de fotografías inválido." }, { status: 400 });
    const admin = createAdminClient();
    const { error } = await admin.rpc("reorder_paid_memorial_photos", { p_memorial_id: params.id, p_owner_id: ctx.user.id, p_photo_ids: body.data.photoIds });
    if (error) return NextResponse.json({ error: "No se pudo guardar el orden de la galería." }, { status: rpcStatus(error.message) });
    return NextResponse.json({ success: true });
  } catch { return NextResponse.json({ error: "No se pudo ordenar la galería." }, { status: 503 }); }
}

export async function DELETE(request: Request, { params }: Context) {
  if (!uuidSchema.safeParse(params.id).success) return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
  try {
    const ctx = await getOwnerContext(params.id);
    if ("response" in ctx) return ctx.response;
    let raw: unknown; try { raw = await readJsonBodyLimited(request, 8192); } catch (error) { return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "Fotografía inválida." }, { status: 400 }); }
    const body = z.object({ mediaId: z.string().uuid() }).strict().safeParse(raw);
    if (!body.success) return NextResponse.json({ error: "Fotografía inválida." }, { status: 400 });
    const admin = createAdminClient();
    const { data: media } = await admin.from("media_items").select("storage_path")
      .eq("id", body.data.mediaId).eq("memorial_id", params.id).eq("owner_id", ctx.user.id).eq("upload_status", "ready").maybeSingle();
    if (!media) return NextResponse.json({ error: "Fotografía no encontrada." }, { status: 404 });
    const { error: storageError } = await admin.storage.from(BUCKET).remove([media.storage_path]);
    if (storageError) return NextResponse.json({ error: "No se pudo eliminar el archivo privado." }, { status: 502 });
    const { error } = await admin.rpc("delete_paid_memorial_photo", { p_media_id: body.data.mediaId, p_owner_id: ctx.user.id });
    if (error) return NextResponse.json({ error: "No se pudo eliminar el registro de la fotografía." }, { status: rpcStatus(error.message) });
    return NextResponse.json({ success: true });
  } catch { return NextResponse.json({ error: "No se pudo eliminar la fotografía." }, { status: 503 }); }
}
