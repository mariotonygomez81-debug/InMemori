import { createHash, randomBytes } from "node:crypto";

export const PARTNER_CLAIM_TTL_HOURS = 48;

export function createPartnerClaimToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString("hex");
  return { token, tokenHash: hashPartnerClaimToken(token) };
}

export function hashPartnerClaimToken(token: string): string {
  if (!/^[a-f0-9]{64}$/.test(token)) throw new TypeError("INVALID_PARTNER_CLAIM_TOKEN");
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function isPartnerClaimToken(token: unknown): token is string {
  return typeof token === "string" && /^[a-f0-9]{64}$/.test(token);
}

export function partnerClaimExpiry(now = Date.now()): string {
  return new Date(now + PARTNER_CLAIM_TTL_HOURS * 60 * 60 * 1000).toISOString();
}
