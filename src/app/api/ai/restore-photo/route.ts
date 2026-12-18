import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isPaidOrder } from "@/lib/memorial-wizard";
import { getCommercialPlan } from "@/lib/commercial";
import { validPaidPhotoHeader } from "@/lib/paid-photo-validation";
import {
  isRestorableImageMime,
  parseHuggingFaceRestorationEndpoint,
  parseRestorationModel,
  photoRestorationRequestSchema,
  RESTORATION_MAX_BYTES,
  PHOTO_RESTORATION_CONSENT_VERSION,
  restorationProviderHttpStatus
} from "@/lib/photo-restoration";
import { readJsonBodyLimited, requestBodyErrorResponse } from "@/lib/security/request-body-limit";

export const maxDuration = 180;
const PRIVATE_BUCKET = "memorial-uploads";

async function readResponseBytes(response: Response, maxBytes: number): Promise<Uint8Array | null> {
  if (!response.body) return null;
  const declared = response.headers.get("content-length");
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > maxBytes)) return null;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      total += part.value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(part.value);
    }
  } catch {
    return null;
  }
  const output = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return output;
}

export async function POST(request: Request) {
  let finalizePendingAudit: (() => Promise<void>) | null = null;
  try {
    let raw: unknown;
    try {
      raw = await readJsonBodyLimited(request, 8192);
    } catch (error) {
      return requestBodyErrorResponse(error) ?? NextResponse.json(
        { error: "La solicitud de restauración no es válida." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    const parsed = photoRestorationRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Seleccioná una fotografía y confirmá el consentimiento para usar IA." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const session = await createClient();
    const { data: auth, error: authError } = await session.auth.getUser();
    if (authError || !auth.user) {
      return NextResponse.json({ error: "Iniciá sesión." }, { status: 401, headers: { "Cache-Control": "no-store" } });
    }

    const admin = createAdminClient();
    const { data: memorial, error: memorialError } = await admin.from("memorials")
      .select("id,user_id,order_id,is_preview_draft,is_public")
      .eq("id", parsed.data.memorialId).eq("user_id", auth.user.id).maybeSingle();
    if (memorialError) {
      return NextResponse.json({ error: "No se pudo verificar el homenaje." }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
    if (!memorial || !memorial.order_id || !memorial.is_preview_draft || memorial.is_public) {
      return NextResponse.json({ error: "No se encontró un borrador pago propio editable." }, { status: 404, headers: { "Cache-Control": "no-store" } });
    }

    const { data: order, error: orderError } = await admin.from("orders")
      .select("id,user_id,status,amount_ars,plan_id,paid_at,mp_payment_id,mp_provider_status")
      .eq("id", memorial.order_id).eq("user_id", auth.user.id).maybeSingle();
    if (orderError) {
      return NextResponse.json({ error: "No se pudo verificar el pago." }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
    if (!order || !isPaidOrder(order.status, order.paid_at, order.mp_payment_id, order.mp_provider_status)) {
      return NextResponse.json({ error: "La restauración IA requiere una orden con pago aprobado." }, { status: 403, headers: { "Cache-Control": "no-store" } });
    }

    const { data: planRow, error: planError } = await admin.from("plans")
      .select("slug,price_ars,max_photos").eq("id", order.plan_id).maybeSingle();
    const plan = planRow ? getCommercialPlan(planRow.slug) : null;
    if (planError || !planRow || !plan ||
        Number(planRow.price_ars) !== plan.priceArs ||
        Number(order.amount_ars) !== plan.priceArs ||
        Number(planRow.max_photos) !== plan.maxPhotos) {
      return NextResponse.json({ error: "El plan o importe no coincide con el catálogo." }, { status: 409, headers: { "Cache-Control": "no-store" } });
    }

    const { data: photo, error: photoError } = await admin.from("media_items")
      .select("id,owner_id,memorial_id,storage_path,media_type,upload_status,mime_type,byte_size")
      .eq("id", parsed.data.mediaId).eq("memorial_id", memorial.id)
      .eq("owner_id", auth.user.id).maybeSingle();
    if (photoError) {
      return NextResponse.json({ error: "No se pudo verificar la fotografía." }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
    if (!photo || photo.media_type !== "photo" || photo.upload_status !== "ready" ||
        !isRestorableImageMime(photo.mime_type) ||
        !Number.isSafeInteger(Number(photo.byte_size)) ||
        Number(photo.byte_size) < 1 || Number(photo.byte_size) > RESTORATION_MAX_BYTES ||
        !photo.storage_path.startsWith(auth.user.id + "/" + memorial.id + "/")) {
      return NextResponse.json({ error: "La fotografía no está disponible para restauración." }, { status: 404, headers: { "Cache-Control": "no-store" } });
    }

    const endpoint = parseHuggingFaceRestorationEndpoint(process.env.HUGGINGFACE_RESTORATION_ENDPOINT);
    const model = parseRestorationModel(process.env.HUGGINGFACE_RESTORATION_MODEL || "GFPGAN");
    const token = process.env.HUGGINGFACE_API_TOKEN;
    if (!endpoint || !model || !token) {
      return NextResponse.json({
        error: "La restauración IA no está configurada en este entorno. Tu fotografía original permanece intacta."
      }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }

    const { data: original, error: downloadError } = await admin.storage.from(PRIVATE_BUCKET).download(photo.storage_path);
    if (downloadError || !original) {
      return NextResponse.json({ error: "No se pudo leer la fotografía original." }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
    const sourceBytes = new Uint8Array(await original.arrayBuffer());
    if (sourceBytes.byteLength < 1 || sourceBytes.byteLength > RESTORATION_MAX_BYTES ||
        !validPaidPhotoHeader(photo.mime_type, sourceBytes.subarray(0, 12))) {
      return NextResponse.json({ error: "La fotografía original no superó la validación de integridad." }, { status: 415, headers: { "Cache-Control": "no-store" } });
    }

    const { data: quotaData, error: quotaError } = await admin.rpc("begin_photo_restoration_request", {
      p_user_id: auth.user.id,
      p_memorial_id: memorial.id,
      p_media_id: photo.id,
      p_provider_model: model,
      p_consent: parsed.data.consent,
      p_consent_version: PHOTO_RESTORATION_CONSENT_VERSION
    });
    const quotaRows = Array.isArray(quotaData) ? quotaData : quotaData ? [quotaData] : [];
    const quota = quotaRows[0] as {
      request_id?: string; allowed?: boolean; retry_after_seconds?: number; remaining?: number;
    } | undefined;
    if (quotaError || !quota?.request_id || typeof quota.allowed !== "boolean") {
      return NextResponse.json({ error: "No se pudo registrar el consentimiento de restauración." }, {
        status: 503, headers: { "Cache-Control": "no-store" }
      });
    }
    if (!quota.allowed) {
      return NextResponse.json({ error: "Alcanzaste el límite de restauraciones IA. Intentá nuevamente más tarde." }, {
        status: 429,
        headers: { "Cache-Control": "no-store", "Retry-After": String(Math.max(1, quota.retry_after_seconds ?? 3600)) }
      });
    }
    const finishAudit = async (status: "completed" | "failed", failureCode: string | null) => {
      const { data: finished, error: finishError } = await admin.rpc("finish_photo_restoration_request", {
        p_request_id: quota.request_id, p_user_id: auth.user.id,
        p_status: status, p_failure_code: failureCode
      });
      if (finishError || finished !== true) throw new Error("PHOTO_RESTORATION_AUDIT_FINALIZATION_FAILED");
      finalizePendingAudit = null;
    };
    finalizePendingAudit = () => finishAudit("failed", "provider_unavailable");

    let providerResponse: Response;
    try {
      providerResponse = await fetch(endpoint.toString(), {
        method: "POST",
        headers: {
          "Content-Type": photo.mime_type,
          "Accept": "image/jpeg, image/png, image/webp",
          "Authorization": "Bearer " + token
        },
        body: sourceBytes,
        signal: AbortSignal.timeout(120000),
        cache: "no-store"
      });
    } catch {
      await finishAudit("failed", "provider_unavailable");
      return NextResponse.json({ error: "El servicio de restauración no respondió. La fotografía original sigue intacta." }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
    if (!providerResponse.ok) {
      await finishAudit("failed", providerResponse.status === 429 ? "provider_rate_limited" : "provider_rejected");
      return NextResponse.json(
        { error: providerResponse.status === 429
          ? "El servicio de restauración alcanzó su cuota temporal. La fotografía original sigue intacta."
          : "No se pudo restaurar la fotografía. La original sigue intacta." },
        { status: restorationProviderHttpStatus(providerResponse.status), headers: { "Cache-Control": "no-store" } }
      );
    }

    const outputMime = providerResponse.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? null;
    if (!isRestorableImageMime(outputMime)) {
      await finishAudit("failed", "invalid_provider_output");
      return NextResponse.json({ error: "El servicio de restauración devolvió un formato no admitido." }, { status: 502, headers: { "Cache-Control": "no-store" } });
    }
    const restoredBytes = await readResponseBytes(providerResponse, RESTORATION_MAX_BYTES);
    if (!restoredBytes || restoredBytes.byteLength < 1 ||
        !validPaidPhotoHeader(outputMime, restoredBytes.subarray(0, 12))) {
      await finishAudit("failed", "invalid_provider_output");
      return NextResponse.json({ error: "La imagen restaurada no superó la validación de integridad o tamaño." }, { status: 502, headers: { "Cache-Control": "no-store" } });
    }

    await finishAudit("completed", null);
    const responseBody = new ArrayBuffer(restoredBytes.byteLength);
    new Uint8Array(responseBody).set(restoredBytes);
    return new NextResponse(responseBody, {
      status: 200,
      headers: {
        "Content-Type": outputMime,
        "Content-Length": String(restoredBytes.byteLength),
        "Cache-Control": "no-store, private",
        "X-Content-Type-Options": "nosniff",
        "X-InMemori-Restoration-Model": model,
        "Content-Disposition": "attachment; filename=restored-photo"
      }
    });
  } catch {
    if (finalizePendingAudit) {
      try { await finalizePendingAudit(); } catch { /* Keep the durable processing record and fail closed. */ }
    }
    return NextResponse.json({ error: "No se pudo completar la restauración IA." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
