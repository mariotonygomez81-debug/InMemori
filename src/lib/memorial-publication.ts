import { z } from "zod";

export const PUBLICATION_CONSENT_VERSION = "inmemori-publication-v1" as const;
const uuid = z.string().uuid();

export const memorialPublicationRequestSchema = z.object({
  consent: z.literal(true),
  consentVersion: z.literal(PUBLICATION_CONSENT_VERSION),
  showBirthDate: z.boolean(),
  showDeathDate: z.boolean(),
  showEpitaph: z.boolean(),
  showBiography: z.boolean(),
  showCemetery: z.boolean(),
  showGps: z.boolean(),
  showSectorNotes: z.boolean(),
  photoIds: z.array(uuid).max(60).refine((ids) => new Set(ids).size === ids.length, "No repitas fotografías.")
}).strict();

export type MemorialPublicationRequest = z.infer<typeof memorialPublicationRequestSchema>;

export function publicPhotoExtension(mimeType: string | null): "jpg" | "png" | "webp" | null {
  if (mimeType === "image/jpeg") return "jpg";
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/webp") return "webp";
  return null;
}

export function publicPhotoPath(
  memorialId: string,
  mediaId: string,
  mimeType: string | null,
  publicationAttemptId: string
): string | null {
  const extension = publicPhotoExtension(mimeType);
  if (!extension || !uuid.safeParse(memorialId).success || !uuid.safeParse(mediaId).success ||
      !uuid.safeParse(publicationAttemptId).success) return null;
  return `${memorialId}/${mediaId}/${publicationAttemptId}.${extension}`;
}

export function publicationFieldsAreAvailable(
  request: Pick<MemorialPublicationRequest, "showBirthDate" | "showDeathDate" | "showEpitaph" | "showBiography" | "showCemetery" | "showGps" | "showSectorNotes">,
  memorial: { birth_date: string | null; death_date: string | null; epitaph: string | null; biography_raw: string | null; biography_ai_enhanced: string | null; cemetery_name: string | null; grave_lat: number | null; grave_lng: number | null; grave_sector_notes: string | null }
): boolean {
  return (!request.showBirthDate || Boolean(memorial.birth_date))
    && (!request.showDeathDate || Boolean(memorial.death_date))
    && (!request.showEpitaph || Boolean(memorial.epitaph?.trim()))
    && (!request.showBiography || Boolean((memorial.biography_ai_enhanced ?? memorial.biography_raw)?.trim()))
    && (!request.showCemetery || Boolean(memorial.cemetery_name?.trim()))
    && (!request.showGps || (memorial.grave_lat !== null && memorial.grave_lng !== null))
    && (!request.showSectorNotes || Boolean(memorial.grave_sector_notes?.trim()));
}

/** Prevent a previous memorial's review state from being rendered for a new route parameter. */
export function isCurrentPublicationReview(reviewMemorialId: string | null, memorialId: string): boolean {
  return reviewMemorialId === memorialId;
}


/** Reconcile an ambiguous mutation response against the authoritative publication review. */
export function publicationRecoveryNotice(operation: "publish" | "withdraw", published: boolean | null): string | null {
  if (operation === "publish" && published === true) return "La publicación quedó confirmada al recuperar la conexión: la lectura actual muestra el homenaje como público.";
  if (operation === "withdraw" && published === false) return "El retiro quedó confirmado al recuperar la conexión: la lectura actual muestra el homenaje como privado.";
  return null;
}
