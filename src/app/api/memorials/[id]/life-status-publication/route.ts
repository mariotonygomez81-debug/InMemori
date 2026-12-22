import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { readJsonBodyLimited, requestBodyErrorResponse } from "@/lib/security/request-body-limit";
import { createAdminClient } from "@/lib/supabase/admin";
const schema=z.object({consent:z.literal(true),consentVersion:z.literal("inmemori-life-status-v1")}).strict();
type C={params: Promise<{ id: string }>};
async function context(id:string){
 if(!z.string().uuid().safeParse(id).success)return {response:NextResponse.json({error:"Identificador inválido."},{status:400})};
 const session=await createClient();const {data:{user},error}=await session.auth.getUser();
 if(error||!user)return {response:NextResponse.json({error:"Iniciá sesión para administrar este consentimiento."},{status:401})};
 const admin=createAdminClient();
 const {data:m,error:me}=await admin.from("memorials").select("id,user_id,life_status,is_public,is_preview_draft").eq("id",id).eq("user_id",user.id).maybeSingle();
 if(me)return {response:NextResponse.json({error:"No se pudo verificar la historia."},{status:503})};
 if(!m)return {response:NextResponse.json({error:"No se encontró la historia propia."},{status:404})};
 const {data:p,error:pe}=await admin.from("memorial_publications").select("show_life_status,life_status_consent_version,life_status_consent_at,revoked_at").eq("memorial_id",id).eq("owner_id",user.id).maybeSingle();
 if(pe)return {response:NextResponse.json({error:"No se pudo verificar el consentimiento."},{status:503})};
 if(!m.is_public||m.is_preview_draft||!p||p.revoked_at)return {response:NextResponse.json({error:"La historia debe estar publicada para administrar este consentimiento."},{status:409})};
 return {admin,user,memorial:m,publication:p};
}
export async function GET(_r:Request,{params}:C){const { id } = await params;  const { id } = await params; try{const c=await context(id);if("response" in c)return c.response;return NextResponse.json({enabled:c.publication.show_life_status===true,lifeStatus:c.publication.show_life_status?c.memorial.life_status:null,consentAt:c.publication.life_status_consent_at},{headers:{"Cache-Control":"private, no-store","Vary":"Cookie"}});}catch{return NextResponse.json({error:"No se pudo consultar el consentimiento."},{status:503});}}
export async function POST(r:Request,{params}:C){const { id } = await params;  const { id } = await params; try{const c=await context(id);if("response" in c)return c.response;let b:unknown;try{b=await readJsonBodyLimited(r,2048);}catch(e){return requestBodyErrorResponse(e)??NextResponse.json({error:"Confirmación inválida."},{status:400});}const p=schema.safeParse(b);if(!p.success)return NextResponse.json({error:"Se requiere consentimiento explícito para publicar el estado vital."},{status:400});if(!["alive","deceased"].includes(c.memorial.life_status))return NextResponse.json({error:"El estado vital no está especificado y no puede publicarse."},{status:409});const {data,error}=await c.admin.rpc("set_memorial_life_status_publication_consent",{p_memorial_id:id,p_owner_id:c.user.id,p_consent_version:p.data.consentVersion});if(error||(data as {enabled?:boolean}|null)?.enabled!==true)return NextResponse.json({error:"No se pudo registrar el consentimiento."},{status:503});return NextResponse.json({enabled:true,lifeStatus:c.memorial.life_status},{headers:{"Cache-Control":"no-store"}});}catch{return NextResponse.json({error:"No se pudo registrar el consentimiento."},{status:503});}}
export async function DELETE(_r:Request,{params}:C){const { id } = await params;  const { id } = await params; try{const c=await context(id);if("response" in c)return c.response;const {data,error}=await c.admin.rpc("revoke_memorial_life_status_publication_consent",{p_memorial_id:id,p_owner_id:c.user.id});if(error||(data as {enabled?:boolean}|null)?.enabled!==false)return NextResponse.json({error:"No se pudo revocar el consentimiento."},{status:503});return NextResponse.json({enabled:false,lifeStatus:null},{headers:{"Cache-Control":"no-store"}});}catch{return NextResponse.json({error:"No se pudo revocar el consentimiento."},{status:503});}}
