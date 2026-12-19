import { requestBodyErrorResponse, readJsonBodyLimited } from "@/lib/security/request-body-limit";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isPaidOrder } from "@/lib/memorial-wizard";
import { getCommercialPlan } from "@/lib/commercial";
import { PAID_PHOTO_MAX_BYTES, validPaidPhotoHeader } from "@/lib/paid-photo-validation";
import {
  PUBLICATION_CONSENT_VERSION,
  memorialPublicationRequestSchema,
  publicPhotoExtension,
  publicPhotoPath,
  publicationFieldsAreAvailable
} from "@/lib/memorial-publication";

const uuidSchema = z.string().uuid();
const PRIVATE_BUCKET = "memorial-uploads";
const PUBLIC_BUCKET = "memorial-public";
type Context = { params: { id: string } };

// Keep the request shorter than the 15-minute publication reservation and cleanup grace.
export const maxDuration = 300;

async function ownerContext(memorialId: string) {
  const session = await createClient();
  const { data: { user }, error: authError } = await session.auth.getUser();
  if (authError || !user) return { response: NextResponse.json({ error: "Iniciá sesión para publicar el homenaje." }, { status: 401 }) };

  const admin = createAdminClient();
  const { data: memorial, error } = await admin.from("memorials")
    .select("id,user_id,order_id,slug,category,full_name,birth_date,death_date,epitaph,biography_raw,biography_ai_enhanced,cemetery_name,grave_lat,grave_lng,grave_sector_notes,is_public,is_preview_draft,published_at")
    .eq("id", memorialId).eq("user_id", user.id).maybeSingle();
  if (error) return { response: NextResponse.json({ error: "No se pudo verificar el homenaje." }, { status: 503 }) };
  if (!memorial) return { response: NextResponse.json({ error: "No se encontró el homenaje propio." }, { status: 404 }) };
  if (memorial.is_public && !memorial.is_preview_draft && memorial.published_at) {
    return { session, admin, user, memorial, alreadyPublished: true as const };
  }
  if (!memorial.order_id || memorial.is_public || !memorial.is_preview_draft) {
    return { response: NextResponse.json({ error: "Solo se puede publicar un borrador privado de una orden paga." }, { status: 409 }) };
  }

  const { data: order, error: orderError } = await admin.from("orders")
    .select("id,user_id,status,amount_ars,plan_id,paid_at,mp_payment_id,mp_provider_status")
    .eq("id", memorial.order_id).eq("user_id", user.id).maybeSingle();
  if (orderError) return { response: NextResponse.json({ error: "No se pudo verificar el pago." }, { status: 503 }) };
  if (!order || !isPaidOrder(order.status, order.paid_at, order.mp_payment_id, order.mp_provider_status)) {
    return { response: NextResponse.json({ error: "La publicación requiere una orden propia con pago aprobado." }, { status: 403 }) };
  }

  const { data: planRow, error: planError } = await admin.from("plans")
    .select("slug,price_ars,max_photos").eq("id", order.plan_id).maybeSingle();
  if (planError) {
    return { response: NextResponse.json({ error: "No se pudo verificar el plan para publicar el homenaje. Reintentá sin volver a pagar." }, { status: 503 }) };
  }
  const plan = planRow ? getCommercialPlan(planRow.slug) : null;
  if (!plan || !planRow || Number(planRow.price_ars) !== plan.priceArs ||
      Number(order.amount_ars) !== plan.priceArs || Number(planRow.max_photos) !== plan.maxPhotos) {
    return { response: NextResponse.json({ error: "El plan o importe de la orden no coincide con el catálogo vigente." }, { status: 409 }) };
  }
  return { session, admin, user, memorial, order, plan, alreadyPublished: false as const };
}

async function hasPendingPublicObjects(
  admin: ReturnType<typeof createAdminClient>,
  memorialId: string,
  ownerId: string
): Promise<boolean | null> {
  // Only the lease worker may delete objects or clear cleanup references.
  const { data, error } = await admin.from("media_items").select("id")
    .eq("memorial_id", memorialId).eq("owner_id", ownerId)
    .eq("public_visible", false).not("public_storage_path", "is", null).limit(1);
  if (error) return null;
  return (data ?? []).length > 0;
}

export async function GET(_request: Request, { params }: Context) {
  if (!uuidSchema.safeParse(params.id).success) return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
  try {
    const ctx = await ownerContext(params.id);
    if ("response" in ctx) return ctx.response;
    if (ctx.alreadyPublished) return NextResponse.json({ published: true, slug: ctx.memorial.slug, url: `/m/${ctx.memorial.slug}` }, { headers: { "Cache-Control": "no-store" } });

    const { data: photos, error } = await ctx.admin.from("media_items")
      .select("id,sort_order,mime_type,byte_size,caption,storage_path")
      .eq("memorial_id", params.id).eq("owner_id", ctx.user.id)
      .eq("media_type", "photo").eq("upload_status", "ready").order("sort_order", { ascending: true });
    if (error) return NextResponse.json({ error: "No se pudo consultar la galería privada." }, { status: 503 });
    const signedPhotos = await Promise.all((photos ?? []).map(async photo => {
      const { data, error: signedError } = await ctx.admin.storage.from(PRIVATE_BUCKET).createSignedUrl(photo.storage_path, 600);
      return { photo, signedUrl: data?.signedUrl, error: signedError };
    }));
    if (signedPhotos.some(item => item.error || typeof item.signedUrl !== "string" || !item.signedUrl)) {
      return NextResponse.json({ error: "No se pudieron preparar todas las fotografías para revisar la publicación." }, {
        status: 503,
        headers: { "Cache-Control": "private, no-store, max-age=0, must-revalidate", "Vary": "Cookie" }
      });
    }
    const previewPhotos = signedPhotos.map(({ photo, signedUrl }) => ({
      id: photo.id, sort_order: photo.sort_order, mime_type: photo.mime_type,
      byte_size: photo.byte_size, caption: photo.caption, url: signedUrl as string
    }));
    return NextResponse.json({
      published: false,
      consentVersion: PUBLICATION_CONSENT_VERSION,
      memorial: {
        slug: ctx.memorial.slug, category: ctx.memorial.category, full_name: ctx.memorial.full_name,
        birth_date: ctx.memorial.birth_date, death_date: ctx.memorial.death_date, epitaph: ctx.memorial.epitaph,
        biography: ctx.memorial.biography_ai_enhanced ?? ctx.memorial.biography_raw,
        cemetery_name: ctx.memorial.cemetery_name, grave_lat: ctx.memorial.grave_lat, grave_lng: ctx.memorial.grave_lng,
        grave_sector_notes: ctx.memorial.grave_sector_notes
      },
      photos: previewPhotos
    }, { headers: { "Cache-Control": "private, no-store, max-age=0, must-revalidate", "Vary": "Cookie" } });
  } catch {
    return NextResponse.json({ error: "No se pudo preparar la revisión de publicación." }, {
      status: 503,
      headers: { "Cache-Control": "private, no-store, max-age=0, must-revalidate", "Vary": "Cookie" }
    });
  }
}

export async function POST(request: Request, { params }: Context) {
  if (!uuidSchema.safeParse(params.id).success) return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
  let admin: ReturnType<typeof createAdminClient> | null = null;
  let publicationAttemptId: string | null = null;
  let publicationOwnerId: string | null = null;
  try {
    let body: unknown;
    try { body = await readJsonBodyLimited(request, 32768); } catch (error) { return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "La confirmación no contiene JSON válido." }, { status: 400, headers: { "Cache-Control": "no-store" } }); }
    const parsed = memorialPublicationRequestSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Confirmá expresamente la publicación y revisá los campos seleccionados.", fields: parsed.error.flatten().fieldErrors }, { status: 400 });

    const ctx = await ownerContext(params.id);
    if ("response" in ctx) return ctx.response;
    if (ctx.alreadyPublished) return NextResponse.json({ published: true, alreadyPublished: true, url: `/m/${ctx.memorial.slug}` }, { headers: { "Cache-Control": "no-store" } });
    admin = ctx.admin;

    // Recover abandoned, not-yet-published copies from an earlier interrupted attempt.
    const pendingCleanup = await hasPendingPublicObjects(admin, params.id, ctx.user.id);
    if (pendingCleanup === null || pendingCleanup) {
      return NextResponse.json({ error: "Hay archivos pendientes de limpieza. El memorial sigue privado; reintentá cuando finalice el barrido seguro." }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }

    if (!publicationFieldsAreAvailable(parsed.data, ctx.memorial)) {
      return NextResponse.json({ error: "Seleccionaste un dato que no está disponible en el memorial." }, { status: 400 });
    }
    const { data: photos, error: photoError } = parsed.data.photoIds.length
      ? await admin.from("media_items").select("id,storage_path,mime_type,byte_size")
          .in("id", parsed.data.photoIds).eq("memorial_id", params.id).eq("owner_id", ctx.user.id)
          .eq("media_type", "photo").eq("upload_status", "ready")
      : { data: [], error: null };
    if (photoError || (photos ?? []).length !== parsed.data.photoIds.length) {
      return NextResponse.json({ error: "Una o más fotografías no pertenecen a esta galería o ya no están disponibles." }, { status: 409 });
    }

    // The database lock is acquired before the first Storage download/upload.
    // One active attempt per memorial prevents concurrent POSTs from creating
    // independently uploaded objects. The attempt UUID is also the immutable path namespace.
    publicationAttemptId = randomUUID();
    publicationOwnerId = ctx.user.id;
    const { data: reservation, error: reservationError } = await admin.rpc("reserve_memorial_publication", {
      p_memorial_id: params.id,
      p_owner_id: ctx.user.id,
      p_attempt_id: publicationAttemptId,
      p_lease_seconds: 900
    });
    if (reservationError || !(reservation as { reserved?: boolean } | null)?.reserved) {
      publicationAttemptId = null;
      publicationOwnerId = null;
      return NextResponse.json({
        error: "Ya existe una publicación en curso o hay archivos pendientes de limpieza. Reintentá cuando finalice el proceso."
      }, { status: 409, headers: { "Cache-Control": "no-store" } });
    }

    const publicMedia: Array<{ media_id: string; path: string }> = [];
    for (const photo of photos ?? []) {
      const extension = publicPhotoExtension(photo.mime_type);
      const publicPath = publicPhotoPath(params.id, photo.id, photo.mime_type, publicationAttemptId!);
      if (!extension || !photo.mime_type || !publicPath || !photo.byte_size || photo.byte_size > PAID_PHOTO_MAX_BYTES) {
        throw new Error("La fotografía no tiene metadatos válidos para publicarse.");
      }
      const { data: privateFile, error: downloadError } = await admin.storage.from(PRIVATE_BUCKET).download(photo.storage_path);
      if (downloadError || !privateFile) throw new Error("No se pudo leer una fotografía del almacenamiento privado.");
      const bytes = Buffer.from(await privateFile.arrayBuffer());
      if (bytes.length < 1 || bytes.length > PAID_PHOTO_MAX_BYTES ||
          !validPaidPhotoHeader(photo.mime_type, new Uint8Array(bytes.subarray(0, 12)))) {
        throw new Error("Una fotografía no superó la validación binaria antes de publicarse.");
      }
      const { data: staged, error: reservePathError } = await admin.rpc("stage_memorial_publication_media_path", {
        p_memorial_id: params.id,
        p_owner_id: ctx.user.id,
        p_attempt_id: publicationAttemptId,
        p_media_id: photo.id,
        p_storage_path: publicPath
      });
      if (reservePathError || staged !== true) throw new Error("No se pudo reservar la ruta de publicación.");
      const { error: uploadError } = await admin.storage.from(PUBLIC_BUCKET).upload(publicPath, bytes, {
        contentType: photo.mime_type ?? "application/octet-stream", cacheControl: "300", upsert: false
      });
      if (uploadError) throw new Error("No se pudo copiar una fotografía al espacio público.");
      publicMedia.push({ media_id: photo.id, path: publicPath });
    }

    const { data: publication, error: publishError } = await admin.rpc("publish_memorial_secure_reserved", {
      p_memorial_id: params.id,
      p_owner_id: ctx.user.id,
      p_attempt_id: publicationAttemptId,
      p_consent_version: parsed.data.consentVersion,
      p_show_birth_date: parsed.data.showBirthDate,
      p_show_death_date: parsed.data.showDeathDate,
      p_show_epitaph: parsed.data.showEpitaph,
      p_show_biography: parsed.data.showBiography,
      p_show_cemetery: parsed.data.showCemetery,
      p_show_gps: parsed.data.showGps,
      p_show_sector_notes: parsed.data.showSectorNotes,
      p_public_media: publicMedia
    });
    if (publishError || !publication) throw new Error(publishError?.message ?? "PUBLICATION_FAILED");
    const result = publication as { published?: boolean; already_published?: boolean };
    if (result.published !== true) throw new Error("PUBLICATION_NOT_CONFIRMED");
    publicationAttemptId = null; // The transactional publish RPC consumed the reservation.
    publicationOwnerId = null;
    revalidatePath(`/m/${ctx.memorial.slug}`);
    return NextResponse.json({
      published: true, alreadyPublished: result.already_published === true,
      url: `/m/${ctx.memorial.slug}`
    }, { status: result.already_published ? 200 : 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (admin && publicationAttemptId && publicationOwnerId) {
      // Release only this attempt. Any staged paths remain hidden and are reclaimed
      // by the leased cleanup worker; never delete Storage objects inline here.
      try {
        await admin.rpc("release_memorial_publication_reservation", {
          p_memorial_id: params.id, p_owner_id: publicationOwnerId, p_attempt_id: publicationAttemptId
        });
      } catch { /* expiry is the recovery path if the release RPC is unavailable */ }
    }
    const message = error instanceof Error ? error.message : "";
    if (message.includes("ORDER_PAYMENT_NOT_VERIFIED")) return NextResponse.json({ error: "La orden ya no tiene un pago aprobado verificable." }, { status: 403 });
    if (message.includes("MEMORIAL_NOT_OWNED")) return NextResponse.json({ error: "No tenés permiso para publicar este homenaje." }, { status: 404 });
    if (message.includes("ORDER_PLAN_PRICE_MISMATCH")) return NextResponse.json({ error: "El plan o importe no coincide con el catálogo." }, { status: 409 });
    if (message.includes("PUBLIC_FIELD_NOT_AVAILABLE")) return NextResponse.json({ error: "Uno de los campos elegidos ya no está disponible." }, { status: 400 });
    if (message.includes("PUBLIC_PHOTO_NOT_OWNED")) return NextResponse.json({ error: "Una fotografía seleccionada no está disponible." }, { status: 409 });
    return NextResponse.json({ error: "No se pudo completar la publicación. El memorial continúa privado; podés reintentar." }, { status: 503 });
  }
}


export async function DELETE(_request: Request, { params }: Context) {
  if (!uuidSchema.safeParse(params.id).success) return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
  try {
    const session = await createClient();
    const { data: { user }, error: authError } = await session.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Iniciá sesión para retirar el homenaje." }, { status: 401 });
    const admin = createAdminClient();
    const { data: memorial, error: memorialError } = await admin.from("memorials")
      .select("id,slug").eq("id", params.id).eq("user_id", user.id).maybeSingle();
    if (memorialError) return NextResponse.json({ error: "No se pudo verificar el homenaje." }, { status: 503 });
    if (!memorial) return NextResponse.json({ error: "No se encontró el homenaje propio." }, { status: 404 });

    const { data, error } = await admin.rpc("unpublish_memorial_secure", {
      p_memorial_id: params.id, p_owner_id: user.id
    });
    if (error || !data) return NextResponse.json({ error: "No se pudo retirar el perfil público." }, { status: 503 });
    const result = data as { unpublished?: boolean; paths?: string[] };
    if (result.unpublished !== true) return NextResponse.json({ error: "No se confirmó la revocación." }, { status: 503 });
    const paths = Array.isArray(result.paths) ? result.paths : [];
    // Revocation is immediate; the leased worker owns asynchronous object deletion.
    revalidatePath(`/m/${memorial.slug}`);
    return NextResponse.json({
      unpublished: true, url: null, cleanupPending: paths.length > 0
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "No se pudo retirar el perfil público. Podés reintentar." }, { status: 503 });
  }
}
