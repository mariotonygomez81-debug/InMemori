import { z } from "zod";

export const photoRestorationRequestSchema = z.object({
  memorialId: z.string().uuid(),
  mediaId: z.string().uuid(),
  consent: z.literal(true, {
    errorMap: () => ({ message: "Necesitamos tu consentimiento para enviar la fotografía al servicio de IA." })
  })
}).strict();

export const RESTORATION_MAX_BYTES = 5 * 1024 * 1024;
export const PHOTO_RESTORATION_CONSENT_VERSION = "photo-restoration-v1";
export const RESTORATION_MODELS = ["GFPGAN", "CodeFormer"] as const;
export type RestorationModel = (typeof RESTORATION_MODELS)[number];

export function parseRestorationModel(value: string | undefined): RestorationModel | null {
  return RESTORATION_MODELS.find((model) => model === value) ?? null;
}

export function parseHuggingFaceRestorationEndpoint(value: string | undefined): URL | null {
  if (!value) return null;
  try {
    const endpoint = new URL(value);
    if (endpoint.protocol !== "https:" ||
        !endpoint.hostname.endsWith(".endpoints.huggingface.cloud") ||
        endpoint.username || endpoint.password || endpoint.port ||
        endpoint.search || endpoint.hash || (endpoint.pathname !== "/" && endpoint.pathname !== "")) {
      return null;
    }
    return endpoint;
  } catch {
    return null;
  }
}

export function restorationProviderHttpStatus(status: number): number {
  if (status === 429) return 429;
  if (status === 408 || status === 425 || status === 503 || status === 504 || status >= 500) return 503;
  return 502;
}

export function isRestorableImageMime(value: string | null | undefined): value is "image/jpeg" | "image/png" | "image/webp" {
  return value === "image/jpeg" || value === "image/png" || value === "image/webp";
}
