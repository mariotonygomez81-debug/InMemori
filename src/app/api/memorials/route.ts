import { requestBodyErrorResponse, readJsonBodyLimited } from "@/lib/security/request-body-limit";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isSameFreeMemorialDraft } from "@/lib/memorial-wizard";

const dateSchema = z.string().date().nullable();

const createMemorialSchema = z.object({
  slug: z.string()
    .trim()
    .min(3, "El enlace debe tener al menos 3 caracteres.")
    .max(80, "El enlace no puede superar los 80 caracteres.")
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Usá solo minúsculas, números y guiones."),
  category: z.enum(["person", "pet", "historical"]),
  story_purpose: z.enum(["memorial","personal_story","pet_profile","family_album","celebration","legacy"]).default("memorial"),
  life_status: z.enum(["alive","deceased","not_specified"]).default("not_specified"),
  full_name: z.string().trim().min(2, "Ingresá un nombre de al menos 2 caracteres.").max(120),
  birth_date: dateSchema,
  death_date: dateSchema,
  epitaph: z.string().trim().max(180, "El epitafio no puede superar 180 caracteres.").nullable(),
  biography_raw: z.string().trim().max(10000, "La historia no puede superar 10.000 caracteres.").nullable()
}).superRefine((value, context) => {
  if (value.birth_date && value.death_date && value.birth_date > value.death_date) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["death_date"],
      message: "La fecha de fallecimiento no puede ser anterior al nacimiento."
    });
  }
});

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Iniciá sesión para crear un homenaje." }, { status: 401 });
    }

    let payload: unknown;
    try {
      payload = await readJsonBodyLimited(request, 16384);
    } catch (error) { return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "El cuerpo de la solicitud no es JSON válido." }, { status: 400, headers: { "Cache-Control": "no-store" } }); }

    const parsed = createMemorialSchema.safeParse(payload);
    if (!parsed.success) {
      return NextResponse.json({
        error: "Revisá los datos ingresados.",
        fields: parsed.error.flatten().fieldErrors
      }, { status: 400 });
    }

    const input = parsed.data;
    const { data: memorial, error: insertError } = await supabase
      .from("memorials")
      .insert({
        user_id: user.id,
        slug: input.slug,
        category: input.category,
        story_purpose: input.story_purpose,
        life_status: input.life_status,
        full_name: input.full_name,
        birth_date: input.birth_date,
        death_date: input.death_date,
        epitaph: input.epitaph || null,
        biography_raw: input.biography_raw || null,
        is_public: false,
        is_preview_draft: true
      })
      .select("id,slug,category,full_name,birth_date,death_date,is_preview_draft,is_public,created_at")
      .single();

    if (insertError) {
      if (insertError.code === "23505") {
        // A retry after a lost HTTP response may collide with the draft this
        // same owner already created. Confirm exact identity; never overwrite it.
        const { data: existing, error: existingError } = await supabase.from("memorials")
          .select("id,slug,category,story_purpose,life_status,full_name,birth_date,death_date,epitaph,biography_raw,order_id,is_preview_draft,is_public,created_at")
          .eq("user_id", user.id).eq("slug", input.slug).maybeSingle();
        if (existingError) {
          return NextResponse.json({ error: "No se pudo verificar si el borrador ya había sido guardado. Reintentá la lectura." }, { status: 503, headers: { "Cache-Control": "no-store" } });
        }
        if (existing && existing.order_id === null && existing.is_preview_draft === true && existing.is_public === false && isSameFreeMemorialDraft(existing, input)) {
          return NextResponse.json({
            memorial: {
              id: existing.id, slug: existing.slug, category: existing.category, is_preview_draft: existing.is_preview_draft, is_public: existing.is_public, story_purpose: existing.story_purpose, life_status: existing.life_status, full_name: existing.full_name,
              birth_date: existing.birth_date, death_date: existing.death_date, created_at: existing.created_at
            },
            alreadyCreated: true
          }, { status: 200, headers: { "Cache-Control": "no-store" } });
        }
        return NextResponse.json({ error: "Ese enlace ya está en uso. Elegí otro." }, { status: 409 });
      }
      if (insertError.code === "42501") {
        return NextResponse.json({ error: "No tenés permiso para crear este homenaje." }, { status: 403 });
      }
      return NextResponse.json({ error: "No se pudo guardar el homenaje. Intentá nuevamente." }, { status: 500 });
    }

    return NextResponse.json({ memorial }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "El servicio de homenajes no está disponible en este momento." }, { status: 503 });
  }
}
