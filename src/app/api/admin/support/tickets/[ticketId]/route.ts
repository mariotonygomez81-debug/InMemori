import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminContext } from "@/lib/admin/server";
import { isCrossSiteMutation } from "@/lib/security/csrf";
import { readJsonBodyLimited, requestBodyErrorResponse } from "@/lib/security/request-body-limit";

type Ctx = { params: Promise<{ ticketId: string }> };
const schema = z.object({
  body: z.string().trim().min(1).max(5000),
  status: z.enum(["in_progress", "waiting_user", "resolved", "closed"])
}).strict();
const noStore = { "Cache-Control": "private, no-store, max-age=0, must-revalidate", Vary: "Cookie" };
const PAGE_SIZE = 50;
const MAX_OFFSET = 100_000;

function readOffset(request: Request): number | null {
  const raw = new URL(request.url).searchParams.get("offset") ?? "0";
  if (!/^\d{1,6}$/.test(raw)) return null;
  const offset = Number(raw);
  return Number.isSafeInteger(offset) && offset <= MAX_OFFSET ? offset : null;
}

export async function GET(request: Request, { params }: Ctx) {
  const context = await getAdminContext();
  if (!context) return NextResponse.json({ error: "Acceso administrativo no autorizado." }, { status: 403, headers: noStore });
  const { ticketId } = await params;
  if (!z.string().uuid().safeParse(ticketId).success) return NextResponse.json({ error: "Solicitud inválida." }, { status: 400, headers: noStore });
  const offset = readOffset(request);
  if (offset === null) return NextResponse.json({ error: "Paginación inválida." }, { status: 400, headers: noStore });

  try {
    const { data: ticket, error: ticketError } = await context.admin.from("support_tickets")
      .select("id").eq("id", ticketId).maybeSingle();
    if (ticketError) return NextResponse.json({ error: "No se pudo verificar la conversación." }, { status: 503, headers: noStore });
    if (!ticket) return NextResponse.json({ error: "La conversación no está disponible." }, { status: 404, headers: noStore });

    const { data: rows, error } = await context.admin.from("support_ticket_messages")
      .select("id,ticket_id,sender_role,body,created_at")
      .eq("ticket_id", ticketId)
      .order("created_at", { ascending: false }).order("id", { ascending: false })
      .range(offset, offset + PAGE_SIZE);
    if (error) return NextResponse.json({ error: "No se pudo consultar el historial de soporte." }, { status: 503, headers: noStore });
    const page = (rows ?? []).slice(0, PAGE_SIZE).reverse();
    return NextResponse.json({
      messages: page,
      hasMore: (rows ?? []).length > PAGE_SIZE,
      nextOffset: offset + page.length
    }, { headers: noStore });
  } catch {
    return NextResponse.json({ error: "No se pudo consultar la conversación." }, { status: 503, headers: noStore });
  }
}

export async function PATCH(request: Request, { params }: Ctx) {
  if (isCrossSiteMutation(request)) return NextResponse.json({ error: "Solicitud no autorizada." }, { status: 403, headers: noStore });
  const context = await getAdminContext();
  if (!context) return NextResponse.json({ error: "Acceso administrativo no autorizado." }, { status: 403, headers: noStore });
  const { ticketId } = await params;
  if (!z.string().uuid().safeParse(ticketId).success) return NextResponse.json({ error: "Solicitud inválida." }, { status: 400, headers: noStore });

  let raw: unknown;
  try { raw = await readJsonBodyLimited(request, 8192); }
  catch (cause) { return requestBodyErrorResponse(cause) ?? NextResponse.json({ error: "Solicitud inválida." }, { status: 400, headers: noStore }); }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "La respuesta o el estado no son válidos." }, { status: 400, headers: noStore });

  const { data, error } = await context.admin.rpc("append_support_ticket_message", {
    p_ticket_id: ticketId, p_actor_id: context.user.id, p_body: parsed.data.body,
    p_is_admin: true, p_next_status: parsed.data.status
  });
  if (error) {
    const message = error.message ?? "";
    if (message.includes("ADMIN_REQUIRED")) return NextResponse.json({ error: "Tu acceso administrativo ya no está habilitado." }, { status: 403, headers: noStore });
    if (message.includes("NOT_FOUND")) return NextResponse.json({ error: "La solicitud ya no está disponible." }, { status: 404, headers: noStore });
    return NextResponse.json({ error: "No se pudo registrar la respuesta." }, { status: 503, headers: noStore });
  }
  return NextResponse.json({ result: data }, { headers: noStore });
}
