import "server-only";

import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { createAdminClient } from "@/lib/supabase/admin";

export type PublicRateLimitResult =
  | { allowed: true; remaining: number }
  | { allowed: false; retryAfterSeconds: number }
  | { allowed: false; unavailable: true };

/**
 * Render's edge uses Cloudflare and forwards CF-Connecting-IP.
 * Never trust X-Forwarded-For/X-Real-IP for security: caller-supplied
 * values may be preserved/appended by proxy chains. If the trusted header
 * is absent or malformed, fail closed rather than share a spoofable bucket.
 */
function trustedClientAddress(request: Request): string | null {
  const candidate = request.headers.get("cf-connecting-ip")?.trim();
  if (!candidate || candidate.length > 64 || isIP(candidate) === 0) return null;
  return candidate;
}

export async function consumePublicRateLimit(
  request: Request,
  scope: "anonymous-preview-create" | "anonymous-preview-photo-upload" | "anonymous-preview-recovery" | "referral-capture",
  limit: number,
  windowSeconds = 600
): Promise<PublicRateLimitResult> {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const address = trustedClientAddress(request);
  if (!secret || !address) return { allowed: false, unavailable: true };

  const keyHash = createHmac("sha256", secret)
    .update(scope)
    .update("\0")
    .update(address)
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
