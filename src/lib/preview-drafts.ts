import { cookies } from "next/headers";
import { createHash, randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

export const PREVIEW_BUCKET = "memorial-preview-temp";
export const PREVIEW_TTL_SECONDS = 48 * 60 * 60;
export const MAX_PREVIEW_PHOTOS = 3;
export const MAX_PREVIEW_PHOTO_BYTES = 5 * 1024 * 1024;

export function previewCookieName(id: string) { return `inmemori_preview_${id}`; }
export function newPreviewToken() { return randomBytes(32).toString("base64url"); }
export function hashPreviewToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function isPreviewClaimLeaseActive(token: string | null, expiresAt: string | null, now = Date.now()) {
  if (!token) return false;
  if (!expiresAt) return true;
  const expiry = Date.parse(expiresAt);
  return !Number.isFinite(expiry) || expiry > now;
}

export async function getOwnedPreviewDraft(id: string, options: { allowClaimLease?: boolean } = {}) {
  const token = cookies().get(previewCookieName(id))?.value;
  if (!token) return null;
  const admin = createAdminClient();
  const { data, error } = await admin.from("preview_drafts")
    .select("id,token_hash,category,full_name,birth_date,death_date,epitaph,biography_raw,created_at,expires_at,claimed_user_id,claimed_memorial_id,claimed_at,cleanup_lease_token,claim_lease_token,claim_lease_expires_at")
    .eq("id", id).eq("token_hash", hashPreviewToken(token))
    .gt("expires_at", new Date().toISOString()).maybeSingle();
  const claimLeaseExpiry = data?.claim_lease_expires_at ? Date.parse(data.claim_lease_expires_at) : Number.NaN;
  const activeClaimLease = Boolean(data?.claim_lease_token && (!Number.isFinite(claimLeaseExpiry) || claimLeaseExpiry > Date.now()));
  if (error || !data || data.claimed_at || data.cleanup_lease_token || (activeClaimLease && !options.allowClaimLease)) return null;
  return data;
}

