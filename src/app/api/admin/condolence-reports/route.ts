import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminContext } from "@/lib/admin/server";
import { isCrossSiteMutation } from "@/lib/security/csrf";
import { readJsonBodyLimited, requestBodyErrorResponse } from "@/lib/security/request-body-limit";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const noStore = { "Cache-Control": "no-store, max-age=0", "Vary": "Cookie" };
const PAGE_SIZE = 50;
const MAX_OFFSET = 100000;
const resolveSchema = z.object({
  reportId: z.string().uuid(),
  expectedVersion: z.number().int().min(0).max(2_147_483_646),
  requestId: z.string().uuid(),
  decision: z.enum(["resolved","dismissed"]),
  reasonCode: z.enum(["reviewed","no_action","duplicate","insufficient_information"])
}).strict();

export async function GET(request: Request) {
  const context = await getAdminContext();
  if (!context) return NextResponse.json({ error: "Acceso administrativo no autorizado." }, { status: 403, headers: noStore });

  const rawOffset = new URL(request.url).searchParams.get("offset") ?? "0";
  if (!/^\\d{1,6}$/.test(rawOffset)) {
    return NextResponse.json({ error: "La página solicitada no es válida." }, { status: 400, headers: noStore });
  }
  const offset = Number(rawOffset);
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > MAX_OFFSET) {
    return NextResponse.json({ error: "La página solicitada está fuera del límite permitido." }, { status: 400, headers: noStore });
  }

  try {
    const { data, error } = await context.admin.rpc("list_public_condolence_reports", {
      p_actor_id: context.user.id,
      p_limit: PAGE_SIZE + 1,
      p_offset: offset
    });
    if (error || !Array.isArray(data)) return NextResponse.json({ error: "No se pudo consultar la bandeja de denuncias." }, { status: 503, headers: noStore });
    const hasMore = data.length > PAGE_SIZE;
    return NextResponse.json({
      reports: data.slice(0, PAGE_SIZE),
      nextOffset: hasMore ? offset + PAGE_SIZE : null,
      hasMore
    }, { headers: noStore });
  } catch {
    return NextResponse.json({ error: "No se pudo consultar la bandeja de denuncias." }, { status: 503, headers: noStore });
  }
}

export async function POST(request: Request) {
  if (isCrossSiteMutation(request)) return NextResponse.json({ error: "Solicitud no autorizada." }, { status: 403, headers: noStore });
  const context = await getAdminContext();
  if (!context) return NextResponse.json({ error: "Acceso administrativo no autorizado." }, { status: 403, headers: noStore });
  let raw: unknown;
  try { raw = await readJsonBodyLimited(request, 4096); }
  catch (error) { return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "Solicitud inválida." }, { status: 400, headers: noStore }); }
  const parsed = resolveSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "La decisión de revisión no es válida." }, { status: 400, headers: noStore });
  const { data, error } = await context.admin.rpc("resolve_public_condolence_report", {
    p_actor_id: context.user.id, p_report_id: parsed.data.reportId,
    p_expected_version: parsed.data.expectedVersion, p_request_id: parsed.data.requestId,
    p_decision: parsed.data.decision, p_reason_code: parsed.data.reasonCode
  });
  if (error) {
    const message = error.message ?? "";
    if (message.includes("ADMIN_ACCESS_REQUIRED")) return NextResponse.json({ error: "Tu acceso administrativo ya no está habilitado." }, { status: 403, headers: noStore });
    if (message.includes("NOT_FOUND")) return NextResponse.json({ error: "La denuncia ya no está disponible." }, { status: 404, headers: noStore });
    if (message.includes("INPUT_INVALID")) return NextResponse.json({ error: "La decisión o el motivo no son válidos." }, { status: 400, headers: noStore });
    if (message.includes("STALE") || message.includes("REQUEST_CONFLICT")) return NextResponse.json({ error: "La denuncia cambió o la solicitud de revisión no coincide. Actualizá la bandeja." }, { status: 409, headers: noStore });
    return NextResponse.json({ error: "No se pudo registrar la revisión." }, { status: 503, headers: noStore });
  }
  return NextResponse.json({ result: data }, { headers: noStore });
}
