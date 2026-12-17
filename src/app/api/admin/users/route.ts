import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/admin/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  const context = await getAdminContext();
  if (!context || context.access.access_level !== "superadmin") {
    return NextResponse.json({ error: "Esta operación requiere acceso superadministrador." }, { status: 403 });
  }
  const { data, error } = await context.admin.from("profiles")
    .select("id,full_name,email,role,created_at").order("created_at", { ascending: false }).limit(200);
  if (error) return NextResponse.json({ error: "No se pudo consultar el directorio de usuarios." }, { status: 503 });
  const { data: grants, error: grantsError } = await context.admin.from("admin_access_grants")
    .select("user_id,access_level,scope,granted_at,revoked_at,reason_code");
  if (grantsError) return NextResponse.json({ error: "No se pudieron consultar los permisos administrativos." }, { status: 503 });
  const byId = new Map((grants ?? []).map(grant => [grant.user_id, grant]));
  return NextResponse.json({
    users: (data ?? []).map(user => ({ ...user, adminAccess: byId.get(user.id) ?? null }))
  }, { headers: { "Cache-Control": "no-store, max-age=0", "Vary": "Cookie" } });
}
