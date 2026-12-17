import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/admin/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  const context = await getAdminContext();
  if (!context || context.access.access_level !== "superadmin") return NextResponse.json({ error: "Se requiere superadministrador." }, { status: 403 });
  const { data, error } = await context.admin.from("admin_audit_events")
    .select("id,actor_id,action,target_type,target_id,details,created_at")
    .order("created_at", { ascending: false }).limit(100);
  if (error) return NextResponse.json({ error: "No se pudo consultar la auditoría." }, { status: 503 });
  return NextResponse.json({ events: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
}
