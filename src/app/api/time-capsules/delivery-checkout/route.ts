import { isCrossSiteMutation } from "@/lib/security/csrf";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getRuntimeEnv } from "@/lib/runtime-env";
import { readJsonBodyLimited, requestBodyErrorResponse } from "@/lib/security/request-body-limit";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createMercadoPagoTimeCapsulePreference } from "@/lib/payments/mercadopago";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const requestSchema = z.object({
  capsuleId: z.string().uuid(),
  idempotencyKey: z.string().uuid()
}).strict();

type Purchase = {
  id: string; owner_id: string; capsule_id: string; memorial_id: string;
  status: string; amount_ars: number; retention_days: number;
  mp_preference_id: string | null; mp_init_point: string | null;
};

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store, max-age=0", "Vary": "Cookie" } });

export async function POST(request: Request) {
  if (isCrossSiteMutation(request)) return NextResponse.json({ error: "Solicitud no autorizada." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  let body: unknown;
  try { body = await readJsonBodyLimited(request, 8192); }
  catch (error) { return requestBodyErrorResponse(error) ?? json({ error: "Solicitud inválida." }, 400); }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) return json({ error: "Cápsula o clave de idempotencia inválidas." }, 400);

  try {
    const session = await createClient();
    const { data: { user }, error: authError } = await session.auth.getUser();
    if (authError || !user) return json({ error: "Iniciá sesión para contratar la entrega privada." }, 401);

    const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN;
    const appUrl = getRuntimeEnv("NEXT_PUBLIC_APP_URL");
    if (!accessToken || !appUrl) return json({ error: "Checkout no disponible en este entorno." }, 503);

    const admin = createAdminClient();
    const { data, error } = await admin.rpc("reserve_time_capsule_delivery_purchase", {
      p_capsule_id: parsed.data.capsuleId,
      p_owner_id: user.id,
      p_idempotency_key: parsed.data.idempotencyKey
    });
    if (error || !data) {
      const code = error?.message ?? "";
      if (code.includes("TIME_CAPSULE_DELIVERY_NOT_AVAILABLE")) return json({ error: "El servicio de entrega privada no está disponible temporalmente." }, 503);
      if (code.includes("TIME_CAPSULE_NOT_OWNED") || code.includes("TIME_CAPSULE_MEMORIAL_NOT_OWNED")) return json({ error: "No se encontró una cápsula propia válida." }, 404);
      if (code.includes("TIME_CAPSULE_IDEMPOTENCY_CONFLICT")) return json({ error: "La clave de checkout ya corresponde a otra cápsula." }, 409);
      return json({ error: "No se pudo reservar la compra." }, 503);
    }
    const purchase = data as Purchase;
    if (purchase.owner_id !== user.id || purchase.capsule_id !== parsed.data.capsuleId) return json({ error: "La compra no coincide con la solicitud." }, 409);
    if (purchase.status === "paid") return json({ purchase_id: purchase.id, status: "paid", amount_ars: purchase.amount_ars, retention_days: purchase.retention_days }, 200);
    if (purchase.status !== "pending_payment") return json({ error: "La compra no admite un nuevo pago." }, 409);
    if (purchase.mp_preference_id && purchase.mp_init_point) {
      return json({ purchase_id: purchase.id, checkout_url: purchase.mp_init_point, amount_ars: purchase.amount_ars, retention_days: purchase.retention_days, reused: true });
    }

    const preference = await createMercadoPagoTimeCapsulePreference({
      purchaseId: purchase.id,
      amountArs: Number(purchase.amount_ars),
      userEmail: user.email,
      appUrl,
      accessToken,
      idempotencyKey: `inmemori-time-capsule-${purchase.id}`
    });
    const { data: updated, error: updateError } = await admin.from("time_capsule_delivery_purchases")
      .update({ mp_preference_id: preference.id, mp_init_point: preference.initPoint, updated_at: new Date().toISOString() })
      .eq("id", purchase.id).eq("owner_id", user.id).eq("status", "pending_payment")
      .is("mp_preference_id", null).select("id,mp_preference_id,mp_init_point").maybeSingle();
    if (updateError) return json({ error: "La preferencia se creó, pero no se pudo guardar; reintentá con la misma clave." }, 503);
    if (updated) return json({ purchase_id: purchase.id, checkout_url: preference.initPoint, amount_ars: purchase.amount_ars, retention_days: purchase.retention_days, reused: false }, 201);

    const { data: reconciled, error: reconcileError } = await admin.from("time_capsule_delivery_purchases")
      .select("mp_preference_id,mp_init_point,status").eq("id", purchase.id).eq("owner_id", user.id).maybeSingle();
    if (reconcileError || reconciled?.status !== "pending_payment" || !reconciled.mp_init_point) {
      return json({ error: "No se pudo reconciliar el checkout; reintentá con la misma clave." }, 503);
    }
    return json({ purchase_id: purchase.id, checkout_url: reconciled.mp_init_point, amount_ars: purchase.amount_ars, retention_days: purchase.retention_days, reused: true });
  } catch {
    return json({ error: "No se pudo iniciar el checkout de la cápsula." }, 503);
  }
}
