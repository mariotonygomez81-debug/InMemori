import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminContext } from "@/lib/admin/server";
import { readJsonBodyLimited, requestBodyErrorResponse } from "@/lib/security/request-body-limit";
import { partnerCommissionSettlementSchema } from "@/lib/partner-commissions";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const privateHeaders = { "Cache-Control": "private, no-store, max-age=0", "Vary": "Cookie" };
const PAGE_SECTIONS = new Set(["all", "partners", "orders", "settlements", "accounts"]);
const ACCOUNT_PAGE_SIZE = 50;
const ACCOUNT_SEARCH_PATTERN = /^[A-Za-z0-9À-ÿ@._'+ -]*$/;
const offsetSchema = z.string().regex(/^(0|[1-9][0-9]{0,5})$/).transform(Number)
  .refine(value => Number.isSafeInteger(value) && value <= 100_000);
const partnerIdSchema = z.string().uuid();

function parseOffset(value: string | null) {
  const parsed = offsetSchema.safeParse(value ?? "0");
  return parsed.success ? parsed.data : null;
}

export async function GET(request: Request) {
  const context = await getAdminContext();
  if (!context) return NextResponse.json({ error: "Acceso administrativo no autorizado." }, {
    status: 403, headers: privateHeaders
  });

  const params = new URL(request.url).searchParams;
  const section = params.get("section") ?? "all";
  if (section === "accounts") {
    if (context.access.scope !== "global") return NextResponse.json({ error: "Esta operación requiere alcance administrativo global." }, { status: 403, headers: privateHeaders });
    const accountOffset = parseOffset(params.get("accountOffset"));
    const q = (params.get("q") ?? "").trim();
    if (accountOffset === null || q.length > 120 || (q && !ACCOUNT_SEARCH_PATTERN.test(q))) {
      return NextResponse.json({ error: "El criterio de búsqueda no es válido." }, { status: 400, headers: privateHeaders });
    }
    try {
      let usersQuery = context.admin.from("profiles")
        .select("id,full_name,email,role,created_at", { count: "exact" }).eq("role", "user");
      if (q) {
        const exactId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(q);
        const filters = "full_name.ilike.%" + q + "%,email.ilike.%" + q + "%" + (exactId ? ",id.eq." + q : "");
        usersQuery = usersQuery.or(filters);
      }
      const { data: rows, count, error } = await usersQuery
        .order("created_at", { ascending: false }).order("id", { ascending: false })
        .range(accountOffset, accountOffset + ACCOUNT_PAGE_SIZE);
      if (error || !rows) return NextResponse.json({ error: "No se pudo consultar el directorio de usuarios." }, { status: 503, headers: privateHeaders });
      const page = rows.slice(0, ACCOUNT_PAGE_SIZE);
      const ids = page.map(row => row.id);
      const { data: relations, error: relationError } = ids.length
        ? await context.admin.from("partner_accounts").select("user_id,partner_code,commission_rate,active,created_at,updated_at").in("user_id", ids)
        : { data: [], error: null };
      if (relationError || !relations) return NextResponse.json({ error: "No se pudieron consultar las relaciones comerciales." }, { status: 503, headers: privateHeaders });
      const byUser = new Map(relations.map(item => [item.user_id, item]));
      return NextResponse.json({
        accounts: page.map(user => ({ ...user, partnerAccount: byUser.get(user.id) ?? null })),
        page: { offset: accountOffset, limit: ACCOUNT_PAGE_SIZE, totalCount: count ?? 0,
          hasMore: accountOffset + page.length < (count ?? 0),
          nextOffset: accountOffset + page.length < (count ?? 0) ? accountOffset + page.length : null }
      }, { headers: { "Cache-Control": "private, no-store, max-age=0", "Vary": "Cookie" } });
    } catch {
      return NextResponse.json({ error: "No se pudo consultar el directorio de usuarios." }, { status: 503, headers: privateHeaders });
    }
  }
  if (!PAGE_SECTIONS.has(section)) return NextResponse.json({ error: "La sección solicitada no es válida." }, {
    status: 400, headers: privateHeaders
  });

  const partnerOffset = parseOffset(params.get("partnerOffset"));
  const orderOffset = parseOffset(params.get("orderOffset"));
  const settlementOffset = parseOffset(params.get("settlementOffset"));
  if (partnerOffset === null || orderOffset === null || settlementOffset === null) {
    return NextResponse.json({ error: "El desplazamiento solicitado no es válido." }, {
      status: 400, headers: privateHeaders
    });
  }

  const rawPartnerId = params.get("partnerId");
  const partnerId = rawPartnerId ? partnerIdSchema.safeParse(rawPartnerId) : null;
  if (rawPartnerId && !partnerId?.success) return NextResponse.json({
    error: "El aliado seleccionado no es válido."
  }, { status: 400, headers: privateHeaders });

  try {
    const { data, error } = await context.admin.rpc("admin_list_partner_commission_dashboard", {
      p_actor_id: context.user.id,
      p_partner_offset: partnerOffset,
      p_order_offset: orderOffset,
      p_settlement_offset: settlementOffset,
      p_partner_id: partnerId?.success ? partnerId.data : null
    });
    if (error || !data) return NextResponse.json({ error: "No se pudo consultar el estado de comisiones." }, {
      status: 503, headers: privateHeaders
    });

    if (section === "partners") return NextResponse.json({ partners: data.partners }, { headers: privateHeaders });
    if (section === "orders") return NextResponse.json({
      selectedPartnerId: data.selectedPartnerId, eligibleOrders: data.eligibleOrders
    }, { headers: privateHeaders });
    if (section === "settlements") return NextResponse.json({ settlements: data.settlements }, { headers: privateHeaders });
    return NextResponse.json(data, { headers: privateHeaders });
  } catch {
    return NextResponse.json({ error: "No se pudo consultar el estado de comisiones." }, {
      status: 503, headers: privateHeaders
    });
  }
}

export async function POST(request: Request) {
  const context = await getAdminContext();
  if (!context) return NextResponse.json({ error: "Acceso administrativo no autorizado." }, { status: 403, headers: privateHeaders });
  let raw: unknown;
  try {
    raw = await readJsonBodyLimited(request, 16384);
  } catch (error) {
    return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "Solicitud inválida." }, { status: 400, headers: privateHeaders });
  }
  const manageSchema = z.object({
    action: z.literal("manage_partner_account"),
    partnerId: z.string().uuid(),
    partnerCode: z.string().trim().toUpperCase().min(2).max(40).regex(/^[A-Z0-9][A-Z0-9_-]{1,39}$/),
    commissionRate: z.number().min(0).max(1).multipleOf(0.0001),
    active: z.boolean()
  }).strict();
  const manage = manageSchema.safeParse(raw);
  if (manage.success) {
    if (context.access.scope !== "global") return NextResponse.json({ error: "Esta operación requiere alcance administrativo global." }, { status: 403, headers: privateHeaders });
    const { data, error } = await context.admin.rpc("admin_manage_partner_account", {
      p_actor_id: context.user.id, p_partner_id: manage.data.partnerId,
      p_partner_code: manage.data.partnerCode, p_commission_rate: manage.data.commissionRate,
      p_active: manage.data.active
    });
    if (error) {
      const message = error.message ?? "";
      if (message.includes("PARTNER_ACCOUNT_ACTOR_FORBIDDEN")) return NextResponse.json({ error: "Tu permiso administrativo global ya no está vigente." }, { status: 403, headers: privateHeaders });
      if (message.includes("PARTNER_ACCOUNT_TARGET_NOT_FOUND")) return NextResponse.json({ error: "No se encontró el usuario seleccionado." }, { status: 404, headers: privateHeaders });
      if (message.includes("PARTNER_ACCOUNT_TARGET_NOT_USER")) return NextResponse.json({ error: "Solo se puede vincular una cuenta de tipo Usuario." }, { status: 409, headers: privateHeaders });
      if (message.includes("PARTNER_ACCOUNT_CODE_IN_USE")) return NextResponse.json({ error: "Ese código de aliado ya está utilizado. Elegí otro." }, { status: 409, headers: privateHeaders });
      if (message.includes("PARTNER_ACCOUNT_INPUT_INVALID")) return NextResponse.json({ error: "Los datos de la relación comercial no son válidos." }, { status: 400, headers: privateHeaders });
      return NextResponse.json({ error: "No se pudo guardar la relación comercial." }, { status: 503, headers: privateHeaders });
    }
    return NextResponse.json({ partnerAccount: data }, { status: 200, headers: privateHeaders });
  }
  const parsed = partnerCommissionSettlementSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({
    error: "Revisá el aliado, las órdenes y la referencia de liquidación.",
    fields: parsed.error.flatten().fieldErrors
  }, { status: 400, headers: privateHeaders });
  const { data, error } = await context.admin.rpc("admin_record_partner_commission_settlement", {
    p_actor_id: context.user.id,
    p_partner_id: parsed.data.partnerId,
    p_order_ids: parsed.data.orderIds,
    p_reference: parsed.data.reference,
    p_notes: parsed.data.notes ?? null
  });
  if (error) {
    const message = error.message ?? "";
    if (message.includes("ACTOR_FORBIDDEN")) return NextResponse.json({ error: "Tu acceso administrativo ya no está habilitado." }, { status: 403, headers: privateHeaders });
    if (message.includes("PARTNER_INVALID")) return NextResponse.json({ error: "El aliado seleccionado no está habilitado." }, { status: 409, headers: privateHeaders });
    if (message.includes("ORDER_NOT_FOUND")) return NextResponse.json({ error: "Una o más órdenes ya no están disponibles." }, { status: 404, headers: privateHeaders });
    if (message.includes("ORDER_ALREADY_SETTLED")) return NextResponse.json({ error: "Una o más órdenes ya fueron liquidadas. Actualizá la lista." }, { status: 409, headers: privateHeaders });
    if (message.includes("PAYMENT_NOT_VERIFIED")) return NextResponse.json({ error: "Solo se liquidan órdenes con pago aprobado y verificado." }, { status: 409, headers: privateHeaders });
    if (message.includes("ORDER_PARTNER_MISMATCH")) return NextResponse.json({ error: "Todas las órdenes deben pertenecer al mismo aliado." }, { status: 409, headers: privateHeaders });
    if (message.includes("NO_COMMISSION")) return NextResponse.json({ error: "Las órdenes seleccionadas no tienen comisión liquidable." }, { status: 409, headers: privateHeaders });
    if (message.includes("INPUT_INVALID")) return NextResponse.json({ error: "Los datos de liquidación no son válidos." }, { status: 400, headers: privateHeaders });
    return NextResponse.json({ error: "No se pudo registrar la liquidación. Actualizá la lista y verificá si ya existe." }, { status: 409, headers: privateHeaders });
  }
  return NextResponse.json({ settlement: data }, { status: 201, headers: privateHeaders });
}
