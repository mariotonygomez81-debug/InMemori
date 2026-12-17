export const PAID_PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const PAID_PHOTO_MIMES = ["image/jpeg", "image/png", "image/webp"] as const;
export type PaidPhotoMime = typeof PAID_PHOTO_MIMES[number];

export function paidPhotoExtension(mime: string): "jpg" | "png" | "webp" | null {
  if (mime === "image/jpeg") return "jpg";
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  return null;
}

export function validPaidPhotoHeader(mime: string, bytes: Uint8Array): boolean {
  if (mime === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === "image/png") return bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
  if (mime === "image/webp") return bytes.length >= 12 && String.fromCharCode(...Array.from(bytes.slice(0, 4))) === "RIFF" && String.fromCharCode(...Array.from(bytes.slice(8, 12))) === "WEBP";
  return false;
}

export function paidPhotoPlanLimit(planSlug: string, configuredLimit: number): number | null {
  const expected: Record<string, number> = { esencial: 15, homenaje: 30, legado: 60 };
  return expected[planSlug] === configuredLimit ? configuredLimit : null;
}
