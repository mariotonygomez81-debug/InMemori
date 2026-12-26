import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/admin/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const PAGE_SIZE = 200;

export async function GET(request: Request) {
  const context = await getAdminContext();
  if (!context || context.access.scope !== "global") {
    return NextResponse.json({ error: "Esta operación requiere alcance administrativo global." }, { status: 403 });
  }

  const searchParams = new URL(request.url).searchParams;
  const rawOffset = searchParams.get("offset") ?? "0";
  const searchQuery = (searchParams.get("q") ?? "").trim();
  if (searchQuery.length > 120 || (searchQuery && !/^[A-Za-z0-9\u00C0-\u024F@.+'\-\s]+$/.test(searchQuery))) {
    return NextResponse.json({ error: "El criterio de búsqueda no es válido." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  if (!/^(0|[1-9][0-9]{0,5})$/.test(rawOffset)) {
    return NextResponse.json({ error: "El desplazamiento solicitado no es válido." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const offset = Number(rawOffset);
  if (!Number.isSafeInteger(offset) || offset > 100_000) {
    return NextResponse.json({ error: "El desplazamiento solicitado está fuera del límite permitido." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  let usersQuery = context.admin.from("profiles")
    .select("id,full_name,email,role,created_at");
  if (searchQuery) {
    const exactId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(searchQuery);
    const filters = `full_name.ilike.%${searchQuery}%,email.ilike.%${searchQuery}%${exactId ? `,id.eq.${searchQuery}` : ""}`;
    usersQuery = usersQuery.or(filters);
  }
  const { data, error } = await usersQuery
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
