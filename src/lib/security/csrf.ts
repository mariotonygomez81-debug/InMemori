/**
 * Reject cross-site browser mutations before any cookie-authenticated API logic.
 * Server-to-server integrations without browser metadata remain compatible.
 */
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function isCrossSiteMutation(request: Pick<Request, "method" | "headers" | "url">): boolean {
  if (SAFE_METHODS.has(request.method.toUpperCase())) return false;

  const fetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
  if (fetchSite === "cross-site") return true;

  const origin = request.headers.get("origin");
  if (origin) {
    if (origin === "null") return true;
    try {
      if (new URL(origin).origin !== new URL(request.url).origin) return true;
    } catch {
      return true;
    }
  }

  const referer = request.headers.get("referer");
  const authorization = request.headers.get("authorization") ?? "";
  const hasBearerCredential = /^Bearer\\s+\\S+$/i.test(authorization);
  const hasSignedWebhookMetadata = Boolean(request.headers.get("x-signature") && request.headers.get("x-request-id"));
  if (!origin && referer) {
    try {
      if (new URL(referer).origin !== new URL(request.url).origin) return true;
    } catch {
      return true;
    }
  }

  // Browser cookie-authenticated mutations must carry same-origin metadata.
  // Server-to-server routes may omit it only with an explicit bearer credential
  // or the signed webhook headers (the endpoint verifies the cryptographic signature).
  if (!origin && !referer && !hasBearerCredential && !hasSignedWebhookMetadata) return true;
  return false;
}
