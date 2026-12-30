import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCommercialPlan, planIncludesVideo } from "@/lib/commercial";
import { isPaidOrder } from "@/lib/memorial-wizard";
import { DEFAULT_RENDER_AUDIO_OPTIONS, renderAudioOptionsSchema } from "@/lib/render-audio-options";
import { isMemorialAudioFeatureEnabled } from "@/lib/memorial-audio-feature";
import { readJsonBodyLimited, requestBodyErrorResponse } from "@/lib/security/request-body-limit";

const idSchema = z.string().uuid();
type Context = { params: Promise<{ id: string }> };

function renderError(message: string) {
  if (message.includes("PRIVATE_MEMORIAL_NOT_FOUND")) return NextResponse.json({ error: "No se encontró un borrador privado propio." }, { status: 404 });
  if (message.includes("ORDER_PAYMENT_NOT_VERIFIED")) return NextResponse.json({ error: "La orden no tiene un pago aprobado y verificado." }, { status: 403 });
  if (message.includes("PAID_VIDEO_PLAN_REQUIRED")) return NextResponse.json({ error: "La generación de video está incluida únicamente en Homenaje y Legado." }, { status: 403 });
  if (message.includes("MEMORIAL_PHOTO_REQUIRED")) return NextResponse.json({ error: "Agregá al menos una fotografía lista en la galería." }, { status: 409 });
  if (message.includes("RENDER_MEMORIAL_CONTENT_INCOMPLETE")) return NextResponse.json({ error: "Completá el nombre, cementerio y coordenadas GPS antes de generar el video." }, { status: 409 });
  return NextResponse.json({ error: "No se pudo reservar el trabajo de render." }, { status: 503 });
}

export async function POST(request: Request, { params }: Context) { const { id } = await params; 
  if (!idSchema.safeParse(id).success) return NextResponse.json({ error: "Identificador de homenaje inválido." }, { status: 400 });
  try {
    let body: unknown;
    try { body = await readJsonBodyLimited(request, 4096); }
    catch (error) { return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "La configuración de audio debe enviarse como JSON válido." }, { status: 400, headers: { "Cache-Control": "no-store" } }); }
    const previewRequest = z.object({ action: z.literal("preview"), jobId: z.string().uuid() }).strict().safeParse(body);
    const parsedOptions = renderAudioOptionsSchema.safeParse(previewRequest.success ? DEFAULT_RENDER_AUDIO_OPTIONS : body);
    if (!parsedOptions.success) return NextResponse.json({ error: "Revisá las opciones de audio.", fields: parsedOptions.error.flatten().fieldErrors }, { status: 400, headers: { "Cache-Control": "no-store" } });
    const audioOptions = parsedOptions.data;
    if (audioOptions.music_track === "memorial_track" && !isMemorialAudioFeatureEnabled()) {
      return NextResponse.json({ error: "La pista propia todavía no está habilitada para este homenaje." }, { status: 409, headers: { "Cache-Control": "no-store" } });
    }
    if (audioOptions.music_track === "default_instrumental" && !process.env.RENDER_MUSIC_PATH?.trim()) {
      return NextResponse.json({ error: "La pista instrumental todavía no está configurada. Podés generar el video sin música o intentarlo más adelante." }, { status: 409, headers: { "Cache-Control": "no-store" } });
    }
    const userClient = await createClient();
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Iniciá sesión para generar el video." }, { status: 401 });

    const admin = createAdminClient();
    const { data: memorial, error: memorialError } = await admin.from("memorials")
      .select("id,user_id,order_id,is_preview_draft,is_public,category,full_name,cemetery_name,grave_lat,grave_lng")
      .eq("id", id).eq("user_id", user.id).maybeSingle();
    if (memorialError) return NextResponse.json({ error: "No se pudo verificar el homenaje." }, { status: 503 });
    if (!memorial || !memorial.order_id || !memorial.is_preview_draft || memorial.is_public) {
      return NextResponse.json({ error: "No se encontró un borrador privado propio." }, { status: 404 });
    }

    const { data: order, error: orderError } = await admin.from("orders")
      .select("id,user_id,status,amount_ars,plan_id,paid_at,mp_payment_id,mp_provider_status")
      .eq("id", memorial.order_id).eq("user_id", user.id).maybeSingle();
    if (orderError) return NextResponse.json({ error: "No se pudo verificar el pago." }, { status: 503 });
    if (!order || order.user_id !== user.id || !isPaidOrder(order.status, order.paid_at, order.mp_payment_id, order.mp_provider_status)) {
      return NextResponse.json({ error: "La generación requiere una orden propia con pago de proveedor aprobado." }, { status: 403 });
    }

    const { data: planRow, error: planError } = await admin.from("plans")
      .select("slug,price_ars,max_photos,includes_ai_video")
      .eq("id", order.plan_id).maybeSingle();
    const plan = planRow ? getCommercialPlan(planRow.slug) : null;
    if (planError || !planRow || !plan || Number(planRow.price_ars) !== plan.priceArs ||
        Number(order.amount_ars) !== plan.priceArs || Number(planRow.max_photos) !== plan.maxPhotos || planRow.includes_ai_video !== planIncludesVideo(plan.slug) ||
        !planIncludesVideo(plan.slug)) {
      return NextResponse.json({ error: "El plan contratado no incluye video o el importe no coincide con el catálogo." }, { status: 403 });
    }

    const { count, error: photoError } = await admin.from("media_items")
      .select("id", { count: "exact", head: true })
      .eq("memorial_id", memorial.id).eq("owner_id", user.id)
      .eq("media_type", "photo").eq("upload_status", "ready");
    if (photoError) return NextResponse.json({ error: "No se pudo comprobar la galería." }, { status: 503 });
    if (!count) return NextResponse.json({ error: "Agregá al menos una fotografía lista en la galería." }, { status: 409 });

    if (previewRequest.success) {
      const { data: completed, error: previewError } = await admin.from("render_jobs")
        .select("generated_video_storage_path")
        .eq("id", previewRequest.data.jobId).eq("memorial_id", memorial.id)
        .eq("status", "completed").maybeSingle();
      if (previewError) return NextResponse.json({ error: "No se pudo consultar el video." }, { status: 503 });
      if (!completed?.generated_video_storage_path) return NextResponse.json({ error: "El video todavía no está disponible." }, { status: 404 });
      const { data: signed, error: storageError } = await admin.storage.from("memorial-videos")
        .createSignedUrl(completed.generated_video_storage_path, 60);
      if (storageError || !signed?.signedUrl) return NextResponse.json({ error: "No se pudo abrir la vista previa." }, { status: 503 });
      return NextResponse.json({ url: signed.signedUrl, expiresIn: 60 }, { headers: { "Cache-Control": "private, no-store" } });
    }

    const { data: job, error: enqueueError } = await admin.rpc("enqueue_memorial_render_with_audio", {
      p_memorial_id: memorial.id, p_user_id: user.id, p_audio_options: audioOptions
    });
    if (enqueueError || !job) return renderError(enqueueError?.message ?? "RENDER_ENQUEUE_FAILED");
    return NextResponse.json({ job, idempotent: true }, {
      status: 202,
      headers: { "Cache-Control": "no-store" }
    });
  } catch {
    return NextResponse.json({ error: "El servicio de render no está disponible." }, { status: 503 });
  }
}
