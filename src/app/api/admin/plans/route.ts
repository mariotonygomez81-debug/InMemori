import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminContext } from "@/lib/admin/server";
import { readJsonBodyLimited, requestBodyErrorResponse } from "@/lib/security/request-body-limit";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const priceSchema = z.object({
  planId: z.string().uuid(),
  priceArs: z.number().int().min(1).max(100000000)
}).strict();

const denied = () => NextResponse.json(
  { error: "Se requiere acceso administrativo global." },
  { status: 403, headers: { "Cache-Control": "no-store" } }
);

export async function GET() {
  const context = await getAdminContext();
  if (!context || context.access.scope !== "global") return denied();
  const { data, error } = await context.admin.from("plans")
    .select("id,slug,name,price_ars,max_photos,includes_ai_video,includes_voice_narration,plaques_count,features")
    .order("price_ars", { ascending: true });
  if (error || !Array.isArray(data)) {
    return NextResponse.json({ error: "No se pudo consultar el catálogo de planes." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json({ plans: data }, { headers: { "Cache-Control": "no-store, max-age=0", "Vary": "Cookie" } });
}

export async function PATCH(request: Request) {
  const context = await getAdminContext();
  if (!context || context.access.scope !== "global") return denied();
  let raw: unknown;
  try {
    raw = await readJsonBodyLimited(request, 8192);
  } catch (error) {
    return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "Solicitud inválida." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const parsed = priceSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Indicá un plan y un precio entero válido en pesos argentinos." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  const { data, error } = await context.admin.rpc("admin_update_plan_price", {
    p_actor_id: context.user.id,
    p_plan_id: parsed.data.planId,
    p_price_ars: parsed.data.priceArs
  });
  if (error) {
    const code = error.message ?? "";
    if (code.includes("ADMIN_PLAN_PRICE_FORBIDDEN")) return denied();
    if (code.includes("ADMIN_PLAN_PRICE_INVALID")) return NextResponse.json({ error: "El precio debe estar entre $1 y $100.000.000." }, { status: 400 });
    if (code.includes("ADMIN_PLAN_NOT_FOUND")) return NextResponse.json({ error: "El plan ya no está disponible." }, { status: 404 });
    return NextResponse.json({ error: "No se pudo actualizar el precio. El catálogo no se modificó." }, { status: 503 });
  }
  return NextResponse.json({ result: data }, { headers: { "Cache-Control": "no-store" } });
}
