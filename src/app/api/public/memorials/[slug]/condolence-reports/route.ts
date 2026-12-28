import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { readJsonBodyLimited, requestBodyErrorResponse } from "@/lib/security/request-body-limit";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const schema = z.object({
  condolenceId: z.string().uuid(),
  reportKey: z.string().uuid(),
  reason: z.enum(["spam","harassment","personal_information","impersonation","other"]),
  details: z.string().trim().max(500).default("")
}).strict();

const json = (body: unknown, status = 200) => NextResponse.json(body, {
  status, headers: { "Cache-Control": "no-store, max-age=0", "Pragma": "no-cache" }
});

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) return json({ error: "Homenaje no disponible." }, 404);
  let body: unknown;
  try { body = await readJsonBodyLimited(request, 4096); }
  catch (error) { return requestBodyErrorResponse(error) ?? json({ error: "Solicitud inválida." }, 400); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return json({ error: "Revisá el motivo y los datos de la denuncia." }, 400);
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("submit_public_condolence_report", {
      p_slug: slug, p_condolence_id: parsed.data.condolenceId,
      p_report_key: parsed.data.reportKey, p_reason: parsed.data.reason,
      p_details: parsed.data.details
    });
    if (error) {
      const message = error.message ?? "";
      if (message.includes("MEMORIAL_NOT_PUBLIC") || message.includes("TARGET_NOT_PUBLIC")) return json({ error: "El mensaje ya no está disponible para denunciar." }, 404);
      if (message.includes("REPORTS_DISABLED")) return json({ error: "Las denuncias no están disponibles para este homenaje." }, 403);
      if (message.includes("RATE_LIMITED")) return json({ error: "Se alcanzó el límite temporal de denuncias. Intentá más tarde." }, 429);
      if (message.includes("IDEMPOTENCY_CONFLICT")) return json({ error: "El contenido cambió durante el reintento. Volvé a enviar la denuncia para iniciar una nueva solicitud." }, 409);
      if (message.includes("INPUT_INVALID")) return json({ error: "Los datos de la denuncia no son válidos." }, 400);
      throw error;
    }
    return json({ received: true, status: data?.status ?? "open", duplicate: data?.duplicate === true }, 202);
  } catch {
    return json({ error: "No se pudo recibir la denuncia. Intentá nuevamente." }, 503);
  }
}
