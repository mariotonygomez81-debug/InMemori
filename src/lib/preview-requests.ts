/**
 * A lost response can leave an unlinked draft until its normal expiry.
 * Retry a transport failure once so a brief connection interruption does not
 * force the visitor to re-enter the form. HTTP errors are returned unchanged.
 */
export async function createPreviewDraftRequest(
  payload: string,
  fetcher: typeof fetch = fetch,
  pause: (ms: number) => Promise<void> = ms => new Promise(resolve => setTimeout(resolve, ms))
): Promise<Response> {
  const options: RequestInit = {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: payload,
    cache: "no-store"
  };
  try {
    return await fetcher("/api/preview-drafts", options);
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
  }
  await pause(800);
  try {
    return await fetcher("/api/preview-drafts", options);
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    throw new Error("No pudimos conectar para crear la vista previa. Tus datos siguen en el formulario. Revisá tu conexión e intentá nuevamente.");
  }
}

export async function uploadPreviewPhotoRequest(draftId: string, photo: File, fetcher: typeof fetch = fetch): Promise<Response> {
  const form = new FormData();
  form.append("file", photo);
  try {
    return await fetcher(`/api/preview-drafts/${draftId}/photos`, { method: "POST", body: form });
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    throw new Error("Se interrumpió la carga de una fotografía. El borrador se conserva; reintentá con las mismas fotos y en el mismo orden.");
  }
}
