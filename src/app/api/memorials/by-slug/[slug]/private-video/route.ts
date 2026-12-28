import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCommercialPlan, planIncludesVideo } from "@/lib/commercial";
import { isPaidOrder } from "@/lib/memorial-wizard";
import { PRIVATE_VIDEO_SIGNED_URL_TTL_SECONDS } from "@/lib/private-video-playback";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE = {
  "Cache-Control": "private, no-store, max-age=0, must-revalidate",
  "Vary": "Cookie"
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Context = { params: Promise<{ slug: string }> };

function response(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

function validSlug(value: string) {
  return value.length <= 80 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

function safeVideoPath(path: string, memorialId: string, jobId: string) {
  if (path === `${memorialId}/${jobId}.mp4`) return true;
  const prefix = `${memorialId}/${jobId}/`;
  if (!path.startsWith(prefix)) return false;
  const token = path.slice(prefix.length).replace(/\.mp4$/i, "");
  return UUID.test(token) && path === `${prefix}${token}.mp4`;
}

export async function GET(_request: Request, { params }: Context) { const { slug } = await params; 
  if (!validSlug(slug)) return response({ error: "Homenaje no válido." }, 400);

  try {
    const session = await createClient();
    const { data: { user }, error: authError } = await session.auth.getUser();
    if (authError || !user) return response({ error: "Iniciá sesión como titular para reproducir el video privado." }, 401);

    const admin = createAdminClient();
    const { data: memorial, error: memorialError } = await admin.from("memorials")
      .select("id,user_id,order_id,is_public,is_preview_draft,published_at")
      .eq("slug", slug)
      .eq("user_id", user.id)
      .maybeSingle();
    if (memorialError) return response({ error: "No se pudo verificar el acceso al homenaje." }, 503);
    if (!memorial || memorial.user_id !== user.id || memorial.is_public !== true ||
        memorial.is_preview_draft !== false || !memorial.published_at || !memorial.order_id) {
      return response({ error: "No se encontró un homenaje publicado propio." }, 404);
    }

    const { data: order, error: orderError } = await admin.from("orders")
      .select("id,user_id,status,amount_ars,plan_id,paid_at,mp_payment_id,mp_provider_status")
      .eq("id", memorial.order_id)
      .eq("user_id", user.id)
      .maybeSingle();
    if (orderError) return response({ error: "No se pudo verificar el pago del homenaje." }, 503);
    if (!order || order.user_id !== user.id ||
        !isPaidOrder(order.status, order.paid_at, order.mp_payment_id, order.mp_provider_status)) {
      return response({ error: "El acceso al video requiere el pago aprobado de la orden propia." }, 403);
    }

    const { data: planRow, error: planError } = await admin.from("plans")
      .select("slug,price_ars,max_photos,includes_ai_video")
      .eq("id", order.plan_id)
      .maybeSingle();
    if (planError) return response({ error: "No se pudo verificar el plan contratado." }, 503);
    const plan = planRow ? getCommercialPlan(planRow.slug) : null;
    if (!planRow || !plan || !planIncludesVideo(plan.slug) ||
        planRow.includes_ai_video !== true ||
        Number(planRow.price_ars) !== plan.priceArs ||
        Number(order.amount_ars) !== plan.priceArs ||
        Number(planRow.max_photos) !== plan.maxPhotos) {
      return response({ error: "El plan contratado no habilita el video homenaje." }, 403);
    }

    const { data: job, error: jobError } = await admin.from("render_jobs")
      .select("id,generated_video_storage_path")
      .eq("memorial_id", memorial.id)
      .eq("status", "completed")
      .not("generated_video_storage_path", "is", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (jobError) return response({ error: "No se pudo consultar el archivo privado." }, 503);
    if (!job?.generated_video_storage_path ||
        !safeVideoPath(job.generated_video_storage_path, memorial.id, job.id)) {
      return response({ error: "No hay un MP4 privado disponible para este homenaje." }, 404);
    }

    const { data: signed, error: storageError } = await admin.storage
      .from("memorial-videos")
      .createSignedUrl(job.generated_video_storage_path, PRIVATE_VIDEO_SIGNED_URL_TTL_SECONDS);
    if (storageError || !signed?.signedUrl) {
      return response({ error: "No se pudo habilitar la reproducción privada temporal." }, 503);
    }

    // The Storage path is never returned. The signed URL exists only in this
    // no-store response and is intentionally not embedded in cached public HTML.
    return response({ url: signed.signedUrl, expiresIn: PRIVATE_VIDEO_SIGNED_URL_TTL_SECONDS });
  } catch {
    return response({ error: "El servicio de reproducción privada no está disponible." }, 503);
  }
}
