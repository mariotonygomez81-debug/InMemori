import { createHash, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { readJsonBodyLimited, readRequestBytesLimited, requestBodyErrorResponse } from "@/lib/security/request-body-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const MAX_BYTES = 100 * 1024 * 1024;
const MAX_ATTACHMENTS = 20;
const MAX_TOTAL_BYTES = 250 * 1024 * 1024;
const uuid = z.string().uuid();
const json = (body: unknown, status = 200) => NextResponse.json(body, {
  status, headers: { "Cache-Control": "no-store, max-age=0", "Pragma": "no-cache", "Vary": "Cookie" }
});

function detectMime(bytes: Uint8Array): string | null {
  const b = Buffer.from(bytes);
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return "image/png";
  if (b.length >= 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (b.length >= 12 && b.toString("ascii", 4, 8) === "ftyp") return b.toString("ascii", 8, 12) === "M4A " ? "audio/mp4" : "video/mp4";
  if (b.length >= 4 && b.subarray(0, 4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]))) return "video/webm";
  if (b.length >= 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WAVE") return "audio/wav";
  if (b.length >= 4 && b.toString("ascii", 0, 4) === "OggS") return "audio/ogg";
  if (b.length >= 3 && b.toString("ascii", 0, 3) === "ID3") return "audio/mpeg";
  if (b.length >= 2 && b[0] === 0xff && (b[1] & 0xe0) === 0xe0) return "audio/mpeg";
  if (b.length >= 5 && b.toString("ascii", 0, 5) === "%PDF-") return "application/pdf";
  return null;
}

async function ownerContext(memorialId: string, capsuleId: string, allowReleased = false) {
  const session = await createClient();
  const { data: { user }, error: authError } = await session.auth.getUser();
  if (authError || !user) return { response: json({ error: "Iniciá sesión para administrar los archivos." }, 401) };
  const admin = createAdminClient();
  const { data: memorial, error: memorialError } = await admin.from("memorials")
    .select("id,user_id,order_id").eq("id", memorialId).eq("user_id", user.id).maybeSingle();
  if (memorialError) return { response: json({ error: "No se pudo verificar el homenaje." }, 503) };
  if (!memorial) return { response: json({ error: "No se encontró el homenaje propio." }, 404) };
  const { data: capsule, error: capsuleError } = await admin.from("time_capsules")
    .select("id,owner_id,memorial_id,unlock_date,release_status")
    .eq("id", capsuleId).eq("memorial_id", memorialId).eq("owner_id", user.id).maybeSingle();
  if (capsuleError) return { response: json({ error: "No se pudo verificar la cápsula." }, 503) };
  if (!capsule) return { response: json({ error: "No se encontró la cápsula propia." }, 404) };
  if (!allowReleased && (capsule.release_status !== "locked" || Date.parse(capsule.unlock_date) <= Date.now())) {
    return { response: json({ error: "Los archivos de una cápsula solo se pueden administrar antes de su apertura." }, 409) };
  }
  return { admin, user, memorial, capsule };
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string; capsuleId: string }> }) {
  const { id, capsuleId } = await params;
  if (!uuid.safeParse(id).success || !uuid.safeParse(capsuleId).success) return json({ error: "Identificador inválido." }, 400);
  try {
    const ctx = await ownerContext(id, capsuleId, true);
    if ("response" in ctx) return ctx.response;
    const { data, error } = await ctx.admin.from("time_capsule_media")
      .select("id,mime_type,byte_size,sha256,created_at,storage_path")
      .eq("capsule_id", capsuleId).eq("memorial_id", id).eq("owner_id", ctx.user.id).order("created_at", { ascending: true });
    if (error) return json({ error: "No se pudieron consultar los archivos." }, 503);
    const attachments = [];
    for (const item of data ?? []) {
      const { data: signed, error: signError } = await ctx.admin.storage.from("time-capsule-media").createSignedUrl(item.storage_path, 60);
      if (signError || !signed?.signedUrl) return json({ error: "No se pudo preparar un acceso privado temporal." }, 503);
      attachments.push({ id: item.id, mime_type: item.mime_type, byte_size: item.byte_size, sha256: item.sha256, created_at: item.created_at, url: signed.signedUrl, expires_in_seconds: 60 });
    }
    return json({ attachments });
  } catch { return json({ error: "No se pudieron consultar los archivos." }, 503); }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string; capsuleId: string }> }) {
  const { id, capsuleId } = await params;
  if (!uuid.safeParse(id).success || !uuid.safeParse(capsuleId).success) return json({ error: "Identificador inválido." }, 400);
  let uploadedPath: string | null = null;
  let admin: ReturnType<typeof createAdminClient> | null = null;
  try {
    const ctx = await ownerContext(id, capsuleId);
    if ("response" in ctx) return ctx.response;
    admin = ctx.admin;
    const declared = Number(request.headers.get("content-length") ?? 0);
    if (!Number.isSafeInteger(declared) || declared < 1 || declared > MAX_BYTES) return json({ error: "El archivo supera el límite de 100 MB o no declara un tamaño válido." }, 413);
    const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
    const result = await readRequestBytesLimited(request, MAX_BYTES);
    if (!result.ok || result.bytes.byteLength !== declared) return json({ error: "El archivo supera el límite o llegó incompleto." }, 413);
    const detected = detectMime(result.bytes);
    if (!detected || detected !== contentType) return json({ error: "Formato no admitido o tipo MIME no coincide con el contenido real." }, 415);
    const { data: existing, error: listError } = await ctx.admin.from("time_capsule_media")
      .select("byte_size").eq("capsule_id", capsuleId).eq("owner_id", ctx.user.id);
    if (listError) return json({ error: "No se pudo verificar el límite de archivos de la cápsula." }, 503);
    const current = existing ?? [];
    const currentBytes = current.reduce((total, item) => total + Number(item.byte_size), 0);
    if (current.length >= MAX_ATTACHMENTS || currentBytes + result.bytes.byteLength > MAX_TOTAL_BYTES) {
      return json({ error: "La cápsula admite hasta 20 archivos y 250 MB en total." }, 413);
    }
    const attachmentId = randomUUID();
    const path = `${ctx.user.id}/${id}/${capsuleId}/${attachmentId}`;
    const digest = createHash("sha256").update(result.bytes).digest("hex");
    const { data: intentId, error: intentError } = await ctx.admin.rpc("enqueue_time_capsule_media_storage_cleanup", {
      p_owner_id: ctx.user.id, p_memorial_id: id, p_capsule_id: capsuleId,
      p_storage_path: path, p_reason: "upload_intent"
    });
    if (intentError || !intentId) return json({ error: "No se pudo preparar el registro durable del archivo." }, 503);
    const { error: uploadError } = await ctx.admin.storage.from("time-capsule-media")
      .upload(path, result.bytes, { contentType: detected, upsert: false, cacheControl: "60" });
    if (uploadError) {
      // Keep the durable intent: a timeout may have stored the object despite the error.
      return json({ error: "No se pudo confirmar la carga; la limpieza quedó programada." }, 503);
    }
    uploadedPath = path;
    const { data, error } = await ctx.admin.from("time_capsule_media").insert({
      id: attachmentId, capsule_id: capsuleId, memorial_id: id, owner_id: ctx.user.id,
      storage_path: path, mime_type: detected, byte_size: result.bytes.byteLength, sha256: digest
    }).select("id,mime_type,byte_size,sha256,created_at").single();
    if (error || !data) {
      const { data: existing, error: lookupError } = await ctx.admin.from("time_capsule_media")
        .select("id,mime_type,byte_size,sha256,created_at").eq("id", attachmentId).eq("owner_id", ctx.user.id).maybeSingle();
      if (!lookupError && existing) {
        await ctx.admin.rpc("confirm_time_capsule_media_upload", { p_storage_path: path });
        uploadedPath = null;
        return json({ attachment: existing }, 201);
      }
      // Leave the upload intent for the leased worker; do not depend on a best-effort delete.
      uploadedPath = null;
      return json({ error: "No se pudo registrar el archivo; la limpieza quedó programada." }, 503);
    }
    const { error: confirmError } = await ctx.admin.rpc("confirm_time_capsule_media_upload", { p_storage_path: path });
    uploadedPath = null;
    if (confirmError) {
      // Claim RPC reconciles stale upload intents against committed metadata.
      return json({ attachment: data, cleanup_pending: true }, 201);
    }
    return json({ attachment: data }, 201);
  } catch {
    if (uploadedPath && admin) {
      try { await admin.storage.from("time-capsule-media").remove([uploadedPath]); } catch { /* Keep the orphan private for later reconciliation. */ }
    }
    return json({ error: "No se pudo cargar el archivo multimedia." }, 503);
  }
}


export async function DELETE(request: Request, { params }: { params: Promise<{ id: string; capsuleId: string }> }) {
  const { id, capsuleId } = await params;
  if (!uuid.safeParse(id).success || !uuid.safeParse(capsuleId).success) return json({ error: "Identificador inválido." }, 400);
  let body: unknown;
  try {
    body = await readJsonBodyLimited(request, 4096);
  } catch (error) {
    return requestBodyErrorResponse(error) ?? json({ error: "JSON inválido." }, 400);
  }
  const parsed = z.object({ attachmentId: uuid }).strict().safeParse(body);
  if (!parsed.success) return json({ error: "Adjunto inválido." }, 400);
  try {
    const ctx = await ownerContext(id, capsuleId);
    if ("response" in ctx) return ctx.response;
    const { data: item, error: lookupError } = await ctx.admin.from("time_capsule_media")
      .select("id,storage_path").eq("id", parsed.data.attachmentId)
      .eq("capsule_id", capsuleId).eq("memorial_id", id).eq("owner_id", ctx.user.id).maybeSingle();
    if (lookupError) return json({ error: "No se pudo consultar el archivo." }, 503);
    if (!item) return json({ error: "No se encontró el archivo propio." }, 404);

    const { data: cleanupId, error: enqueueError } = await ctx.admin.rpc("enqueue_time_capsule_media_storage_cleanup", {
      p_owner_id: ctx.user.id, p_memorial_id: id, p_capsule_id: capsuleId,
      p_storage_path: item.storage_path, p_reason: "attachment_delete"
    });
    if (enqueueError || !cleanupId) return json({ error: "No se pudo registrar la limpieza durable; el archivo no se modificó." }, 503);
    const { error: deleteError } = await ctx.admin.from("time_capsule_media").delete()
      .eq("id", item.id).eq("capsule_id", capsuleId).eq("memorial_id", id).eq("owner_id", ctx.user.id);
    if (deleteError) {
      // The tombstone is harmless: the worker can detect metadata and cancel stale intents.
      return json({ error: "No se pudo completar la eliminación del registro; la operación puede reintentarse." }, 503);
    }
    return json({ deleted: true, cleanup_pending: true });
  } catch {
    return json({ error: "No se pudo eliminar el archivo privado." }, 503);
  }
}
