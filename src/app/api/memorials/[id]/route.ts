import { requestBodyErrorResponse } from "@/lib/security/request-body-limit";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { readJsonBodyLimited } from "@/lib/security/request-body-limit";

const dateSchema = z.string().date().nullable();
const updateSchema = z.object({
  slug: z.string().trim().min(3).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  category: z.enum(["person", "pet", "historical"]),
  full_name: z.string().trim().min(2).max(120),
  birth_date: dateSchema,
  death_date: dateSchema,
  epitaph: z.string().trim().max(180).nullable(),
  biography_raw: z.string().trim().max(10000).nullable()
}).strict().superRefine((value, context) => {
  if (value.birth_date && value.death_date && value.birth_date > value.death_date) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["death_date"], message: "La fecha de fallecimiento no puede ser anterior al nacimiento." });
  }
});

type RouteContext = { params: { id: string } };

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    if (!z.string().uuid().safeParse(params.id).success) {
      return NextResponse.json({ error: "Identificador de homenaje inválido." }, { status: 400 });
    }

    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Iniciá sesión para editar el homenaje." }, { status: 401 });

    let payload: unknown;
    try { payload = await readJsonBodyLimited(request, 16384); }
    catch (error) { return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "El cuerpo de la solicitud no es JSON válido." }, { status: 400, headers: { "Cache-Control": "no-store" } }); }

    const parsed = updateSchema.safeParse(payload);
    if (!parsed.success) {
      return NextResponse.json({ error: "Revisá los datos ingresados.", fields: parsed.error.flatten().fieldErrors }, { status: 400 });
    }

    const { data: existing, error: existingError } = await supabase.from("memorials")
      .select("order_id").eq("id", params.id).eq("user_id", user.id).maybeSingle();
    if (existingError) return NextResponse.json({ error: "No se pudo verificar el homenaje." }, { status: 503 });
    if (!existing) return NextResponse.json({ error: "No se encontró un borrador propio editable." }, { status: 404 });
    if (existing.order_id) return NextResponse.json({ error: "Los homenajes contratados se editan desde el asistente de su orden." }, { status: 409 });

    const { data: memorial, error } = await supabase.from("memorials")
      .update(parsed.data)
      .eq("id", params.id)
      .eq("user_id", user.id)
      .eq("is_preview_draft", true)
      .eq("is_public", false)
      .select("id,slug,category,full_name,birth_date,death_date,epitaph,biography_raw,created_at")
      .maybeSingle();

    if (error?.code === "23505") return NextResponse.json({ error: "Ese enlace ya está en uso." }, { status: 409 });
    if (error) return NextResponse.json({ error: "No se pudo actualizar el homenaje." }, { status: 500 });
    if (!memorial) return NextResponse.json({ error: "No se encontró un borrador propio editable." }, { status: 404 });

    return NextResponse.json({ memorial });
  } catch {
    return NextResponse.json({ error: "El servicio de homenajes no está disponible." }, { status: 503 });
  }
}
