import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { readJsonBodyLimited, requestBodyErrorResponse } from "@/lib/security/request-body-limit";
const idSchema = z.string().uuid();
const bodySchema = z.object({ jobId: z.string().uuid() }).strict();
const privateHeaders = { "Cache-Control": "private, no-store, max-age=0, must-revalidate", "Vary": "Cookie" };
type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Context) {
  const { id } = await params;
  if (!idSchema.safeParse(id).success) return NextResponse.json({ error: "Identificador de homenaje inválido." }, { status: 400, headers: privateHeaders });
  let raw: unknown;
  try { raw = await readJsonBodyLimited(request, 2048); }
  catch (error) { return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "Solicitud inválida." }, { status: 400, headers: privateHeaders }); }
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Trabajo de video inválido." }, { status: 400, headers: privateHeaders });
  try {
    const userClient = await createClient();
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError) return NextResponse.json({ error: "No se pudo verificar tu sesión." }, { status: 503, headers: privateHeaders });
    if (!user) return NextResponse.json({ error: "Iniciá sesión como titular para aprobar el video." }, { status: 401, headers: privateHeaders });
    const admin = createAdminClient();
    const { data: memorial, error: memorialError } = await admin.from("memorials").select("id,user_id")
      .eq("id", id).eq("user_id", user.id).maybeSingle();
    if (memorialError) return NextResponse.json({ error: "No se pudo verificar la titularidad." }, { status: 503, headers: privateHeaders });
    if (!memorial) return NextResponse.json({ error: "No se encontró un homenaje propio." }, { status: 404, headers: privateHeaders });
    const { data: job, error: jobError } = await admin.from("render_jobs")
      .select("id,status,generated_video_storage_path,youtube_upload_status")
      .eq("id", parsed.data.jobId).eq("memorial_id", memorial.id).maybeSingle();
    if (jobError) return NextResponse.json({ error: "No se pudo verificar el video generado." }, { status: 503, headers: privateHeaders });
    if (!job || job.status !== "completed" || !job.generated_video_storage_path) {
      return NextResponse.json({ error: "Solo podés aprobar un MP4 terminado y guardado en privado." }, { status: 409, headers: privateHeaders });
    }
    if (!["pending", "retry", "error"].includes(job.youtube_upload_status)) {
      return NextResponse.json({ error: "La subida ya comenzó o finalizó; no se puede aprobar en este estado." }, { status: 409, headers: privateHeaders });
    }
    const { data, error } = await admin.rpc("approve_youtube_upload", { p_job_id: job.id, p_actor_id: user.id });
    if (error) {
      const message = error.message ?? "";
      if (message.includes("YOUTUBE_OWNER_APPROVAL_NOT_ALLOWED")) return NextResponse.json({ error: "El video cambió de estado y ya no admite aprobación." }, { status: 409, headers: privateHeaders });
      if (message.includes("YOUTUBE_OWNER_APPROVAL_PAYMENT_NOT_VERIFIED")) return NextResponse.json({ error: "La orden no conserva un pago aprobado y verificado. La subida permanece bloqueada." }, { status: 403, headers: privateHeaders });
      if (message.includes("YOUTUBE_OWNER_APPROVAL_NOT_OWNED")) return NextResponse.json({ error: "Solo el titular de este homenaje puede aprobar el video." }, { status: 404, headers: privateHeaders });
      return NextResponse.json({ error: "No se pudo registrar la aprobación del video." }, { status: 503, headers: privateHeaders });
    }
    return NextResponse.json({ approval: data }, { headers: privateHeaders });
  } catch {
    return NextResponse.json({ error: "El servicio de aprobación no está disponible." }, { status: 503, headers: privateHeaders });
  }
}
