import { NextResponse } from "next/server";
import { getRuntimeEnv } from "@/lib/runtime-env";
import { z } from "zod";
import { createPartnerClaimToken, partnerClaimExpiry } from "@/lib/partner-claims";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const paramsSchema = z.string().uuid();

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) { const { id } = await context.params; 
  try {
    const intakeId = paramsSchema.safeParse(id);
    if (!intakeId.success) return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
    const userClient = await createClient();
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Autenticación requerida." }, { status: 401 });
    const { data: partnerAccount, error: partnerError } = await userClient.from("partner_accounts")
      .select("user_id").eq("user_id", user.id).eq("active", true).maybeSingle();
    if (partnerError) return NextResponse.json({ error: "No se pudo validar la relación comercial." }, { status: 503 });
    if (!partnerAccount) return NextResponse.json({ error: "Acceso exclusivo para aliados habilitados." }, { status: 403 });

    const baseUrl = getRuntimeEnv("NEXT_PUBLIC_APP_URL");
    if (!baseUrl) return NextResponse.json({ error: "Falta configurar la URL pública del sitio." }, { status: 503 });
    const { token, tokenHash } = createPartnerClaimToken();
    const expiresAt = partnerClaimExpiry();
    const admin = createAdminClient();
    const { error } = await admin.rpc("issue_partner_counter_intake_claim", {
      p_intake_id: intakeId.data,
      p_partner_id: user.id,
      p_token_hash: tokenHash,
      p_expires_at: expiresAt
    });
    if (error) {
      const message = error.message.includes("COUNTER_INTAKE_NOT_FOUND")
        ? "No encontramos ese pedido en tu cuenta."
        : error.message.includes("COUNTER_INTAKE_NOT_CLAIMABLE")
          ? "Este pedido ya no admite nuevas reclamaciones."
          : "No se pudo generar el enlace de continuación.";
      return NextResponse.json({ error: message }, { status: 409 });
    }

    const claimUrl = new URL("/partner/claim", baseUrl);
    claimUrl.searchParams.set("token", token);
    return NextResponse.json({ claimUrl: claimUrl.toString(), expiresAt, expiresInHours: 48 }, {
      headers: { "Cache-Control": "no-store" }
    });
  } catch {
    return NextResponse.json({ error: "No se pudo generar el enlace de continuación." }, { status: 503 });
  }
}
