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

export async function getOwnedPreviewDraft(id: string, options: { allowClaimLease?: boolean } = {}) {
  const token = cookies().get(previewCookieName(id))?.value;
  if (!token) return null;
  const admin = createAdminClient();
  const { data, error } = await admin.from("preview_drafts")
    .select("id,token_hash,category,full_name,birth_date,death_date,epitaph,biography_raw,created_at,expires_at,claimed_user_id,claimed_memorial_id,claimed_at,cleanup_lease_token,claim_lease_token")
    .eq("id", id).eq("token_hash", hashPreviewToken(token))
    .gt("expires_at", new Date().toISOString()).maybeSingle();
  if (error || !data || data.claimed_at || data.cleanup_lease_token || (data.claim_lease_token && !options.allowClaimLease)) return null;
  return data;
}

