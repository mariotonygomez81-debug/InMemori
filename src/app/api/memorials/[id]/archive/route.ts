import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { readJsonBodyLimited, requestBodyErrorResponse } from "@/lib/security/request-body-limit";

type RouteContext = { params: Promise<{ id: string }> };
const actionSchema = z.object({ action: z.enum(["archive", "restore"]) }).strict();
const uuidSchema = z.string().uuid();

export async function POST(request: Request, { params }: RouteContext) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) return NextResponse.json({ error: "Identificador de historia inválido." }, { status: 400 });
  try {
    const session = await createClient();
    const { data: { user }, error: authError } = await session.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Iniciá sesión para administrar tus borradores." }, { status: 401 });
    let body: unknown;
    try { body = await readJsonBodyLimited(request, 2048); }
    catch (error) { return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "La solicitud no es válida." }, { status: 400 }); }
    const parsed = actionSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Elegí una acción válida para el borrador." }, { status: 400 });

    const admin = createAdminClient();
    if (parsed.data.action === "archive") {
      const { data: checkoutOrder, error: checkoutError } = await admin.from("orders")
        .select("id").eq("memorial_id", id).eq("user_id", user.id).maybeSingle();
      if (checkoutError) return NextResponse.json({ error: "No se pudo verificar si hay una contratación en curso." }, { status: 503 });
      if (checkoutOrder) return NextResponse.json({ error: "Este borrador está asociado a una contratación. No se puede archivar mientras se confirma el pago." }, { status: 409 });
    }
    const rpc = parsed.data.action === "archive" ? "archive_free_memorial_draft" : "restore_free_memorial_draft";
    const { data, error } = await admin.rpc(rpc, { p_memorial_id: id, p_owner_id: user.id });
    if (error) {
      const message = error.message ?? "";
      if (message.includes("MEMORIAL_NOT_OWNED")) return NextResponse.json({ error: "No se encontró un borrador propio." }, { status: 404 });
      if (message.includes("DRAFT_NOT_ARCHIVABLE") || message.includes("DRAFT_NOT_RESTORABLE")) return NextResponse.json({ error: "Esta historia no reúne las condiciones para archivarse o recuperarse desde esta acción." }, { status: 409 });
      return NextResponse.json({ error: "No se pudo actualizar el archivo de borradores." }, { status: 503 });
    }
    const result = data as { archived?: boolean; alreadyArchived?: boolean; alreadyRestored?: boolean } | null;
    if (!result || result.archived !== (parsed.data.action === "archive")) return NextResponse.json({ error: "No se pudo confirmar el cambio de estado." }, { status: 503 });
    return NextResponse.json({ archived: result.archived, alreadyChanged: result.alreadyArchived === true || result.alreadyRestored === true },
      { headers: { "Cache-Control": "private, no-store", "Vary": "Cookie" } });
  } catch {
    return NextResponse.json({ error: "No se pudo administrar el borrador. Intentá nuevamente." }, { status: 503 });
  }
}
