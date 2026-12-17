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

export async function getOwnedPreviewDraft(id: string) {
  const token = cookies().get(previewCookieName(id))?.value;
  if (!token) return null;
  const admin = createAdminClient();
  const { data, error } = await admin.from("preview_drafts")
    .select("id,token_hash,category,full_name,birth_date,death_date,epitaph,biography_raw,created_at,expires_at,claimed_user_id,claimed_memorial_id,claimed_at")
    .eq("id", id).eq("token_hash", hashPreviewToken(token))
    .gt("expires_at", new Date().toISOString()).maybeSingle();
  if (error || !data || data.claimed_at) return null;
  return data;
}

export function validImageHeader(type: string, bytes: Uint8Array) {
  if (type === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "image/png") return bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
  if (type === "image/webp") return bytes.length >= 12 &&
    String.fromCharCode.apply(null, Array.from(bytes.slice(0, 4))) === "RIFF" &&
    String.fromCharCode.apply(null, Array.from(bytes.slice(8, 12))) === "WEBP";
  return false;
}
