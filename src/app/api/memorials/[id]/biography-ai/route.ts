import { requestBodyErrorResponse, readJsonBodyLimited } from "@/lib/security/request-body-limit";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isPaidOrder } from "@/lib/memorial-wizard";
import { getCommercialPlan } from "@/lib/commercial";
import { biographyGenerateSchema, biographySaveSchema, biographyProviderHttpStatus, extractGeminiBiography, buildBiographyPrompt, planIncludesAiBiography } from "@/lib/biography-ai";

const idSchema = z.string().uuid();
type Context = { params: Promise<{ id: string }> };

async function getAuthorizedMemorial(memorialId: string) {
  const userClient = await createClient();
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user) return { response: NextResponse.json({ error: "Iniciá sesión." }, { status: 401 }) };
  const admin = createAdminClient();
  const { data: memorial, error } = await admin.from("memorials")
    .select("id,user_id,order_id,is_preview_draft,is_public,full_name,category,biography_raw,biography_ai_source,biography_ai_enhanced,biography_ai_consent_at")
    .eq("id", memorialId).eq("user_id", user.id).maybeSingle();
  if (error) return { response: NextResponse.json({ error: "No se pudo verificar el homenaje." }, { status: 503 }) };
  if (!memorial || !memorial.order_id || !memorial.is_preview_draft || memorial.is_public) {
    return { response: NextResponse.json({ error: "No se encontró un borrador pago propio editable." }, { status: 404 }) };
  }
  const { data: order, error: orderError } = await admin.from("orders")
    .select("id,user_id,status,amount_ars,plan_id,paid_at,mp_payment_id,mp_provider_status")
    .eq("id", memorial.order_id).eq("user_id", user.id).maybeSingle();
  if (orderError) return { response: NextResponse.json({ error: "No se pudo verificar el pago." }, { status: 503 }) };
  if (!order || !isPaidOrder(order.status, order.paid_at, order.mp_payment_id, order.mp_provider_status)) {
    return { response: NextResponse.json({ error: "La biografía IA requiere una orden con pago aprobado." }, { status: 403 }) };
  }
  const { data: planRow, error: planError } = await admin.from("plans")
    .select("slug,price_ars").eq("id", order.plan_id).maybeSingle();
  if (planError) {
    return { response: NextResponse.json({ error: "No se pudo verificar el plan. Intentá nuevamente sin volver a pagar." }, { status: 503 }) };
  }
  const plan = planRow ? getCommercialPlan(planRow.slug) : null;
  if (!planRow || !plan || Number(planRow.price_ars) !== plan.priceArs || Number(order.amount_ars) !== plan.priceArs) {
    return { response: NextResponse.json({ error: "El plan o importe no coincide con el catálogo." }, { status: 409 }) };
  }
  if (!planIncludesAiBiography(plan.slug)) {
    return { response: NextResponse.json({ error: "La biografía asistida por IA no está incluida en tu plan." }, { status: 403 }) };
  }
  return { admin, user, memorial, order, plan };
}

export async function POST(request: Request, { params }: Context) { const { id } = await params; 
  if (!idSchema.safeParse(id).success) return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
  try {
    let body: unknown;
    try { body = await readJsonBodyLimited(request, 32768); } catch (error) { return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "La solicitud no contiene JSON válido." }, { status: 400, headers: { "Cache-Control": "no-store" } }); }
    const parsed = biographyGenerateSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Revisá el texto y confirmá el consentimiento para usar IA.", fields: parsed.error.flatten().fieldErrors }, { status: 400 });
    const ctx = await getAuthorizedMemorial(id);
    if ("response" in ctx) return ctx.response;
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return NextResponse.json({ error: "La generación IA no está configurada en este entorno. Tu texto no fue enviado." }, { status: 503 });
    const { data: allowed, error: quotaError } = await ctx.admin.rpc("consume_biography_ai_quota", {
      p_user_id: ctx.user.id, p_memorial_id: id
    });
    if (quotaError) return NextResponse.json({ error: "No se pudo reservar el uso de IA." }, { status: 503 });
    if (allowed !== true) return NextResponse.json({ error: "Alcanzaste el límite de 5 generaciones por hora. Podés seguir editando tu texto." }, { status: 429 });

    const { error: consentError } = await ctx.admin.from("memorials").update({
      biography_ai_source: parsed.data.sourceBiography,
      biography_ai_consent_at: new Date().toISOString()
    }).eq("id", id).eq("user_id", ctx.user.id).eq("order_id", ctx.order.id)
      .eq("is_preview_draft", true).eq("is_public", false);
    if (consentError) return NextResponse.json({ error: "No se pudo registrar el consentimiento y el texto fuente." }, { status: 503 });

    let providerResponse: Response;
    try {
      providerResponse = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: buildBiographyPrompt(parsed.data.sourceBiography, ctx.memorial.full_name, ctx.memorial.category as "person" | "pet") }] }],
          generationConfig: { temperature: 0.55, maxOutputTokens: 1200 }
        }),
        signal: AbortSignal.timeout(30000),
        cache: "no-store"
      });
    } catch {
      return NextResponse.json({ error: "El proveedor IA no respondió a tiempo. Podés reintentar más tarde; tu texto fuente quedó guardado." }, { status: 503 });
    }
    if (providerResponse.status === 429) return NextResponse.json({ error: "El proveedor IA alcanzó su cuota temporal. Intentá más tarde." }, { status: 429 });
    if (!providerResponse.ok) return NextResponse.json({ error: "El proveedor IA no pudo generar la biografía. Tu texto fuente se conservó." }, { status: providerResponse.status >= 500 ? 503 : 502 });
    const payload: unknown = await providerResponse.json();
    const responseSchema = z.object({
      candidates: z.array(z.object({
        content: z.object({ parts: z.array(z.object({ text: z.string() })) })
      })).min(1)
    });
    const responseParsed = responseSchema.safeParse(payload);
    const generated = responseParsed.success ? responseParsed.data.candidates[0]?.content.parts.map(part => part.text).join("\n").trim() : "";
    if (!generated || generated.length < 30 || generated.length > 6000) {
      return NextResponse.json({ error: "La respuesta IA no tuvo un formato válido. Tu texto fuente se conservó." }, { status: 502 });
    }
    const { error: metadataError } = await ctx.admin.from("memorials").update({
      biography_ai_model: "gemini-2.5-flash",
      biography_ai_generated_at: new Date().toISOString()
    }).eq("id", id).eq("user_id", ctx.user.id);
    if (metadataError) return NextResponse.json({ error: "La biografía se generó, pero no se pudo registrar su versión. Volvé a intentar." }, { status: 503 });
    return NextResponse.json({ biography: generated, sourceBiography: parsed.data.sourceBiography, model: "gemini-2.5-flash" }, {
      headers: { "Cache-Control": "no-store" }
    });
  } catch {
    return NextResponse.json({ error: "El servicio de biografía IA no está disponible." }, { status: 503 });
  }
}

export async function PATCH(request: Request, { params }: Context) { const { id } = await params; 
  if (!idSchema.safeParse(id).success) return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
  try {
    let body: unknown;
    try { body = await readJsonBodyLimited(request, 32768); } catch (error) { return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "La solicitud no contiene JSON válido." }, { status: 400, headers: { "Cache-Control": "no-store" } }); }
    const parsed = biographySaveSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "La biografía debe tener entre 30 y 6.000 caracteres.", fields: parsed.error.flatten().fieldErrors }, { status: 400 });
    const ctx = await getAuthorizedMemorial(id);
    if ("response" in ctx) return ctx.response;
    if (!ctx.memorial.biography_ai_consent_at) return NextResponse.json({ error: "Generá una versión con consentimiento explícito antes de guardar la biografía asistida." }, { status: 403 });
    const { data, error } = await ctx.admin.from("memorials").update({ biography_ai_enhanced: parsed.data.biography })
      .eq("id", id).eq("user_id", ctx.user.id).eq("order_id", ctx.order.id)
      .eq("is_preview_draft", true).eq("is_public", false)
      .select("id,biography_raw,biography_ai_enhanced").maybeSingle();
    if (error) return NextResponse.json({ error: "No se pudo guardar la biografía revisada." }, { status: 503 });
    if (!data) return NextResponse.json({ error: "El borrador ya no está disponible para edición." }, { status: 409 });
    return NextResponse.json({ memorial: data }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "No se pudo guardar la biografía." }, { status: 503 });
  }
}
