import { isCrossSiteMutation } from "@/lib/security/csrf";
import { requestBodyErrorResponse, readJsonBodyLimited } from "@/lib/security/request-body-limit";
import { NextResponse } from "next/server";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { getCommercialPlan } from "@/lib/commercial";
import { hashPartnerClaimToken, isPartnerClaimToken } from "@/lib/partner-claims";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const requestSchema = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/) }).strict();

export async function POST(request: Request) {
  if (isCrossSiteMutation(request)) return NextResponse.json({ error: "Solicitud no autorizada." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  try {
    const userClient = await createClient();
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Iniciá sesión para reclamar este pedido." }, { status: 401 });
    let body: unknown;
    try { body = await readJsonBodyLimited(request, 16384); } catch (error) { return requestBodyErrorResponse(error) ?? NextResponse.json({ error: "Solicitud inválida." }, { status: 400, headers: { "Cache-Control": "no-store" } }); }
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Enlace de reclamación inválido." }, { status: 400 });
    }
    const token = parsed.data.token;
    if (!isPartnerClaimToken(token)) {
      return NextResponse.json({ error: "Enlace de reclamación inválido." }, { status: 400 });
    }

    const admin = createAdminClient();
    const tokenHash = hashPartnerClaimToken(token);
    const { data: intake, error: intakeError } = await admin.from("partner_counter_intakes")
      .select("id,plan_id,amount_ars,status")
      .eq("claim_token_hash", tokenHash).maybeSingle();
    if (intakeError) return NextResponse.json({ error: "No se pudo verificar el enlace de reclamación. Intentá nuevamente." }, { status: 503 });
    if (!intake) return NextResponse.json({ error: "El enlace no existe o ya no está disponible." }, { status: 404 });

    const { data: planRow, error: planError } = await admin.from("plans")
      .select("slug,price_ars").eq("id", intake.plan_id).maybeSingle();
    if (planError) return NextResponse.json({ error: "No se pudo verificar el plan del pedido. Intentá nuevamente." }, { status: 503 });
    if (!planRow) return NextResponse.json({ error: "El plan de este pedido ya no está disponible." }, { status: 409 });
    const plan = getCommercialPlan(planRow.slug);
    if (!plan || Number(planRow.price_ars) !== plan.priceArs || Number(intake.amount_ars) !== plan.priceArs) {
      return NextResponse.json({ error: "El precio o el plan cambió. Solicitá al aliado un nuevo pedido." }, { status: 409 });
    }

    const { data: claimResult, error: claimError } = await admin.rpc("claim_partner_counter_intake", {
      p_token_hash: tokenHash,
      p_user_id: user.id,
      p_checkout_idempotency_key: randomUUID(),
      p_expected_plan_slug: plan.slug,
      p_expected_amount_ars: plan.priceArs
    });
    if (claimError) {
      const message = claimError.message;
      const businessConflictCodes = [
        "INVALID_COUNTER_INTAKE_CLAIM_INPUT",
        "AUTHENTICATED_PROFILE_NOT_FOUND",
        "CLAIM_TOKEN_INVALID",
        "CLAIM_TOKEN_EXPIRED",
        "CLAIM_TOKEN_ALREADY_USED",
        "CLAIMED_ORDER_NOT_FOUND",
        "COUNTER_INTAKE_NOT_CLAIMABLE",
        "COUNTER_INTAKE_PRICE_OR_PLAN_MISMATCH",
        "PARTNER_NOT_ACTIVE",
        "CHECKOUT_IDEMPOTENCY_CONFLICT"
      ];
      const isBusinessConflict = businessConflictCodes.some(code => message.includes(code));
      if (!isBusinessConflict) {
        return NextResponse.json({ error: "No se pudo vincular el pedido por un problema temporal. Intentá nuevamente." }, { status: 503 });
      }
      const safeMessage = message.includes("CLAIM_TOKEN_EXPIRED") ? "El enlace venció. Pedile al aliado que genere uno nuevo."
        : message.includes("CLAIM_TOKEN_ALREADY_USED") ? "Este pedido ya fue reclamado por otra cuenta."
        : message.includes("CLAIM_TOKEN_INVALID") ? "El enlace no existe o ya no está disponible."
        : message.includes("COUNTER_INTAKE_PRICE_OR_PLAN_MISMATCH") ? "El plan o importe ya no coincide con el catálogo."
        : "No se pudo vincular el pedido a tu cuenta.";
      return NextResponse.json({ error: safeMessage }, { status: 409 });
    }
    if (!claimResult || typeof claimResult.order_id !== "string"
      || typeof claimResult.checkout_idempotency_key !== "string"
      || claimResult.plan_slug !== plan.slug) {
      return NextResponse.json({ error: "La respuesta del pedido no pudo verificarse. Intentá nuevamente." }, { status: 503 });
    }

    return NextResponse.json({
      orderId: claimResult.order_id,
      plan: claimResult.plan_slug,
      checkoutIdempotencyKey: claimResult.checkout_idempotency_key,
      amountArs: claimResult.amount_ars,
      reused: claimResult.result === "already_claimed"
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "No se pudo reclamar el pedido." }, { status: 503 });
  }
}
