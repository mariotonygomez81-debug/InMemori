import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCommercialPlan, planIncludesVideo } from "@/lib/commercial";
import { isPaidOrder } from "@/lib/memorial-wizard";
import { isCrossSiteMutation } from "@/lib/security/csrf";
import { readRequestBytesLimited } from "@/lib/security/request-body-limit";
import { validateMemorialAudioFile, MEMORIAL_AUDIO_MAX_BYTES } from "@/lib/memorial-audio-validation";
import { isMemorialAudioFeatureEnabled } from "@/lib/memorial-audio-feature";

const BUCKET = "memorial-audio";
export type MemorialAudioHandlerDeps = {
  createUserClient: typeof createClient;
  createAdminClient: typeof createAdminClient;
  isFeatureEnabled: typeof isMemorialAudioFeatureEnabled;
  isPaidOrder: typeof isPaidOrder;
  getCommercialPlan: typeof getCommercialPlan;
  planIncludesVideo: typeof planIncludesVideo;
  isCrossSiteMutation: typeof isCrossSiteMutation;
  readRequestBytesLimited: typeof readRequestBytesLimited;
  validateMemorialAudioFile: typeof validateMemorialAudioFile;
};
const productionDeps: MemorialAudioHandlerDeps = {
  createUserClient: createClient, createAdminClient,
  isFeatureEnabled: isMemorialAudioFeatureEnabled, isPaidOrder,
  getCommercialPlan, planIncludesVideo, isCrossSiteMutation,
  readRequestBytesLimited, validateMemorialAudioFile
};

const uuidSchema = z.string().uuid();
const MAX_MULTIPART_OVERHEAD_BYTES = 256 * 1024;
const MAX_MULTIPART_BODY_BYTES = MEMORIAL_AUDIO_MAX_BYTES + MAX_MULTIPART_OVERHEAD_BYTES;
const NO_STORE = { "Cache-Control": "private, no-store, max-age=0, must-revalidate", "Vary": "Cookie" };
type Context = { params: { id: string } };

export const runtime = "nodejs";
export const maxDuration = 300;

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

type OwnerContext =
  | { ok: true; userId: string; admin: ReturnType<typeof createAdminClient>; planSlug: string }
  | { ok: false; response: NextResponse };

async function getOwnerContext(memorialId: string, deps: MemorialAudioHandlerDeps): Promise<OwnerContext> {
  const userClient = await deps.createUserClient();
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user) {
    return { ok: false, response: json({ error: "Iniciá sesión." }, 401) };
  }

  const admin = deps.createAdminClient();
  const { data: memorial, error: memorialError } = await admin.from("memorials")
    .select("id,user_id,order_id,is_preview_draft,is_public")
    .eq("id", memorialId).eq("user_id", user.id).maybeSingle();

  if (memorialError) {
    return { ok: false, response: json({ error: "No se pudo verificar el homenaje." }, 503) };
  }
  if (!memorial || memorial.user_id !== user.id || !memorial.order_id ||
      memorial.is_preview_draft !== true || memorial.is_public !== false) {
    return { ok: false, response: json({ error: "No se encontró un homenaje privado propio elegible." }, 404) };
  }

  const { data: order, error: orderError } = await admin.from("orders")
    .select("id,user_id,status,amount_ars,plan_id,paid_at,mp_payment_id,mp_provider_status")
    .eq("id", memorial.order_id).eq("user_id", user.id).maybeSingle();
  if (orderError) {
    return { ok: false, response: json({ error: "No se pudo verificar el pago." }, 503) };
  }
  if (!order || order.user_id !== user.id ||
      !deps.isPaidOrder(order.status, order.paid_at, order.mp_payment_id, order.mp_provider_status)) {
    return { ok: false, response: json({ error: "El homenaje requiere un pago propio aprobado." }, 403) };
  }

  const { data: planRow, error: planError } = await admin.from("plans")
    .select("slug,price_ars,max_photos,includes_ai_video")
    .eq("id", order.plan_id).maybeSingle();
  const plan = planRow ? deps.getCommercialPlan(planRow.slug) : null;
  if (planError || !planRow || !plan || !deps.planIncludesVideo(plan.slug) ||
      planRow.includes_ai_video !== true ||
      Number(planRow.price_ars) !== plan.priceArs ||
      Number(order.amount_ars) !== plan.priceArs ||
      Number(planRow.max_photos) !== plan.maxPhotos) {
    return { ok: false, response: json({ error: "El plan contratado no habilita audio personalizado." }, 403) };
  }

  return { ok: true, userId: user.id, admin, planSlug: plan.slug };
}

async function readSingleAudioFile(request: Request, deps: MemorialAudioHandlerDeps): Promise<
  | { ok: true; file: File; bytes: Uint8Array }
  | { ok: false; status: 400 | 413; message: string }
> {
  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "multipart/form-data") {
    return { ok: false, status: 400, message: "La solicitud debe contener un archivo de audio." };
  }
  const declaredLength = request.headers.get("content-length");
  if (declaredLength && (!/^\d+$/.test(declaredLength) || Number(declaredLength) > MAX_MULTIPART_BODY_BYTES)) {
    return { ok: false, status: 413, message: "El archivo supera el tamaño permitido." };
  }

  const bounded = await deps.readRequestBytesLimited(request, MAX_MULTIPART_BODY_BYTES);
  if (!bounded.ok) return { ok: false, status: 413, message: "El archivo supera el tamaño permitido." };

  let form: FormData;
  try {
    const headers = new Headers(request.headers);
    headers.delete("content-length");
    const copy = new Request(request.url, {
      method: "POST",
      headers,
      body: Buffer.from(bounded.bytes)
    });
    form = await copy.formData();
  } catch {
    return { ok: false, status: 400, message: "El formulario de audio no es válido." };
  }

  const entries = Array.from(form.entries());
  if (entries.length !== 1 || entries[0]?.[0] !== "file" || !(entries[0][1] instanceof File)) {
    return { ok: false, status: 400, message: "La solicitud debe incluir únicamente un archivo." };
  }
  const file = entries[0][1] as File;
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.byteLength !== file.size) {
    return { ok: false, status: 400, message: "El tamaño del archivo no coincide." };
  }
  return { ok: true, file, bytes };
}

function reservationStatus(message: string): number {
  if (/MEMORIAL_AUDIO_UPLOAD_IN_PROGRESS|MEMORIAL_AUDIO_TRACK_IN_USE/.test(message)) return 409;
  if (/PAID_PRIVATE_MEMORIAL_REQUIRED|MEMORIAL_AUDIO_TRACK_NOT_FOUND/.test(message)) return 404;
  if (/ORDER_PAYMENT_NOT_VERIFIED|PAID_VIDEO_PLAN_REQUIRED/.test(message)) return 403;
  if (/INVALID_MEMORIAL_AUDIO_METADATA/.test(message)) return 415;
  return 503;
}

async function handleGET(_request: Request, { params }: Context, deps: MemorialAudioHandlerDeps) {
  if (!deps.isFeatureEnabled()) return json({ error: "La gestión de pistas propias todavía no está habilitada." }, 503);
  if (!uuidSchema.safeParse(params.id).success) return json({ error: "Identificador de homenaje inválido." }, 400);
  try {
    const context = await getOwnerContext(params.id, deps);
    if (!context.ok) return context.response;

    const { data, error } = await context.admin.from("memorial_audio_tracks")
      .select("id,mime_type,byte_size,is_selected,created_at,ready_at")
      .eq("memorial_id", params.id).eq("owner_id", context.userId)
      .eq("status", "ready").order("created_at", { ascending: false });

    if (error) return json({ error: "No se pudieron recuperar las pistas." }, 503);
    return json({ tracks: data ?? [], plan: context.planSlug });
  } catch {
    return json({ error: "El servicio de audio no está disponible." }, 503);
  }
}

async function handlePOST(request: Request, { params }: Context, deps: MemorialAudioHandlerDeps) {
  if (!deps.isFeatureEnabled()) return json({ error: "La gestión de pistas propias todavía no está habilitada." }, 503);
  if (!uuidSchema.safeParse(params.id).success) return json({ error: "Identificador de homenaje inválido." }, 400);
  if (deps.isCrossSiteMutation(request)) return json({ error: "Origen de solicitud no permitido." }, 403);

  try {
    const context = await getOwnerContext(params.id, deps);
    if (!context.ok) return context.response;

    const parsedFile = await readSingleAudioFile(request, deps);
    if (!parsedFile.ok) return json({ error: parsedFile.message }, parsedFile.status);

    const validation = deps.validateMemorialAudioFile({
      mimeType: parsedFile.file.type,
      fileName: parsedFile.file.name,
      bytes: parsedFile.bytes,
      declaredByteSize: parsedFile.file.size
    });
    if (!validation.ok) {
      const status = validation.code === "INVALID_SIZE" ? 413 : 415;
      return json({ error: "El archivo no cumple los requisitos de formato y tamaño." }, status);
    }

    // Reserve the immutable DB-generated path before touching private Storage.
    const { data: reservation, error: reserveError } = await context.admin.rpc("reserve_memorial_audio_track", {
      p_memorial_id: params.id,
      p_owner_id: context.userId,
      p_mime_type: validation.mimeType,
      p_byte_size: validation.byteSize,
      p_content_sha256: validation.sha256
    }).single();

    if (reserveError || !reservation) {
      const message = reserveError?.message ?? "AUDIO_RESERVATION_FAILED";
      return json({
        error: /MEMORIAL_AUDIO_UPLOAD_IN_PROGRESS/.test(message)
          ? "Ya existe una carga de audio en curso."
          : /PAID_VIDEO_PLAN_REQUIRED|ORDER_PAYMENT_NOT_VERIFIED/.test(message)
            ? "El homenaje no cumple los requisitos del plan y pago."
            : "No se pudo reservar la pista de audio."
      }, reservationStatus(message));
    }

    const reserved = reservation as { track_id: string; storage_path: string };
    // Never remove inline on an upload error/timeout: Storage may complete late.
    // The durable pending row is swept into a tombstone after the SQL grace period.
    const { error: uploadError } = await context.admin.storage.from(BUCKET).upload(
      reserved.storage_path,
      Buffer.from(parsedFile.bytes),
      { contentType: validation.mimeType, cacheControl: "0", upsert: false }
    );
    if (uploadError) {
      return json({ error: "No se pudo confirmar la carga. La operación quedó pendiente de reconciliación." }, 503);
    }

    const { data: finalized, error: finalizeError } = await context.admin.rpc("finalize_memorial_audio_track", {
      p_track_id: reserved.track_id,
      p_owner_id: context.userId
    });

    // A lost RPC response can hide a committed finalization. Re-read authoritative
    // state; if it is not confirmed ready, leave the reservation for safe recovery.
    const { data: reconciled, error: reconcileError } = await context.admin.from("memorial_audio_tracks")
      .select("id,mime_type,byte_size,is_selected,created_at,ready_at,status")
      .eq("id", reserved.track_id).eq("owner_id", context.userId)
      .eq("memorial_id", params.id).maybeSingle();

    if (reconcileError || !reconciled || reconciled.status !== "ready" || reconciled.is_selected !== true) {
      // Do not release or delete an ambiguous object from this request.
      return json({ error: "La carga no pudo confirmarse. La operación quedó pendiente de reconciliación." }, 503);
    }

    const { status: _status, ...track } = reconciled;
    return json({ track, finalized: finalized === true && !finalizeError }, 201);
  } catch {
    // Any exception after reservation leaves its durable row for the stale-pending
    // reconciler. No Storage delete is attempted from this API.
    return json({ error: "No se pudo completar la operación de audio." }, 503);
  }
}

async function handleDELETE(request: Request, { params }: Context, deps: MemorialAudioHandlerDeps) {
  if (!deps.isFeatureEnabled()) return json({ error: "La gestión de pistas propias todavía no está habilitada." }, 503);
  if (!uuidSchema.safeParse(params.id).success) return json({ error: "Identificador de homenaje inválido." }, 400);
  if (deps.isCrossSiteMutation(request)) return json({ error: "Origen de solicitud no permitido." }, 403);

  const url = new URL(request.url);
  const trackIds = url.searchParams.getAll("trackId");
  if (url.searchParams.size !== 1 || trackIds.length !== 1 || !uuidSchema.safeParse(trackIds[0]).success) {
    return json({ error: "Identificador de pista inválido." }, 400);
  }

  try {
    const context = await getOwnerContext(params.id, deps);
    if (!context.ok) return context.response;

    const { data: queueId, error } = await context.admin.rpc("request_delete_memorial_audio_track", {
      p_track_id: trackIds[0],
      p_owner_id: context.userId
    });

    if (error || !queueId) {
      const message = error?.message ?? "AUDIO_RETIREMENT_FAILED";
      const status = /MEMORIAL_AUDIO_TRACK_IN_USE/.test(message) ? 409
        : /MEMORIAL_AUDIO_TRACK_NOT_FOUND|PAID_PRIVATE_MEMORIAL_REQUIRED/.test(message) ? 404
          : /ORDER_PAYMENT_NOT_VERIFIED/.test(message) ? 403 : 503;
      return json({ error: status === 409
        ? "La pista está siendo utilizada por un trabajo activo."
        : status === 404 ? "No se encontró la pista disponible."
          : "No se pudo solicitar el retiro de la pista." }, status);
    }

    // Queue IDs and Storage paths are internal. The cleanup worker owns deletion.
    return json({ accepted: true, status: "deleting" }, 202);
  } catch {
    return json({ error: "No se pudo solicitar el retiro de la pista." }, 503);
  }
}
 
/** Server-only factory: tests inject isolated doubles; production keeps real guards/latches. */
export function createMemorialAudioHandlers(deps: MemorialAudioHandlerDeps) {
  return {
    GET: (request: Request, context: Context) => handleGET(request, context, deps),
    POST: (request: Request, context: Context) => handlePOST(request, context, deps),
    DELETE: (request: Request, context: Context) => handleDELETE(request, context, deps)
  };
}
const productionHandlers = createMemorialAudioHandlers(productionDeps);
export async function GET(request: Request, context: Context) { return productionHandlers.GET(request, context); }
export async function POST(request: Request, context: Context) { return productionHandlers.POST(request, context); }
export async function DELETE(request: Request, context: Context) { return productionHandlers.DELETE(request, context); }
