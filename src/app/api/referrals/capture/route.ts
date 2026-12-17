import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { calculateCommission, getCommercialPlan, normalizePartnerCode } from "@/lib/commercial";
import { createReferralCookieValue, REFERRAL_COOKIE_NAME, REFERRAL_TTL_SECONDS } from "@/lib/referrals";
import { consumePublicRateLimit } from "@/lib/security/public-rate-limit";
import { readRequestBodyLimited } from "@/lib/security/request-body-limit";

const requestSchema = z.object({
  code: z.string().trim().min(3).max(40),
  plan: z.enum(["esencial", "homenaje", "legado"]).default("esencial")
}).strict();
const MAX_REFERRAL_REQUEST_BYTES = 2 * 1024;

export async function POST(request: Request) {
  try {
    const declaredLength = Number(request.headers.get("content-length") || 0);
    if (Number.isFinite(declaredLength) && declaredLength > MAX_REFERRAL_REQUEST_BYTES) {
      return NextResponse.json({ error: "La solicitud supera el tamaño permitido." }, { status: 413, headers: { "Cache-Control": "no-store" } });
    }

    const rate = await consumePublicRateLimit(request, "referral-capture", 20, 600);
    if (!rate.allowed) {
      if ("unavailable" in rate) return NextResponse.json({ error: "La atribución no está disponible temporalmente." }, { status: 503, headers: { "Cache-Control": "no-store" } });
      return NextResponse.json({ error: "Demasiadas solicitudes. Intentá nuevamente más tarde." }, {
        status: 429,
        headers: { "Cache-Control": "no-store", "Retry-After": String(rate.retryAfterSeconds) }
      });
    }

    const boundedBody = await readRequestBodyLimited(request, MAX_REFERRAL_REQUEST_BYTES);
    if (!boundedBody.ok) {
      return NextResponse.json({ error: "La solicitud supera el tamaño permitido." }, { status: 413, headers: { "Cache-Control": "no-store" } });
    }
    const rawBody = boundedBody.text;
    let body: unknown;
    try { body = JSON.parse(rawBody); } catch { return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 }); }
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Código de aliado o plan inválido." }, { status: 400 });
    const code = normalizePartnerCode(parsed.data.code);
    const plan = getCommercialPlan(parsed.data.plan);
    if (!code || !plan) return NextResponse.json({ error: "Código de aliado no válido." }, { status: 400 });

    const admin = createAdminClient();
    const { data: partner, error } = await admin.from("profiles")
      .select("id,partner_code,commission_rate")
      .eq("role", "partner")
      .eq("partner_code", code)
      .maybeSingle();
    if (error) return NextResponse.json({ error: "No se pudo validar el código de aliado." }, { status: 503 });
    if (!partner || normalizePartnerCode(partner.partner_code) !== code) {
      return NextResponse.json({ error: "El código de aliado no está activo." }, { status: 404 });
    }

    const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!secret) return NextResponse.json({ error: "Atribución no disponible en este entorno." }, { status: 503 });
    const commissionRate = Number(partner.commission_rate);
    const commissionArs = calculateCommission(plan.priceArs, commissionRate);
    const cookieValue = createReferralCookieValue({
      code, partnerId: partner.id, capturedAt: Math.floor(Date.now() / 1000)
    }, secret);
    const response = NextResponse.json({
      attributed: true, plan: plan.slug, commission_ars: commissionArs,
      currency: "ARS", message: "Referido validado. La comisión queda preparada y solo se liquidará ante una venta confirmada."
    }, { headers: { "Cache-Control": "no-store" } });
    response.cookies.set(REFERRAL_COOKIE_NAME, cookieValue, {
      httpOnly: true, secure: process.env.NODE_ENV === "production",
      sameSite: "lax", path: "/", maxAge: REFERRAL_TTL_SECONDS
    });
    return response;
  } catch {
    return NextResponse.json({ error: "No se pudo registrar la atribución." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
