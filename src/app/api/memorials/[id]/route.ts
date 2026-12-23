import { requestBodyErrorResponse, readJsonBodyLimited } from "@/lib/security/request-body-limit";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { buildMemorialBiographyUpdate, memorialEditSchema } from "@/lib/memorial-wizard";


type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteContext) { const { id } = await params; 
  try {
    if (!z.string().uuid().safeParse(id).success) {
      return NextResponse.json({ error: "Identificador de homenaje inválido." }, { status: 400 });
    }

    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Iniciá sesión para editar el homenaje." }, { status: 401 });

    let payload: unknown;
    try { payload = await readJsonBodyLimited(request, 16384); }
    catch (error) { return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "El cuerpo de la solicitud no es JSON válido." }, { status: 400, headers: { "Cache-Control": "no-store" } }); }

    const parsed = memorialEditSchema.safeParse(payload);
    if (!parsed.success) {
      return NextResponse.json({ error: "Revisá los datos ingresados.", fields: parsed.error.flatten().fieldErrors }, { status: 400 });
    }

    const { data: existing, error: existingError } = await supabase.from("memorials")
      .select("order_id,biography_ai_enhanced,is_preview_draft,is_public,archived_at").eq("id", id).eq("user_id", user.id).maybeSingle();
    if (existingError) return NextResponse.json({ error: "No se pudo verificar el homenaje." }, { status: 503 });
    if (!existing) return NextResponse.json({ error: "No se encontró un borrador propio editable." }, { status: 404 });
    if (existing.is_preview_draft !== true || existing.is_public !== false) return NextResponse.json({ error: "Solo se pueden editar borradores privados." }, { status: 409, headers: { "Cache-Control": "no-store" } });
    if (existing.archived_at) return NextResponse.json({ error: "Primero recuperá el borrador para poder editarlo." }, { status: 409, headers: { "Cache-Control": "no-store" } });
    if (existing.order_id) return NextResponse.json({ error: "Los homenajes contratados se editan desde el asistente de su orden." }, { status: 409 });

    const { biography, ...memorialFields } = parsed.data;
    const biographyUpdate = buildMemorialBiographyUpdate(existing.biography_ai_enhanced, biography);
    const { data: memorial, error } = await supabase.from("memorials")
      .update({ ...memorialFields, ...biographyUpdate })
      .eq("id", id)
      .eq("user_id", user.id)
      .eq("is_preview_draft", true)
      .eq("is_public", false)
      .is("archived_at", null)
      .select("id,slug,category,story_purpose,life_status,full_name,birth_date,death_date,epitaph,biography_raw,biography_ai_enhanced,cemetery_name,grave_lat,grave_lng,grave_sector_notes,is_preview_draft,is_public,created_at")
      .maybeSingle();

    if (error?.code === "23505") return NextResponse.json({ error: "Ese enlace ya está en uso." }, { status: 409 });
    if (error) return NextResponse.json({ error: "No se pudo actualizar el homenaje." }, { status: 500 });
    if (!memorial) return NextResponse.json({ error: "No se encontró un borrador propio editable." }, { status: 404 });

    return NextResponse.json({ memorial }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "El servicio de homenajes no está disponible." }, { status: 503 });
  }
}
