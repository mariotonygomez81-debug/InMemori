export function pendingPreviewPhotos<T>(photos: readonly T[], uploadedCount: number): T[] {
  const offset = Number.isFinite(uploadedCount)
    ? Math.min(photos.length, Math.max(0, Math.floor(uploadedCount)))
    : 0;
  return photos.slice(offset);
}

export function countUploadedPreviewPhotos(photos: readonly { url: string | null }[]): number {
  return photos.filter(photo => typeof photo.url === "string" && photo.url.length > 0).length;
}

export function samePhotoBytes(left: Uint8Array, right: Uint8Array): boolean {
  if (left.byteLength !== right.byteLength) return false;
  for (let index = 0; index < left.byteLength; index += 1) {
    if (left[index] !== right[index]) return false;
  }
  return true;
}
