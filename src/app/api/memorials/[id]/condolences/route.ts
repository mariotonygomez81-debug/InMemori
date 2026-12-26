import { requestBodyErrorResponse, readJsonBodyLimited } from "@/lib/security/request-body-limit";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { condolenceDeleteSchema, condolenceOwnerActionSchema } from "@/lib/condolences";

export const dynamic = "force-dynamic";
export const revalidate = 0;
const idSchema = z.string().uuid();
const PAGE_SIZE = 50;
const MAX_OFFSET = 100_000;
const json = (body: unknown, status = 200) => NextResponse.json(body, {
  status, headers: { "Cache-Control": "no-store, max-age=0", "Pragma": "no-cache", "Vary": "Cookie" }
});

type OwnerContext = { user?: { id: string }; memorial?: { id: string; user_id: string; is_public: boolean; is_preview_draft: boolean; published_at: string | null }; admin?: ReturnType<typeof createAdminClient>; response?: NextResponse };

async function ownerContext(id: string): Promise<OwnerContext> {
  const session = await createClient();
  const { data: { user }, error: authError } = await session.auth.getUser();
  if (authError || !user) return { response: json({ error: "Iniciá sesión para moderar los mensajes." }, 401) };
  const admin = createAdminClient();
  const { data: memorial, error } = await admin.from("memorials")
    .select("id,user_id,is_public,is_preview_draft,published_at")
    .eq("id", id).eq("user_id", user.id).maybeSingle();
  if (error) return { response: json({ error: "No se pudo verificar el homenaje." }, 503) };
  if (!memorial) return { response: json({ error: "No se encontró el homenaje propio." }, 404) };
  return { user, memorial, admin };
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) { const { id } = await params;
  if (!idSchema.safeParse(id).success) return json({ error: "Identificador inválido." }, 400);
  const rawOffset = new URL(request.url).searchParams.get("offset") ?? "0";
  if (!/^\d{1,6}$/.test(rawOffset)) return json({ error: "Paginación inválida." }, 400);
  const offset = Number(rawOffset);
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > MAX_OFFSET) return json({ error: "Paginación inválida." }, 400);
  try {
    const ctx = await ownerContext(id); if (ctx.response) return ctx.response;
    const { data, error } = await ctx.admin!.from("condolences")
      .select("id,author_name,message,moderation_status,candle_lit,created_at,moderated_at")
      .eq("memorial_id", ctx.memorial!.id)
      .order("created_at", { ascending: false }).order("id", { ascending: false })
      .range(offset, offset + PAGE_SIZE);
    if (error) return json({ error: "No se pudieron cargar los mensajes." }, 503);
    const { data: publication, error: publicationError } = await ctx.admin!.from("memorial_publications")
      .select("show_condolences,condolences_consent_at,revoked_at")
      .eq("memorial_id", ctx.memorial!.id).eq("owner_id", ctx.user!.id).maybeSingle();
    if (publicationError) return json({ error: "No se pudo verificar el consentimiento." }, 503);
    const rows = data ?? [];
    const hasMore = rows.length > PAGE_SIZE;
    return json({
      messages: rows.slice(0, PAGE_SIZE),
      hasMore,
      nextOffset: hasMore ? offset + PAGE_SIZE : null,
      showCondolences: Boolean(publication?.show_condolences && publication.condolences_consent_at && !publication.revoked_at),
      published: Boolean(ctx.memorial!.is_public && !ctx.memorial!.is_preview_draft && ctx.memorial!.published_at)
    });
  } catch { return json({ error: "No se pudieron cargar los mensajes." }, 503); }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) { const { id } = await params; 
  if (!idSchema.safeParse(id).success) return json({ error: "Identificador inválido." }, 400);
  let body: unknown; try { body = await readJsonBodyLimited(request, 16384); } catch (error) { return requestBodyErrorResponse(error) ?? json({ error: "Solicitud inválida." }, 400); }
  const parsed = condolenceOwnerActionSchema.safeParse(body);
  if (!parsed.success) return json({ error: "Acción de moderación inválida." }, 400);
  try {
    const ctx = await ownerContext(id); if (ctx.response) return ctx.response;
    if (parsed.data.action === "consent") {
      const { data, error } = await ctx.admin!.rpc("set_memorial_condolences_consent", {
        p_memorial_id: ctx.memorial!.id, p_owner_id: ctx.user!.id, p_enabled: parsed.data.enabled
      });
      if (error) {
        if (error.message.includes("CONDOLENCE_PUBLICATION_REQUIRED")) return json({ error: "Publicá primero el homenaje para habilitar el libro." }, 409);
        throw error;
      }
      return json(data);
    }
    const { data, error } = await ctx.admin!.rpc("moderate_public_condolence", {
      p_condolence_id: parsed.data.condolenceId, p_owner_id: ctx.user!.id, p_action: parsed.data.action
    });
    if (error) {
      if (error.message.includes("CONDOLENCE_NOT_FOUND")) return json({ error: "El mensaje ya no existe." }, 404);
      if (error.message.includes("CONDOLENCE_NOT_OWNED")) return json({ error: "No tenés autorización para moderar este mensaje." }, 403);
      throw error;
    }
    return json(data);
  } catch { return json({ error: "No se pudo aplicar la moderación." }, 503); }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) { const { id } = await params; 
  if (!idSchema.safeParse(id).success) return json({ error: "Identificador inválido." }, 400);
  let body: unknown; try { body = await readJsonBodyLimited(request, 16384); } catch (error) { return requestBodyErrorResponse(error) ?? json({ error: "Solicitud inválida." }, 400); }
  const parsed = condolenceDeleteSchema.safeParse(body);
  if (!parsed.success) return json({ error: "Mensaje inválido." }, 400);
  try {
    const ctx = await ownerContext(id); if (ctx.response) return ctx.response;
    const { data, error } = await ctx.admin!.rpc("delete_public_condolence", {
      p_condolence_id: parsed.data.condolenceId, p_owner_id: ctx.user!.id
    });
    if (error) {
      if (error.message.includes("CONDOLENCE_NOT_FOUND")) return json({ error: "El mensaje ya no existe." }, 404);
      if (error.message.includes("CONDOLENCE_NOT_OWNED")) return json({ error: "No tenés autorización para eliminar este mensaje." }, 403);
      throw error;
    }
    return json(data);
  } catch { return json({ error: "No se pudo eliminar el mensaje." }, 503); }
}
