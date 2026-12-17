import { createHmac, timingSafeEqual } from "node:crypto";
import { normalizePartnerCode } from "./commercial";

export const REFERRAL_COOKIE_NAME = "inmemori_referral";
export const REFERRAL_TTL_SECONDS = 60 * 60 * 24 * 30;

type ReferralPayload = { code: string; partnerId: string; capturedAt: number };

function signature(value: string, secret: string): string {
  return createHmac("sha256", secret).update(value).digest("base64url");
}

export function createReferralCookieValue(payload: ReferralPayload, secret: string): string {
  if (!secret || !normalizePartnerCode(payload.code) || !/^[0-9a-f-]{36}$/i.test(payload.partnerId) || !Number.isSafeInteger(payload.capturedAt)) {
    throw new TypeError("Atribución de referido inválida.");
  }
  const encoded = Buffer.from(JSON.stringify({ ...payload, code: normalizePartnerCode(payload.code) })).toString("base64url");
  return `${encoded}.${signature(encoded, secret)}`;
}

export function readReferralCookieValue(value: string, secret: string, nowSeconds = Math.floor(Date.now() / 1000)): ReferralPayload | null {
  if (!value || !secret || value.length > 2048) return null;
  const [encoded, suppliedSignature, extra] = value.split(".");
  if (!encoded || !suppliedSignature || extra !== undefined) return null;
  const expected = Buffer.from(signature(encoded, secret));
  const supplied = Buffer.from(suppliedSignature);
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as Partial<ReferralPayload>;
    const code = normalizePartnerCode(payload.code);
    if (!code || typeof payload.partnerId !== "string" || !/^[0-9a-f-]{36}$/i.test(payload.partnerId) ||
      !Number.isSafeInteger(payload.capturedAt) || (payload.capturedAt as number) > nowSeconds + 60 ||
      nowSeconds - (payload.capturedAt as number) > REFERRAL_TTL_SECONDS) return null;
    return { code, partnerId: payload.partnerId, capturedAt: payload.capturedAt as number };
  } catch {
    return null;
  }
}
