import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { readJsonBodyLimited, requestBodyErrorResponse } from "@/lib/security/request-body-limit";
import { encryptTimeCapsuleDestination } from "@/lib/time-capsule-private";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;
const uuid = z.string().uuid();
const schema = z.object({
  channel: z.enum(["email","whatsapp","instagram","facebook"]),
  destination: z.string().trim().min(3).max(320),
  displayName: z.string().trim().max(100).optional(),
  consentConfirmed: z.literal(true)
}).strict();
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store, max-age=0","Vary":"Cookie"}});
async function context(purchaseId:string) {
  const session=await createClient();
  const {data:{user},error}=await session.auth.getUser();
  if(error||!user) return {response:json({error:"Iniciá sesión para administrar destinatarios."},401)};
  const admin=createAdminClient();
  const {data:purchase,error:purchaseError}=await admin.from("time_capsule_delivery_purchases")
    .select("id,owner_id,status,retention_expires_at").eq("id",purchaseId).eq("owner_id",user.id).maybeSingle();
  if(purchaseError) return {response:json({error:"No se pudo verificar la compra."},503)};
  if(!purchase) return {response:json({error:"No se encontró la compra propia."},404)};
  if(purchase.status!=="paid" || !purchase.retention_expires_at || Date.parse(purchase.retention_expires_at)<=Date.now())
    return {response:json({error:"La compra debe estar pagada y dentro de su período de conservación."},409)};
  return {admin,user,purchase};
}
function validDestination(channel:"email"|"whatsapp"|"instagram"|"facebook",destination:string) {
  const value=destination.trim().normalize("NFKC");
  if(/[\u0000-\u001f\u007f]/.test(value)) return false;
  if(channel==="email") return z.string().email().max(254).safeParse(value).success;
  if(channel==="whatsapp") return /^\+[1-9]\d{7,14}$/.test(value);
  if(channel==="instagram") return /^@?[A-Za-z0-9._]{1,30}$/.test(value);
  return /^@?[A-Za-z0-9.]{3,50}$/.test(value);
}
export async function GET(_request:Request,{params}:{params:Promise<{purchaseId:string}>}) {
  const {purchaseId}=await params;
  if(!uuid.safeParse(purchaseId).success) return json({error:"Compra inválida."},400);
  try {
    const ctx=await context(purchaseId); if("response" in ctx) return ctx.response;
    const {data,error}=await ctx.admin.from("time_capsule_delivery_recipients")
      .select("id,channel,display_name,consent_confirmed_at,channel_ready,created_at")
      .eq("purchase_id",purchaseId).eq("owner_id",ctx.user.id).order("created_at",{ascending:true});
    if(error) return json({error:"No se pudieron consultar los destinatarios."},503);
    return json({recipients:(data??[]).map(r=>({...r,channel_ready:false,delivery_state:"draft_only"}))});
  } catch { return json({error:"No se pudieron consultar los destinatarios."},503); }
}
export async function POST(request:Request,{params}:{params:Promise<{purchaseId:string}>}) {
  const {purchaseId}=await params;
  if(!uuid.safeParse(purchaseId).success) return json({error:"Compra inválida."},400);
  let body:unknown; try{body=await readJsonBodyLimited(request,8192);}catch(e){return requestBodyErrorResponse(e)??json({error:"JSON inválido."},400);}
  const parsed=schema.safeParse(body);
  if(!parsed.success || (parsed.success&&!validDestination(parsed.data.channel,parsed.data.destination)))
    return json({error:"Canal o destino de contacto inválido."},400);
  try {
    const ctx=await context(purchaseId); if("response" in ctx) return ctx.response;
    const encrypted=encryptTimeCapsuleDestination(parsed.data.destination);
    const {data,error}=await ctx.admin.from("time_capsule_delivery_recipients").insert({
      purchase_id:purchaseId,owner_id:ctx.user.id,channel:parsed.data.channel,
      destination_ciphertext:encrypted.ciphertext,destination_fingerprint:encrypted.fingerprint,
      display_name:parsed.data.displayName?.trim()||null,consent_confirmed_at:new Date().toISOString(),
      channel_ready:false
    }).select("id,channel,display_name,consent_confirmed_at,channel_ready,created_at").single();
    if(error?.code==="23505") return json({error:"Ese destinatario ya está agregado a la cápsula."},409);
    if(error||!data) return json({error:"No se pudo guardar el destinatario cifrado."},503);
    return json({recipient:{...data,channel_ready:false,delivery_state:"draft_only"},notice:"El destinatario quedó guardado cifrado como borrador. El canal todavía no está habilitado para entrega; no se creó ningún trabajo de envío."},201);
  } catch { return json({error:"No se pudo guardar el destinatario cifrado."},503); }
}
export async function DELETE(request:Request,{params}:{params:Promise<{purchaseId:string}>}) {
  const {purchaseId}=await params;
  if(!uuid.safeParse(purchaseId).success) return json({error:"Compra inválida."},400);
  let body:unknown;try{body=await readJsonBodyLimited(request,4096);}catch(e){return requestBodyErrorResponse(e)??json({error:"JSON inválido."},400);}
  const parsed=z.object({recipientId:uuid}).strict().safeParse(body);
  if(!parsed.success) return json({error:"Destinatario inválido."},400);
  try {
    const ctx=await context(purchaseId); if("response" in ctx) return ctx.response;
    const {data,error}=await ctx.admin.from("time_capsule_delivery_recipients").delete()
      .eq("id",parsed.data.recipientId).eq("purchase_id",purchaseId).eq("owner_id",ctx.user.id).select("id").maybeSingle();
    if(error) return json({error:"No se pudo eliminar el destinatario."},503);
    if(!data) return json({error:"No se encontró el destinatario."},404);
    return json({deleted:true});
  } catch { return json({error:"No se pudo eliminar el destinatario."},503); }
}
