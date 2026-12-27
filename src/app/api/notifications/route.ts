import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isCrossSiteMutation } from "@/lib/security/csrf";
import { readJsonBodyLimited, requestBodyErrorResponse } from "@/lib/security/request-body-limit";

export const dynamic = "force-dynamic";
export const revalidate = 0;
const noStore = { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie" };
const PAGE_SIZE = 50;
const MAX_OFFSET = 100000;
const mutationSchema = z.object({
  notificationId: z.string().uuid().optional(),
  markAll: z.boolean().optional()
}).strict().refine(value => Boolean(value.notificationId) !== Boolean(value.markAll), {
  message: "Elegí un aviso o solicitá marcar todos."
});

export async function GET(request: Request) {
  const session = await createClient();
  const { data: { user }, error: authError } = await session.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: "Iniciá sesión para consultar tus avisos." }, { status: 401, headers: noStore });
  }
  const searchParams = new URL(request.url).searchParams;
  const rawOffset = searchParams.get("offset") ?? "0";
  const status = searchParams.get("status") ?? "all";
  if (status !== "all" && status !== "unread") {
    return NextResponse.json({ error: "El filtro de avisos no es válido." }, { status: 400, headers: noStore });
  }
  if (!/^\d{1,6}$/.test(rawOffset)) {
    return NextResponse.json({ error: "La página solicitada no es válida." }, { status: 400, headers: noStore });
  }
  const offset = Number(rawOffset);
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > MAX_OFFSET) {
    return NextResponse.json({ error: "La página solicitada está fuera del límite permitido." }, { status: 400, headers: noStore });
  }
  try {
    const admin = createAdminClient();
    let feedQuery = admin.from("user_notifications")
      .select("id,notification_type,title,body,href,created_at,read_at")
      .eq("user_id", user.id);
    if (status === "unread") feedQuery = feedQuery.is("read_at", null);
    const [feed, unread] = await Promise.all([
      feedQuery.order("created_at", { ascending: false }).order("id", { ascending: false })
        .range(offset, offset + PAGE_SIZE),
      admin.from("user_notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id).is("read_at", null)
    ]);
    if (feed.error || unread.error) {
      return NextResponse.json({ error: "No se pudieron consultar tus avisos." }, { status: 503, headers: noStore });
    }
    const rows = feed.data ?? [];
    const hasMore = rows.length > PAGE_SIZE;
    return NextResponse.json({
      notifications: rows.slice(0, PAGE_SIZE), unreadCount: unread.count ?? 0,
      nextOffset: hasMore ? offset + PAGE_SIZE : null, hasMore
    }, { headers: noStore });
  } catch {
    return NextResponse.json({ error: "La bandeja de avisos no está disponible." }, { status: 503, headers: noStore });
  }
}

export async function PATCH(request: Request) {
  if (isCrossSiteMutation(request)) {
    return NextResponse.json({ error: "Solicitud no autorizada." }, { status: 403, headers: noStore });
  }
  const session = await createClient();
  const { data: { user }, error: authError } = await session.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: "Iniciá sesión para actualizar tus avisos." }, { status: 401, headers: noStore });
  }
  let raw: unknown;
  try { raw = await readJsonBodyLimited(request, 2048); }
  catch (error) {
    return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "Solicitud inválida." }, { status: 400, headers: noStore });
  }
  const parsed = mutationSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Indicá un aviso válido o marcá todos." }, { status: 400, headers: noStore });
  }
  try {
    let query = createAdminClient().from("user_notifications").update({ read_at: new Date().toISOString() })
      .eq("user_id", user.id).is("read_at", null);
    if (parsed.data.notificationId) query = query.eq("id", parsed.data.notificationId);
    const { data, error } = await query.select("id");
    if (error) return NextResponse.json({ error: "No se pudo actualizar el aviso." }, { status: 503, headers: noStore });
    if (parsed.data.notificationId && !data?.length) {
      return NextResponse.json({ error: "El aviso no existe o ya fue leído." }, { status: 404, headers: noStore });
    }
    return NextResponse.json({ updated: data?.length ?? 0 }, { headers: noStore });
  } catch {
    return NextResponse.json({ error: "No se pudo actualizar el aviso." }, { status: 503, headers: noStore });
  }
}
