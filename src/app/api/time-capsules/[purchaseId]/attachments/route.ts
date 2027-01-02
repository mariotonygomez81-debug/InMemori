import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { readJsonBodyLimited, readRequestBytesLimited, requestBodyErrorResponse } from "@/lib/security/request-body-limit";
import { sniffTimeCapsuleAttachment, timeCapsuleAttachmentDigest } from "@/lib/time-capsule-private";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;
const HARD_UPLOAD_LIMIT=100*1024*1024;
const uuid=z.string().uuid();
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store, max-age=0","Vary":"Cookie"}});

type AttachmentMetadata = { id: string; mime_type: string; byte_size: number; sha256: string; created_at: string };
type FailedRegistrationRecovery = { existing: AttachmentMetadata | null; queued: boolean; safeToRemove: boolean };
async function reconcileFailedAttachmentRegistration(
  admin: ReturnType<typeof createAdminClient>, ownerId: string, purchaseId: string, path: string
): Promise<FailedRegistrationRecovery> {
  try {
    const { data: existing, error: lookupError } = await admin.from("time_capsule_delivery_attachments")
      .select("id,mime_type,byte_size,sha256,created_at")
      .eq("storage_path", path).eq("purchase_id", purchaseId).eq("owner_id", ownerId).maybeSingle();
    if (lookupError) return { existing: null, queued: false, safeToRemove: false };
    if (existing) return { existing: existing as AttachmentMetadata, queued: false, safeToRemove: false };
    const { error: queueError } = await admin.from("time_capsule_delivery_storage_cleanup")
      .insert({ purchase_id: purchaseId, storage_path: path, status: "pending" });
    if (!queueError) return { existing: null, queued: true, safeToRemove: false };
    const { data: queued, error: queueLookupError } = await admin.from("time_capsule_delivery_storage_cleanup")
      .select("id").eq("storage_path", path).maybeSingle();
    if (queueLookupError) return { existing: null, queued: false, safeToRemove: false };
    return { existing: null, queued: !!queued, safeToRemove: !queued };
  } catch {
    return { existing: null, queued: false, safeToRemove: false };
  }
}
async function context(purchaseId:string) {
  const session=await createClient();
  const {data:{user},error}=await session.auth.getUser();
  if(error||!user) return {response:json({error:"Iniciá sesión para administrar adjuntos."},401)};
  const admin=createAdminClient();
  const {data:purchase,error:purchaseError}=await admin.from("time_capsule_delivery_purchases")
    .select("id,owner_id,status,retention_expires_at").eq("id",purchaseId).eq("owner_id",user.id).maybeSingle();
  if(purchaseError) return {response:json({error:"No se pudo verificar la compra."},503)};
  if(!purchase) return {response:json({error:"No se encontró la compra propia."},404)};
  if(purchase.status!=="paid"||!purchase.retention_expires_at||Date.parse(purchase.retention_expires_at)<=Date.now())
    return {response:json({error:"La compra debe estar pagada y dentro de su período de conservación."},409)};
  const {data:catalog,error:catalogError}=await admin.from("time_capsule_delivery_catalog")
    .select("max_attachment_bytes").eq("id",true).eq("enabled",true).maybeSingle();
  if(catalogError) return {response:json({error:"No se pudo consultar el límite de adjuntos."},503)};
  if(!catalog) return {response:json({error:"El servicio de adjuntos no está disponible."},503)};
  return {admin,user,purchase,catalog};
}
export async function GET(_request:Request,{params}:{params:Promise<{purchaseId:string}>}) {
  const {purchaseId}=await params;
  if(!uuid.safeParse(purchaseId).success) return json({error:"Compra inválida."},400);
  try {
    const ctx=await context(purchaseId); if("response" in ctx) return ctx.response;
    const {data,error}=await ctx.admin.from("time_capsule_delivery_attachments")
      .select("id,mime_type,byte_size,sha256,created_at,storage_path")
      .eq("purchase_id",purchaseId).eq("owner_id",ctx.user.id).order("created_at",{ascending:true});
    if(error) return json({error:"No se pudieron consultar los adjuntos."},503);
    const attachments=[];
    for(const item of data??[]) {
      const {data:signed,error:signedError}=await ctx.admin.storage.from("time-capsule-private").createSignedUrl(item.storage_path,60);
      if(signedError||!signed?.signedUrl) return json({error:"No se pudo preparar un acceso privado temporal."},503);
      attachments.push({id:item.id,mime_type:item.mime_type,byte_size:item.byte_size,sha256:item.sha256,created_at:item.created_at,download_url:signed.signedUrl,expires_in_seconds:60});
    }
    return json({attachments});
  } catch { return json({error:"No se pudieron consultar los adjuntos."},503); }
}
export async function POST(request:Request,{params}:{params:Promise<{purchaseId:string}>}) {
  const {purchaseId}=await params;
  if(!uuid.safeParse(purchaseId).success) return json({error:"Compra inválida."},400);
  let uploadedPath: string | null = null;
  let cleanupAdmin: ReturnType<typeof createAdminClient> | null = null;
  let cleanupOwnerId: string | null = null;
  try {
    const ctx=await context(purchaseId); if("response" in ctx) return ctx.response;
    cleanupAdmin=ctx.admin; cleanupOwnerId=ctx.user.id;
    const declared=Number(request.headers.get("content-length")??0);
    const max=Math.min(Number(ctx.catalog.max_attachment_bytes),HARD_UPLOAD_LIMIT);
    if(!Number.isSafeInteger(declared)||declared<1||declared>max) return json({error:"El archivo supera el límite permitido o no declara un tamaño válido."},413);
    const contentType=request.headers.get("content-type")?.split(";")[0].trim().toLowerCase()??"";
    const result=await readRequestBytesLimited(request,max);
    if(!result.ok||result.bytes.byteLength!==declared) return json({error:"El archivo supera el límite o llegó incompleto."},413);
    const detected=sniffTimeCapsuleAttachment(result.bytes);
    if(!detected||detected!==contentType) return json({error:"Formato no admitido o tipo MIME no coincide con el contenido real."},415);
    const id=randomUUID();
    const path=`${ctx.user.id}/${purchaseId}/${id}`;
    const digest=timeCapsuleAttachmentDigest(result.bytes);
    const {error:uploadError}=await ctx.admin.storage.from("time-capsule-private").upload(path,result.bytes,{contentType:detected,upsert:false,cacheControl:"60"});
    if(uploadError) return json({error:"No se pudo almacenar el adjunto privado."},503);
    uploadedPath=path;
    const {data,error}=await ctx.admin.from("time_capsule_delivery_attachments").insert({
      id,purchase_id:purchaseId,owner_id:ctx.user.id,storage_path:path,mime_type:detected,
      byte_size:result.bytes.byteLength,sha256:digest
    }).select("id,mime_type,byte_size,sha256,created_at").single();
    if(error||!data) {
      const recovery=await reconcileFailedAttachmentRegistration(ctx.admin,ctx.user.id,purchaseId,path);
      if(recovery.existing) { uploadedPath=null; return json({attachment:recovery.existing},201); }
      if(recovery.queued) { uploadedPath=null; return json({error:"No se pudo registrar el adjunto; se programó su limpieza privada."},503); }
      if(recovery.safeToRemove) {
        try { await ctx.admin.storage.from("time-capsule-private").remove([path]); uploadedPath=null; } catch { /* Keep the failure private; a future orphan reconciliation can retry. */ }
      }
      return json({error:"No se pudo registrar el adjunto privado."},503);
    }
    uploadedPath=null;
    return json({attachment:data},201);
  } catch {
    if(uploadedPath && cleanupAdmin && cleanupOwnerId) {
      const recovery=await reconcileFailedAttachmentRegistration(cleanupAdmin,cleanupOwnerId,purchaseId,uploadedPath);
      if(recovery.existing) return json({attachment:recovery.existing},201);
      if(recovery.queued) return json({error:"No se pudo completar el registro; se programó la limpieza privada."},503);
      if(recovery.safeToRemove) {
        try { await cleanupAdmin.storage.from("time-capsule-private").remove([uploadedPath]); } catch { /* Keep the failure private. */ }
      }
    }
    return json({error:"No se pudo cargar el adjunto privado."},503);
  }
}
export async function DELETE(request:Request,{params}:{params:Promise<{purchaseId:string}>}) {
  const {purchaseId}=await params;
  if(!uuid.safeParse(purchaseId).success) return json({error:"Compra inválida."},400);
  let body:unknown;try { body=await readJsonBodyLimited(request,4096); }
  catch(error) { return requestBodyErrorResponse(error)??json({error:"JSON inválido."},400); }
  const parsed=z.object({attachmentId:uuid}).strict().safeParse(body);
  if(!parsed.success) return json({error:"Adjunto inválido."},400);
  try {
    const ctx=await context(purchaseId); if("response" in ctx) return ctx.response;
    const {data:item,error}=await ctx.admin.from("time_capsule_delivery_attachments")
      .select("id,storage_path").eq("id",parsed.data.attachmentId).eq("purchase_id",purchaseId).eq("owner_id",ctx.user.id).maybeSingle();
    if(error) return json({error:"No se pudo consultar el adjunto."},503);
    if(!item) return json({error:"No se encontró el adjunto."},404);
    // Persist a cleanup tombstone before changing either side. If Storage or the
    // metadata delete fails, the leased worker can safely reconcile both later.
    const {error:queueError}=await ctx.admin.from("time_capsule_delivery_storage_cleanup")
      .insert({purchase_id:purchaseId,storage_path:item.storage_path,status:"pending"});
    if(queueError && queueError.code!=="23505")
      return json({error:"No se pudo programar la eliminación privada."},503);
    const {error:deleteError}=await ctx.admin.from("time_capsule_delivery_attachments").delete()
      .eq("id",item.id).eq("purchase_id",purchaseId).eq("owner_id",ctx.user.id);
    if(deleteError)
      return json({error:"La eliminación quedó registrada para reconciliación privada."},503);
    const {error:removeError}=await ctx.admin.storage.from("time-capsule-private").remove([item.storage_path]);
    if(removeError)
      return json({deleted:true,cleanup_pending:true},202);
    // Do not overwrite a concurrent worker lease; only acknowledge an unclaimed
    // tombstone. If this update fails, the worker will repeat the idempotent removal.
    const {error:ackError}=await ctx.admin.from("time_capsule_delivery_storage_cleanup")
      .update({status:"removed",updated_at:new Date().toISOString()})
      .eq("storage_path",item.storage_path).eq("status","pending");
    return json({deleted:true,cleanup_pending:!!ackError});
  } catch { return json({error:"No se pudo eliminar el adjunto privado."},503); }
}
