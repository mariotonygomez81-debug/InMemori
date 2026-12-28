import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/admin/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const PAGE_SIZE = 50;
const TARGET_TYPES = new Set(["all", "order", "user_access", "platform"]);

export async function GET(request: Request) {
  const context = await getAdminContext();
  if (!context || context.access.scope !== "global") {
    return NextResponse.json({ error: "Se requiere alcance administrativo global." }, {
      status: 403, headers: { "Cache-Control": "no-store" }
    });
  }

  const params = new URL(request.url).searchParams;
  const rawOffset = params.get("offset") ?? "0";
  if (!/^(0|[1-9][0-9]{0,5})$/.test(rawOffset)) {
    return NextResponse.json({ error: "El desplazamiento solicitado no es válido." }, {
      status: 400, headers: { "Cache-Control": "no-store" }
    });
  }
  const offset = Number(rawOffset);
  if (!Number.isSafeInteger(offset) || offset > 100_000) {
    return NextResponse.json({ error: "El desplazamiento solicitado está fuera del límite permitido." }, {
      status: 400, headers: { "Cache-Control": "no-store" }
    });
  }

  const action = (params.get("action") ?? "").trim();
  if (action && !/^[a-z][a-z0-9_.]{2,79}$/.test(action)) {
    return NextResponse.json({ error: "El filtro de acción no es válido." }, {
      status: 400, headers: { "Cache-Control": "no-store" }
    });
  }
  const targetType = (params.get("targetType") ?? "all") as "all" | "order" | "user_access" | "platform";
  if (!TARGET_TYPES.has(targetType)) {
    return NextResponse.json({ error: "El tipo de evento solicitado no es válido." }, {
      status: 400, headers: { "Cache-Control": "no-store" }
    });
  }
  const targetId = params.get("targetId") ?? "";
  if (targetId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(targetId)) {
    return NextResponse.json({ error: "El identificador de destino no es válido." }, {
      status: 400, headers: { "Cache-Control": "no-store" }
    });
  }

  let query = context.admin.from("admin_audit_events")
    .select("id,actor_id,action,target_type,target_id,details,created_at")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
  if (action) query = query.eq("action", action);
  if (targetType !== "all") query = query.eq("target_type", targetType);
  if (targetId) query = query.eq("target_id", targetId);

  const { data, error } = await query.range(offset, offset + PAGE_SIZE);
  if (error) return NextResponse.json({ error: "No se pudo consultar la auditoría." }, {
    status: 503, headers: { "Cache-Control": "no-store" }
  });
  const rows = data ?? [];
  const events = rows.slice(0, PAGE_SIZE);
  return NextResponse.json({
    events,
    nextOffset: offset + events.length,
    hasMore: rows.length > PAGE_SIZE
  }, { headers: { "Cache-Control": "no-store, max-age=0", "Vary": "Cookie" } });
}
