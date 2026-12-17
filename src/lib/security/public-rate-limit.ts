import "server-only";

import { createHmac } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

export type PublicRateLimitResult =
  | { allowed: true; remaining: number }
  | { allowed: false; retryAfterSeconds: number }
  | { allowed: false; unavailable: true };

function requestAddress(request: Request): string {
  const realIp = request.headers.get("x-real-ip")?.trim();
  const forwardedValues = request.headers.get("x-forwarded-for")?.split(",") ?? [];
  const forwarded = forwardedValues.length ? forwardedValues[forwardedValues.length - 1].trim() : undefined;
  const candidate = realIp || forwarded || "unknown";
  // Bound attacker-controlled header material before hashing.
  return candidate.length > 128 ? "invalid-address" : candidate;
}

export async function consumePublicRateLimit(
  request: Request,
  scope: "anonymous-preview-create" | "referral-capture",
  limit: number,
  windowSeconds = 600
): Promise<PublicRateLimitResult> {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) return { allowed: false, unavailable: true };

  const keyHash = createHmac("sha256", secret)
    .update(scope)
    .update("\0")
    .update(requestAddress(request))
    .digest("hex");

  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("consume_public_api_rate_limit", {
      p_scope: scope,
      p_key_hash: keyHash,
      p_window_seconds: windowSeconds,
      p_limit: limit
    });
    if (error || !Array.isArray(data) || !data[0]) {
      return { allowed: false, unavailable: true };
    }
    const result = data[0] as { allowed?: boolean; retry_after_seconds?: number; remaining?: number };
    if (result.allowed !== true) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Number(result.retry_after_seconds) || windowSeconds)
      };
    }
    return { allowed: true, remaining: Math.max(0, Number(result.remaining) || 0) };
  } catch {
    return { allowed: false, unavailable: true };
  }
}
