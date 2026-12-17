import { requestBodyErrorResponse } from "@/lib/security/request-body-limit";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminContext } from "@/lib/admin/server";
import { readJsonBodyLimited } from "@/lib/security/request-body-limit";

export const dynamic = "force-dynamic";
export const revalidate = 0;
const grantSchema = z.object({
  userId: z.string().uuid(),
  accessLevel: z.enum(["admin","superadmin"]),
  reasonCode: z.string().trim().regex(/^[a-z][a-z0-9_]{2,39}$/)
});
const revokeSchema = z.object({
  userId: z.string().uuid(),
  reasonCode: z.string().trim().regex(/^[a-z][a-z0-9_]{2,39}$/)
});

export async function POST(request: Request) {
  const context = await getAdminContext();
  if (!context || context.access.access_level !== "superadmin") return NextResponse.json({ error: "Se requiere superadministrador." }, { status: 403 });
  let raw: unknown; try { raw = await readJsonBodyLimited(request, 8192); } catch (error) { return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "Solicitud inválida." }, { status: 400, headers: { "Cache-Control": "no-store" } }); }
  const parsed = grantSchema.safeParse(raw);
  if (!parsed.success || parsed.data.userId === context.user.id) return NextResponse.json({ error: "Usuario, nivel o motivo inválidos. No podés modificar tu propio acceso." }, { status: 400 });
  const { data, error } = await context.admin.rpc("grant_platform_admin_access", {
    p_actor_id: context.user.id, p_target_id: parsed.data.userId,
    p_access_level: parsed.data.accessLevel, p_reason_code: parsed.data.reasonCode
  });
  if (error) return NextResponse.json({ error: error.message.includes("ADMIN_TARGET_NOT_FOUND") ? "El usuario no existe." : "No se pudo otorgar el acceso." }, { status: 409 });
  return NextResponse.json({ result: data }, { status: 201, headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(request: Request) {
  const context = await getAdminContext();
  if (!context || context.access.access_level !== "superadmin") return NextResponse.json({ error: "Se requiere superadministrador." }, { status: 403 });
  let raw: unknown; try { raw = await readJsonBodyLimited(request, 8192); } catch (error) { return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "Solicitud inválida." }, { status: 400, headers: { "Cache-Control": "no-store" } }); }
  const parsed = revokeSchema.safeParse(raw);
  if (!parsed.success || parsed.data.userId === context.user.id) return NextResponse.json({ error: "Usuario o motivo inválidos. No podés revocar tu propio acceso." }, { status: 400 });
  const { data, error } = await context.admin.rpc("revoke_platform_admin_access", {
    p_actor_id: context.user.id, p_target_id: parsed.data.userId, p_reason_code: parsed.data.reasonCode
  });
  if (error) return NextResponse.json({ error: error.message.includes("ADMIN_ACCESS_NOT_FOUND") ? "El usuario no tiene acceso administrativo activo." : "No se pudo revocar el acceso." }, { status: 409 });
  return NextResponse.json({ result: data }, { headers: { "Cache-Control": "no-store" } });
}
