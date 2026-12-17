import "server-only";

export async function readRequestBytesLimited(
  request: Request,
  maxBytes: number
): Promise<{ ok: true; bytes: Uint8Array } | { ok: false }> {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) throw new TypeError("Invalid body limit.");
  if (!request.body) return { ok: true, bytes: new Uint8Array() };

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel("Request body limit exceeded.");
        return { ok: false };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, bytes };
}

export async function readRequestBodyLimited(
  request: Request,
  maxBytes: number
): Promise<{ ok: true; text: string } | { ok: false }> {
  const result = await readRequestBytesLimited(request, maxBytes);
  if (!result.ok) return result;
  try {
    return { ok: true, text: new TextDecoder("utf-8", { fatal: true }).decode(result.bytes) };
  } catch {
    return { ok: false };
  }
}


export class RequestBodyTooLargeError extends Error {
  constructor() {
    super("REQUEST_BODY_TOO_LARGE");
    this.name = "RequestBodyTooLargeError";
  }
}

export async function readJsonBodyLimited(
  request: Request,
  maxBytes: number
): Promise<unknown> {
  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json" && !contentType?.endsWith("+json")) {
    throw new SyntaxError("INVALID_JSON_CONTENT_TYPE");
  }
  const declaredLength = request.headers.get("content-length");
  if (declaredLength && (!/^\d+$/.test(declaredLength) || Number(declaredLength) > maxBytes)) {
    throw new RequestBodyTooLargeError();
  }
  const result = await readRequestBodyLimited(request, maxBytes);
  if (!result.ok) throw new RequestBodyTooLargeError();
  try {
    return JSON.parse(result.text) as unknown;
  } catch {
    throw new SyntaxError("INVALID_JSON_BODY");
  }
}


/** Converts bounded JSON reader failures into a stable HTTP response. */
export function requestBodyErrorResponse(error: unknown): Response | null {
  if (error instanceof RequestBodyTooLargeError) {
    return Response.json(
      { error: "La solicitud supera el tamaño máximo permitido." },
      { status: 413, headers: { "Cache-Control": "no-store" } }
    );
  }
  if (error instanceof SyntaxError) {
    return Response.json(
      { error: "La solicitud debe contener JSON válido." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
  return null;
}


export function requestBodyFailureStatus(error: unknown): 400 | 413 {
  return error instanceof RequestBodyTooLargeError ? 413 : 400;
}
