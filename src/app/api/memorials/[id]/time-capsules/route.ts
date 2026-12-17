import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  isTimeCapsuleEligible,timeCapsuleConsentSchema,timeCapsuleCreateSchema,
  timeCapsuleUpdateSchema,validateUnlockDate
} from "@/lib/time-capsules";

export const dynamic = "force-dynamic";
export const revalidate = 0;
type Context = { admin: ReturnType<typeof createAdminClient>; user: { id: string }; memorial: { id: string; user_id: string; order_id: string | null; is_public: boolean; is_preview_draft: boolean; published_at: string | null } };
const idSchema = z.string().uuid();
const json = (body: unknown, status=200) => NextResponse.json(body,{status,headers:{"Cache-Control":"no-store, max-age=0","Pragma":"no-cache","Vary":"Cookie"}});
async function ownerContext(memorialId: string): Promise<{context?:Context;response?:NextResponse}> {
  const session=await createClient();
  const {data:{user},error}=await session.auth.getUser();
  if(error || !user) return {response:json({error:"Iniciá sesión para administrar tus cápsulas."},401)};
  const admin=createAdminClient();
  const {data:memorial,error:memorialError}=await admin.from("memorials")
    .select("id,user_id,order_id,is_public,is_preview_draft,published_at")
    .eq("id",memorialId).eq("user_id",user.id).maybeSingle();
  if(memorialError) return {response:json({error:"No se pudo verificar el homenaje."},503)};
  if(!memorial) return {response:json({error:"No se encontró el homenaje propio."},404)};
  if(!memorial.order_id) return {response:json({error:"Las cápsulas del tiempo están incluidas en el plan Legado Familiar."},403)};
  const {data:order,error:orderError}=await admin.from("orders")
    .select("id,status,paid_at,mp_payment_id,mp_provider_status,amount_ars,plan_id")
    .eq("id",memorial.order_id).eq("user_id",user.id).maybeSingle();
  if(orderError) return {response:json({error:"No se pudo verificar la orden."},503)};
  if(!order) return {response:json({error:"La orden asociada no está disponible."},403)};
  const {data:plan,error:planError}=await admin.from("plans").select("slug,price_ars,features").eq("id",order.plan_id).maybeSingle();
  if(planError) return {response:json({error:"No se pudo verificar el plan."},503)};
  const features=plan?.features && typeof plan.features==="object" ? plan.features as Record<string,unknown> : {};
  if(!isTimeCapsuleEligible({
    orderStatus:order.status,paidAt:order.paid_at,paymentId:order.mp_payment_id,
    providerStatus:order.mp_provider_status,orderAmount:Number(order.amount_ars),
    planSlug:plan?.slug ?? null,planPrice:plan ? Number(plan.price_ars) : null,
    featureEnabled:features.time_capsule===true
  })) return {response:json({error:"Las cápsulas del tiempo requieren una orden Legado Familiar con pago aprobado y precio verificado."},403)};
  return {context:{admin,user,memorial}};
}
async function recordEvent(ctx:Context,capsuleId:string|null,eventType:string,eventData:Record<string,unknown>={}) {
  const {error}=await ctx.admin.from("time_capsule_events").insert({
    capsule_id:capsuleId,memorial_id:ctx.memorial.id,owner_id:ctx.user.id,event_type:eventType,event_data:eventData
  });
  if(error) throw error;
}
export async function GET(_request:Request,{params}:{params:{id:string}}) {
  if(!idSchema.safeParse(params.id).success) return json({error:"Identificador inválido."},400);
  try {
    const result=await ownerContext(params.id); if(result.response) return result.response;
    const ctx=result.context!;
    const {data,error}=await ctx.admin.from("time_capsules")
      .select("id,title,message,unlock_date,release_status,public_release_enabled,public_consent_at,released_at,created_at,updated_at")
      .eq("memorial_id",ctx.memorial.id).eq("owner_id",ctx.user.id).order("unlock_date",{ascending:true});
    if(error) return json({error:"No se pudieron consultar las cápsulas."},503);
    return json({capsules:data ?? [],published:Boolean(ctx.memorial.is_public && !ctx.memorial.is_preview_draft && ctx.memorial.published_at)});
  } catch { return json({error:"No se pudieron consultar las cápsulas."},503); }
}
export async function POST(request:Request,{params}:{params:{id:string}}) {
  if(!idSchema.safeParse(params.id).success) return json({error:"Identificador inválido."},400);
  let body:unknown; try{body=await request.json();}catch{return json({error:"JSON inválido."},400);}
  const parsed=timeCapsuleCreateSchema.safeParse(body);
  if(!parsed.success) return json({error:"Título, mensaje o fecha de apertura inválidos."},400);
  const dateError=validateUnlockDate(parsed.data.unlockDate);
  if(dateError) return json({error:dateError},400);
  try {
    const result=await ownerContext(params.id); if(result.response) return result.response;
    const ctx=result.context!;
    const {count,error:countError}=await ctx.admin.from("time_capsules").select("id",{count:"exact",head:true}).eq("memorial_id",ctx.memorial.id).eq("owner_id",ctx.user.id);
    if(countError) return json({error:"No se pudo verificar el límite de cápsulas."},503);
    if((count ?? 0)>=10) return json({error:"Cada homenaje puede tener hasta 10 cápsulas."},409);
    const {data,error}=await ctx.admin.from("time_capsules").insert({
      memorial_id:ctx.memorial.id,owner_id:ctx.user.id,title:parsed.data.title,message:parsed.data.message,
      unlock_date:parsed.data.unlockDate,release_status:"locked",public_release_enabled:false
    }).select("id,title,message,unlock_date,release_status,public_release_enabled,public_consent_at,released_at,created_at,updated_at").single();
    if(error || !data) return json({error:"No se pudo guardar la cápsula."},503);
    await recordEvent(ctx,data.id,"created");
    return json({capsule:data},201);
  } catch { return json({error:"No se pudo guardar la cápsula."},503); }
}
export async function PATCH(request:Request,{params}:{params:{id:string}}) {
  if(!idSchema.safeParse(params.id).success) return json({error:"Identificador inválido."},400);
  let body:unknown; try{body=await request.json();}catch{return json({error:"JSON inválido."},400);}
  try {
    const result=await ownerContext(params.id); if(result.response) return result.response;
    const ctx=result.context!;
    const consent=timeCapsuleConsentSchema.safeParse(body);
    if(consent.success) {
      const capsuleId=(body as {capsuleId?:unknown}).capsuleId;
      if(typeof capsuleId!=="string" || !idSchema.safeParse(capsuleId).success) return json({error:"Cápsula inválida."},400);
      const {data:capsule,error}=await ctx.admin.from("time_capsules").select("id,release_status").eq("id",capsuleId).eq("memorial_id",ctx.memorial.id).eq("owner_id",ctx.user.id).maybeSingle();
      if(error || !capsule) return json({error:"No se encontró la cápsula."},404);
      if(consent.data.enabled) {
        const isPublished=ctx.memorial.is_public && !ctx.memorial.is_preview_draft && Boolean(ctx.memorial.published_at);
        const {data:publication,error:publicationError}=await ctx.admin.from("memorial_publications").select("revoked_at").eq("memorial_id",ctx.memorial.id).eq("owner_id",ctx.user.id).maybeSingle();
        if(publicationError) return json({error:"No se pudo verificar la publicación."},503);
        if(!isPublished || !publication || publication.revoked_at) return json({error:"Publicá primero el homenaje para autorizar la publicación de la cápsula."},409);
        const {error:updateError}=await ctx.admin.from("time_capsules").update({
          public_release_enabled:true,public_consent_at:new Date().toISOString(),
          release_status:capsule.release_status==="released"?"released":"locked"
        }).eq("id",capsuleId).eq("owner_id",ctx.user.id);
        if(updateError) throw updateError;
        await recordEvent(ctx,capsuleId,"public_consent_granted");
        const {error:releaseError}=await ctx.admin.rpc("release_due_time_capsules",{p_limit:100});
        if(releaseError) throw releaseError;
      } else {
        const {error:updateError}=await ctx.admin.from("time_capsules").update({
          public_release_enabled:false,public_consent_at:null,release_status:"withdrawn"
        }).eq("id",capsuleId).eq("owner_id",ctx.user.id);
        if(updateError) throw updateError;
        await recordEvent(ctx,capsuleId,"public_consent_withdrawn");
      }
      return json({updated:true});
    }
    const parsed=timeCapsuleUpdateSchema.safeParse(body);
    if(!parsed.success) return json({error:"Datos de edición inválidos."},400);
    if(parsed.data.unlockDate){const dateError=validateUnlockDate(parsed.data.unlockDate);if(dateError)return json({error:dateError},400);}
    const capsuleId=(body as {capsuleId?:unknown}).capsuleId;
    if(typeof capsuleId!=="string" || !idSchema.safeParse(capsuleId).success) return json({error:"Cápsula inválida."},400);
    const {data:existing,error:existingError}=await ctx.admin.from("time_capsules").select("release_status").eq("id",capsuleId).eq("memorial_id",ctx.memorial.id).eq("owner_id",ctx.user.id).maybeSingle();
    if(existingError || !existing) return json({error:"No se encontró la cápsula."},404);
    if(existing.release_status==="released") return json({error:"Una cápsula liberada no se puede modificar. Retirá su consentimiento y creá otra si necesitás corregirla."},409);
    const {data,error}=await ctx.admin.from("time_capsules").update({
      ...(parsed.data.title!==undefined?{title:parsed.data.title}:{}),
      ...(parsed.data.message!==undefined?{message:parsed.data.message}:{}),
      ...(parsed.data.unlockDate!==undefined?{unlock_date:parsed.data.unlockDate}:{})
    }).eq("id",capsuleId).eq("owner_id",ctx.user.id)
      .select("id,title,message,unlock_date,release_status,public_release_enabled,public_consent_at,released_at,created_at,updated_at").single();
    if(error || !data) throw error ?? new Error("UPDATE_FAILED");
    await recordEvent(ctx,capsuleId,"updated");
    return json({capsule:data});
  } catch { return json({error:"No se pudo actualizar la cápsula."},503); }
}
export async function DELETE(request:Request,{params}:{params:{id:string}}) {
  if(!idSchema.safeParse(params.id).success) return json({error:"Identificador inválido."},400);
  let body:unknown;try{body=await request.json();}catch{return json({error:"Indicá la cápsula que querés eliminar."},400);}
  const capsuleId=(body as {capsuleId?:unknown})?.capsuleId;
  if(typeof capsuleId!=="string" || !idSchema.safeParse(capsuleId).success) return json({error:"Cápsula inválida."},400);
  try {
    const result=await ownerContext(params.id);if(result.response)return result.response;
    const ctx=result.context!;
    const {data:capsule,error:readError}=await ctx.admin.from("time_capsules").select("id").eq("id",capsuleId).eq("memorial_id",ctx.memorial.id).eq("owner_id",ctx.user.id).maybeSingle();
    if(readError || !capsule)return json({error:"No se encontró la cápsula."},404);
    await recordEvent(ctx,capsuleId,"deleted");
    const {error}=await ctx.admin.from("time_capsules").delete().eq("id",capsuleId).eq("owner_id",ctx.user.id);
    if(error)throw error;
    return json({deleted:true});
  } catch {return json({error:"No se pudo eliminar la cápsula."},503);}
}
