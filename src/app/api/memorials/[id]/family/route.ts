import { requestBodyErrorResponse } from "@/lib/security/request-body-limit";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { familyApproveSchema, familyConsentSchema, familyRequestSchema, familyRevokeSchema, inverseFamilyRelationship, type FamilyRelationship } from "@/lib/family-tree";
import { readJsonBodyLimited } from "@/lib/security/request-body-limit";

type RouteContext = { params: { id: string } };
const uuid = z.string().uuid();

async function ownerContext(memorialId: string) {
  const session = await createClient();
  const { data: { user }, error } = await session.auth.getUser();
  if (error || !user) return { response: NextResponse.json({ error: "Iniciá sesión para administrar los vínculos familiares." }, { status: 401 }) };
  const admin = createAdminClient();
  const { data: memorial, error: memorialError } = await admin.from("memorials")
    .select("id,slug,full_name,category,user_id,is_public,is_preview_draft,published_at")
    .eq("id", memorialId).eq("user_id", user.id).maybeSingle();
  if (memorialError) return { response: NextResponse.json({ error: "No se pudo verificar el homenaje." }, { status: 503 }) };
  if (!memorial) return { response: NextResponse.json({ error: "No se encontró el homenaje propio." }, { status: 404 }) };
  const { data: publication, error: publicationError } = await admin.from("memorial_publications")
    .select("show_family_tree,family_tree_consent_at,revoked_at")
    .eq("memorial_id", memorialId).eq("owner_id", user.id).maybeSingle();
  if (publicationError) return { response: NextResponse.json({ error: "No se pudo verificar el consentimiento familiar." }, { status: 503 }) };
  return { session, admin, user, memorial, publication };
}

function dbError(error: unknown) {
  const message = error instanceof Error ? error.message : (error && typeof error === "object" && "message" in error ? String((error as { message: unknown }).message) : "");
  if (message.includes("FAMILY_LINK_SELF_REFERENCE")) return NextResponse.json({ error: "Un homenaje no puede vincularse consigo mismo." }, { status: 400 });
  if (message.includes("FAMILY_LINK_ANCESTRY_CYCLE")) return NextResponse.json({ error: "La relación produciría un ciclo inválido en la línea de ascendencia." }, { status: 409 });
  if (message.includes("FAMILY_LINK_REQUIRES_BOTH_PUBLIC_CONSENTS")) return NextResponse.json({ error: "Ambos titulares deben tener sus homenajes publicados y haber habilitado el árbol familiar." }, { status: 409 });
  if (message.includes("FAMILY_LINK_NOT_AUTHORIZED")) return NextResponse.json({ error: "No tenés autorización para responder o retirar este vínculo." }, { status: 404 });
  if (message.includes("FAMILY_LINK_NOT_PENDING")) return NextResponse.json({ error: "La solicitud ya no está pendiente." }, { status: 409 });
  if (message.includes("duplicate key")) return NextResponse.json({ error: "Ya existe una solicitud o vínculo entre estos dos homenajes." }, { status: 409 });
  return NextResponse.json({ error: "No se pudo completar la operación familiar. Podés volver a intentar." }, { status: 503 });
}

export async function GET(_request: Request, { params }: RouteContext) {
  if (!uuid.safeParse(params.id).success) return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
  try {
    const ctx = await ownerContext(params.id);
    if ("response" in ctx) return ctx.response;
    const isPublished = Boolean(ctx.memorial.is_public && !ctx.memorial.is_preview_draft && ctx.memorial.published_at && !ctx.publication?.revoked_at);
    const { data: publicProfile } = isPublished
      ? await ctx.admin.from("public_memorial_profiles").select("family_links").eq("slug", ctx.memorial.slug).maybeSingle()
      : { data: null };
    const { data: pending, error } = await ctx.admin.from("memorial_family_links")
      .select("id,requester_memorial_id,relationship_type,created_at")
      .eq("target_memorial_id", params.id).eq("status", "pending").order("created_at", { ascending: true });
    if (error) return NextResponse.json({ error: "No se pudieron consultar las solicitudes familiares." }, { status: 503 });

    const requesterIds = (pending ?? []).map(row => row.requester_memorial_id);
    const { data: requesterRows } = requesterIds.length
      ? await ctx.admin.from("memorials").select("id,slug").in("id", requesterIds)
        .eq("is_public", true).eq("is_preview_draft", false).not("published_at", "is", null)
      : { data: [] };
    const requesterSlugs = (requesterRows ?? []).map(row => row.slug);
    const { data: publicRequesters } = requesterSlugs.length
      ? await ctx.admin.from("public_memorial_profiles").select("slug,full_name,category").in("slug", requesterSlugs)
      : { data: [] };
    const bySlug = new Map((publicRequesters ?? []).map(row => [row.slug, row]));
    const slugById = new Map((requesterRows ?? []).map(row => [row.id, row.slug]));
    const incomingRequests = (pending ?? []).flatMap(row => {
      const slug = slugById.get(row.requester_memorial_id);
      const profile = slug ? bySlug.get(slug) : null;
      return profile ? [{ id: row.id, slug: profile.slug, full_name: profile.full_name, category: profile.category, relationship: row.relationship_type, created_at: row.created_at }] : [];
    });

    const { data: outgoingPending } = await ctx.admin.from("memorial_family_links")
      .select("id,target_memorial_id,relationship_type,created_at")
      .eq("requester_memorial_id", params.id).eq("status", "pending").order("created_at", { ascending: true });
    const outgoingIds = (outgoingPending ?? []).map(row => row.target_memorial_id);
    const { data: outgoingRows } = outgoingIds.length
      ? await ctx.admin.from("memorials").select("id,slug").in("id", outgoingIds)
      : { data: [] };
    const outgoingSlugs = (outgoingRows ?? []).map(row => row.slug);
    const { data: outgoingProfiles } = outgoingSlugs.length
      ? await ctx.admin.from("public_memorial_profiles").select("slug,full_name,category").in("slug", outgoingSlugs)
      : { data: [] };
    const outgoingBySlug = new Map((outgoingProfiles ?? []).map(row => [row.slug, row]));
    const outgoingSlugById = new Map((outgoingRows ?? []).map(row => [row.id, row.slug]));
    const outgoingRequests = (outgoingPending ?? []).flatMap(row => {
      const slug = outgoingSlugById.get(row.target_memorial_id);
      const profile = slug ? outgoingBySlug.get(slug) : null;
      return profile ? [{ id: row.id, slug: profile.slug, full_name: profile.full_name, category: profile.category, relationship: row.relationship_type, created_at: row.created_at }] : [];
    });

    const { data: approvedLinks } = await ctx.admin.from("memorial_family_links")
      .select("id,requester_memorial_id,target_memorial_id,relationship_type")
      .eq("status", "approved").or(`requester_memorial_id.eq.${params.id},target_memorial_id.eq.${params.id}`);
    const otherIds = (approvedLinks ?? []).map(row => row.requester_memorial_id === params.id ? row.target_memorial_id : row.requester_memorial_id);
    const { data: otherRows } = otherIds.length
      ? await ctx.admin.from("memorials").select("id,slug").in("id", otherIds)
      : { data: [] };
    const otherSlugs = (otherRows ?? []).map(row => row.slug);
    const { data: otherProfiles } = otherSlugs.length
      ? await ctx.admin.from("public_memorial_profiles").select("slug,full_name,category").in("slug", otherSlugs)
      : { data: [] };
    const otherBySlug = new Map((otherProfiles ?? []).map(row => [row.slug, row]));
    const otherSlugById = new Map((otherRows ?? []).map(row => [row.id, row.slug]));
    const familyLinks = (approvedLinks ?? []).flatMap(row => {
      const otherId = row.requester_memorial_id === params.id ? row.target_memorial_id : row.requester_memorial_id;
      const slug = otherSlugById.get(otherId);
      const profile = slug ? otherBySlug.get(slug) : null;
      const relation = row.requester_memorial_id === params.id
        ? row.relationship_type as FamilyRelationship
        : inverseFamilyRelationship(row.relationship_type as FamilyRelationship);
      return profile ? [{ id: row.id, slug: profile.slug, full_name: profile.full_name, category: profile.category, relationship: relation }] : [];
    });
    return NextResponse.json({
      memorial: { id: ctx.memorial.id, slug: ctx.memorial.slug, full_name: ctx.memorial.full_name },
      published: isPublished,
      consentEnabled: ctx.publication?.show_family_tree === true && !ctx.publication?.revoked_at,
      familyLinks,
      incomingRequests
    }, { headers: { "Cache-Control": "no-store, private" } });
  } catch {
    return NextResponse.json({ error: "No se pudo cargar la administración familiar." }, { status: 503 });
  }
}

export async function POST(request: Request, { params }: RouteContext) {
  if (!uuid.safeParse(params.id).success) return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
  let body: unknown;
  try { body = await readJsonBodyLimited(request, 16384); } catch (error) { return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "La solicitud no contiene JSON válido." }, { status: 400, headers: { "Cache-Control": "no-store" } }); }
  const parsed = familyRequestSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Indicá un slug público válido y el tipo de parentesco." }, { status: 400 });
  try {
    const ctx = await ownerContext(params.id);
    if ("response" in ctx) return ctx.response;
    if (!ctx.publication?.show_family_tree || ctx.publication.revoked_at || !ctx.memorial.is_public || ctx.memorial.is_preview_draft || !ctx.memorial.published_at) {
      return NextResponse.json({ error: "Primero publicá este homenaje y habilitá expresamente su árbol familiar." }, { status: 409 });
    }
    const { data: targetProfile, error: targetProfileError } = await ctx.admin.from("public_memorial_profiles")
      .select("slug").eq("slug", parsed.data.targetSlug).maybeSingle();
    if (targetProfileError) return NextResponse.json({ error: "No se pudo verificar el homenaje de destino." }, { status: 503 });
    if (!targetProfile) return NextResponse.json({ error: "Solo podés solicitar vínculos con un homenaje actualmente público." }, { status: 404 });
    const { data: target, error: targetError } = await ctx.admin.from("memorials")
      .select("id").eq("slug", parsed.data.targetSlug).eq("is_public", true).eq("is_preview_draft", false).not("published_at", "is", null).maybeSingle();
    if (targetError || !target) return NextResponse.json({ error: "Solo podés solicitar vínculos con un homenaje actualmente público." }, { status: 404 });
    const { data, error } = await ctx.admin.rpc("request_memorial_family_link", {
      p_requester_memorial_id: params.id, p_target_memorial_id: target.id,
      p_owner_id: ctx.user.id, p_relationship_type: parsed.data.relationship
    });
    if (error || !data) throw error ?? new Error("FAMILY_REQUEST_FAILED");
    return NextResponse.json(data, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) { return dbError(error); }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  if (!uuid.safeParse(params.id).success) return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
  let body: unknown;
  try { body = await readJsonBodyLimited(request, 16384); } catch (error) { return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "La solicitud no contiene JSON válido." }, { status: 400, headers: { "Cache-Control": "no-store" } }); }
  try {
    const ctx = await ownerContext(params.id);
    if ("response" in ctx) return ctx.response;
    const consent = familyConsentSchema.safeParse(body);
    if (consent.success) {
      const { data, error } = await ctx.admin.rpc("set_memorial_family_consent", {
        p_memorial_id: params.id, p_owner_id: ctx.user.id, p_enabled: consent.data.enabled
      });
      if (error || !data) throw error ?? new Error("FAMILY_CONSENT_FAILED");
      return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
    }
    const approve = familyApproveSchema.safeParse(body);
    if (approve.success) {
      const { data, error } = await ctx.admin.rpc("approve_memorial_family_link", {
        p_link_id: approve.data.linkId, p_owner_id: ctx.user.id
      });
      if (error || !data) throw error ?? new Error("FAMILY_APPROVAL_FAILED");
      return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({ error: "Acción familiar inválida." }, { status: 400 });
  } catch (error) { return dbError(error); }
}

export async function DELETE(request: Request, { params }: RouteContext) {
  if (!uuid.safeParse(params.id).success) return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
  let body: unknown;
  try { body = await readJsonBodyLimited(request, 16384); } catch (error) { return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "Indicá el vínculo que querés retirar." }, { status: 400, headers: { "Cache-Control": "no-store" } }); }
  const parsed = familyRevokeSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Identificador de vínculo inválido." }, { status: 400 });
  try {
    const ctx = await ownerContext(params.id);
    if ("response" in ctx) return ctx.response;
    const { data, error } = await ctx.admin.rpc("revoke_memorial_family_link", {
      p_link_id: parsed.data.linkId, p_owner_id: ctx.user.id
    });
    if (error || !data) throw error ?? new Error("FAMILY_REVOKE_FAILED");
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return dbError(error); }
}
