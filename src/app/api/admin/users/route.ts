import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/admin/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const PAGE_SIZE = 200;

export async function GET(request: Request) {
  const context = await getAdminContext();
  if (!context || context.access.access_level !== "superadmin") {
    return NextResponse.json({ error: "Esta operación requiere acceso superadministrador." }, { status: 403 });
  }

  const rawOffset = new URL(request.url).searchParams.get("offset") ?? "0";
  if (!/^(0|[1-9][0-9]{0,5})$/.test(rawOffset)) {
    return NextResponse.json({ error: "El desplazamiento solicitado no es válido." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const offset = Number(rawOffset);
  if (!Number.isSafeInteger(offset) || offset > 100_000) {
    return NextResponse.json({ error: "El desplazamiento solicitado está fuera del límite permitido." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const { data, error } = await context.admin.from("profiles")
    .select("id,full_name,email,role,created_at")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + PAGE_SIZE);
  if (error) return NextResponse.json({ error: "No se pudo consultar el directorio de usuarios." }, { status: 503 });

  const rows = data ?? [];
  const page = rows.slice(0, PAGE_SIZE);
  const userIds = page.map(user => user.id);
  const { data: grants, error: grantsError } = await context.admin.from("admin_access_grants")
    .select("user_id,access_level,scope,granted_at,revoked_at,reason_code")
    .in("user_id", userIds);
  if (grantsError) return NextResponse.json({ error: "No se pudieron consultar los permisos administrativos." }, { status: 503 });

  const byId = new Map((grants ?? []).map(grant => [grant.user_id, grant]));
  return NextResponse.json({
    users: page.map(user => ({ ...user, adminAccess: byId.get(user.id) ?? null })),
    nextOffset: offset + page.length,
    hasMore: rows.length > PAGE_SIZE
  }, { headers: { "Cache-Control": "no-store, max-age=0", "Vary": "Cookie" } });
}
