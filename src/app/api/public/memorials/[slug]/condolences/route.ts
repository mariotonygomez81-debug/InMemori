import { requestBodyErrorResponse, readJsonBodyLimited } from "@/lib/security/request-body-limit";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createPublicClient } from "@/lib/supabase/public";
import { publicCondolenceSchema } from "@/lib/condolences";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const json = (body: unknown, status = 200) => NextResponse.json(body, {
  status, headers: { "Cache-Control": "no-store, max-age=0", "Pragma": "no-cache" }
});


const PAGE_SIZE = 50;
const MAX_OFFSET = 100_000;

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) {
    return json({ error: "Homenaje no disponible." }, 404);
  }
  const rawOffset = new URL(request.url).searchParams.get("offset") ?? "0";
  if (!/^[0-9]+$/.test(rawOffset) || !Number.isSafeInteger(Number(rawOffset)) || Number(rawOffset) > MAX_OFFSET) {
    return json({ error: "Paginación inválida." }, 400);
  }
  const offset = Number(rawOffset);
  try {
    // This public projection contains only approved messages and independently
    // enforces publication plus the owner's active condolence consent.
    const supabase = createPublicClient();
    const { data, error } = await supabase.from("public_memorial_condolences")
      .select("id,author_name,message,created_at,candle_lit")
      .eq("slug", slug)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + PAGE_SIZE);
    if (error || !Array.isArray(data)) return json({ error: "No se pudieron cargar más mensajes." }, 503);
    const messages = data.slice(0, PAGE_SIZE);
    return json({
      messages,
      hasMore: data.length > PAGE_SIZE,
      nextOffset: offset + messages.length,
      pageSize: PAGE_SIZE
    });
  } catch {
    return json({ error: "No se pudieron cargar más mensajes." }, 503);
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) { const { slug } = await params;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) return json({ error: "Homenaje no disponible." }, 404);
  let body: unknown;
  try { body = await readJsonBodyLimited(request, 16384); } catch (error) { return requestBodyErrorResponse(error) ?? json({ error: "Solicitud inválida." }, 400); }
  const parsed = publicCondolenceSchema.safeParse(body);
  if (!parsed.success) return json({ error: "Revisá tu nombre y el mensaje. El mensaje admite hasta 1.000 caracteres." }, 400);
  if (parsed.data.website) return json({ received: true, status: "pending" }, 202);
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("submit_public_condolence_secure", {
      p_slug: slug, p_author_name: parsed.data.authorName,
      p_message: parsed.data.message, p_candle_lit: parsed.data.lightCandle,
      p_submission_key: parsed.data.submissionKey
    });
    if (error) {
      const message = error.message || "";
      if (message.includes("CONDOLENCE_MEMORIAL_NOT_PUBLIC")) return json({ error: "Este homenaje no está disponible para recibir mensajes." }, 404);
      if (message.includes("CONDOLENCE_SUBMISSIONS_DISABLED")) return json({ error: "La familia no habilitó el libro de condolencias." }, 403);
      if (message.includes("CONDOLENCE_RATE_LIMITED")) return json({ error: "Se alcanzó el límite temporal de mensajes. Intentá más tarde." }, 429);
      if (message.includes("CONDOLENCE_PENDING_LIMIT")) return json({ error: "El libro está temporalmente completo. Intentá más tarde." }, 429);
      if (message.includes("CONDOLENCE_CONTENT_INVALID")) return json({ error: "El mensaje contiene datos no permitidos." }, 400);
      if (message.includes("CONDOLENCE_IDEMPOTENCY_CONFLICT")) return json({ error: "El identificador de envío ya se usó con otro contenido. Volvé a enviar el mensaje para generar una nueva solicitud." }, 409);
      throw error;
    }
    return json({ received: true, id: data?.id ?? null, status: "pending", candleLit: parsed.data.lightCandle, duplicate: data?.duplicate === true }, 202);
  } catch {
    return json({ error: "No se pudo enviar el mensaje. Intentá nuevamente." }, 503);
  }
}
