import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminContext } from "@/lib/admin/server";
import { readJsonBodyLimited, requestBodyErrorResponse } from "@/lib/security/request-body-limit";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const retrySchema = z.object({ jobId: z.string().uuid() }).strict();
const allowedStatuses = ["not_required", "pending", "processing", "retry", "uploaded", "error"] as const;

function safeError(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  return value.trim()
    .replace(/Bearer\s+[^\s,]+/gi, "Bearer [redactado]")
    .replace(/(access_token|refresh_token|client_secret|authorization)\s*[:=]\s*[^,\s]+/gi, "$1=[redactado]")
    .slice(0, 600);
}

const renderErrorLabels: Record<string, string> = {
  RENDER_OUTPUT_INVALID: "El archivo de video generado no superó la validación.",
  RENDER_UPLOAD_FAILED_OBJECT_ABSENT: "No se confirmó el MP4 en el almacenamiento privado.",
  RENDER_STORAGE_OBJECT_CONTENT_MISMATCH: "El MP4 no coincide con la verificación de integridad.",
  RENDER_UPLOAD_NOT_YET_VISIBLE: "El MP4 todavía no está disponible para verificar.",
  RENDER_UPLOAD_CONFIRMATION_UNCONFIRMED: "La confirmación del MP4 quedó pendiente de reconciliación.",
  RENDER_UPLOAD_INTENTS_UNAVAILABLE: "No se pudo consultar la evidencia de carga del MP4.",
  RENDER_UPLOAD_INTENTS_INVALID: "La evidencia de carga del MP4 no es válida.",
  RENDER_UPLOAD_INTENT_INVALID: "La referencia de carga del MP4 no superó la validación.",
  RENDER_COMPLETION_UNCONFIRMED: "La finalización del render quedó pendiente de reconciliación."
};

function safeRenderError(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const raw = value.trim();
  const code = raw.match(/^([A-Z][A-Z0-9_]{2,79})(?:\\b|:|$)/)?.[1];
  return code
    ? renderErrorLabels[code] ?? "Error de render registrado; los detalles técnicos están protegidos."
    : "Error de render registrado; los detalles técnicos están protegidos.";
}

export async function GET(request: Request) {
  const context = await getAdminContext();
  if (!context) return NextResponse.json({ error: "Acceso administrativo no autorizado." }, { status: 403, headers: { "Cache-Control": "no-store" } });

  const status = new URL(request.url).searchParams.get("status");
  if (status && !allowedStatuses.includes(status as typeof allowedStatuses[number])) {
    return NextResponse.json({ error: "Estado de YouTube inválido." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  try {
    let query = context.admin.from("render_jobs")
      .select("id,memorial_id,status,progress,current_step,error_log,render_attempts,render_next_attempt_at,youtube_upload_status,youtube_video_id,youtube_video_url,youtube_uploaded_at,youtube_upload_error,youtube_upload_attempts,youtube_next_attempt_at,created_at,updated_at")
      .order("updated_at", { ascending: false })
      .limit(100);
    if (status) query = query.eq("youtube_upload_status", status);
    const { data: jobs, error } = await query;
    if (error) return NextResponse.json({ error: "No se pudo consultar el estado de los videos privados." }, { status: 503, headers: { "Cache-Control": "no-store" } });

    const memorialIds = Array.from(new Set((jobs ?? []).map(job => job.memorial_id)));
    const { data: memorials, error: memorialError } = memorialIds.length
      ? await context.admin.from("memorials").select("id,slug,full_name").in("id", memorialIds)
      : { data: [], error: null };
    if (memorialError) return NextResponse.json({ error: "No se pudieron resolver los homenajes asociados." }, { status: 503, headers: { "Cache-Control": "no-store" } });

    const byId = new Map((memorials ?? []).map(memorial => [memorial.id, memorial]));
    const rows = (jobs ?? []).map(job => ({
      id: job.id,
      memorial: byId.get(job.memorial_id) ?? null,
      render_status: job.status,
      progress: job.progress,
      current_step: job.current_step,
      render_error: safeRenderError(job.error_log),
      render_attempts: job.render_attempts,
      render_next_attempt_at: job.render_next_attempt_at,
      youtube_upload_status: job.youtube_upload_status,
      youtube_video_id: job.youtube_video_id,
      youtube_video_url: job.youtube_upload_status === "uploaded" ? job.youtube_video_url : null,
      youtube_uploaded_at: job.youtube_uploaded_at,
      youtube_upload_error: safeError(job.youtube_upload_error),
      youtube_upload_attempts: job.youtube_upload_attempts,
      youtube_next_attempt_at: job.youtube_next_attempt_at,
      created_at: job.created_at,
      updated_at: job.updated_at
    }));
    return NextResponse.json({ jobs: rows }, { headers: { "Cache-Control": "no-store, max-age=0", "Vary": "Cookie" } });
  } catch {
    return NextResponse.json({ error: "No se pudo consultar el estado de los videos privados." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

export async function POST(request: Request) {
  const context = await getAdminContext();
  if (!context) return NextResponse.json({ error: "Acceso administrativo no autorizado." }, { status: 403, headers: { "Cache-Control": "no-store" } });

  let raw: unknown;
  try {
    raw = await readJsonBodyLimited(request, 4096);
  } catch (error) {
    return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "Solicitud inválida." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const parsed = retrySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Trabajo de video inválido." }, { status: 400, headers: { "Cache-Control": "no-store" } });

  const { data, error } = await context.admin.rpc("admin_retry_youtube_upload", {
    p_actor_id: context.user.id,
    p_job_id: parsed.data.jobId
  });
  if (error) {
    const message = error.message ?? "";
    if (message.includes("YOUTUBE_ADMIN_RETRY_ACTOR_FORBIDDEN")) return NextResponse.json({ error: "El permiso administrativo ya no está vigente." }, { status: 403, headers: { "Cache-Control": "no-store" } });
    if (message.includes("YOUTUBE_ADMIN_RETRY_JOB_NOT_FOUND")) return NextResponse.json({ error: "No se encontró el trabajo de video." }, { status: 404, headers: { "Cache-Control": "no-store" } });
    if (message.includes("YOUTUBE_ADMIN_RETRY_NOT_ALLOWED")) return NextResponse.json({ error: "Solo se puede reintentar una subida fallida con el MP4 privado disponible." }, { status: 409, headers: { "Cache-Control": "no-store" } });
    return NextResponse.json({ error: "No se pudo reencolar la subida privada." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json({ result: data }, { status: 202, headers: { "Cache-Control": "no-store" } });
}
