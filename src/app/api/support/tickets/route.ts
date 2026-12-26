import {NextResponse} from "next/server";
import {z} from "zod";
import {createClient} from "@/lib/supabase/server";
import {createAdminClient} from "@/lib/supabase/admin";
import {isCrossSiteMutation} from "@/lib/security/csrf";
import {readJsonBodyLimited,requestBodyErrorResponse} from "@/lib/security/request-body-limit";

export const dynamic="force-dynamic";
export const revalidate=0;
const noStore={"Cache-Control":"private, no-store, max-age=0","Vary":"Cookie"};
const PAGE_SIZE=50;
const MAX_OFFSET=100_000;
const schema=z.object({subject:z.string().trim().min(4).max(120),category:z.enum(["account","stories","orders","payments","technical","other"]),body:z.string().trim().min(1).max(5000)}).strict();

export async function GET(request:Request){
  const session=await createClient();
  const {data:{user},error}=await session.auth.getUser();
  if(error||!user)return NextResponse.json({error:"Iniciá sesión para consultar tus solicitudes."},{status:401,headers:noStore});
  const rawOffset=new URL(request.url).searchParams.get("offset")??"0";
  if(!/^\d{1,6}$/.test(rawOffset)||!Number.isSafeInteger(Number(rawOffset))||Number(rawOffset)>MAX_OFFSET)return NextResponse.json({error:"Paginación inválida."},{status:400,headers:noStore});
  const offset=Number(rawOffset);
  try{
    const admin=createAdminClient();
    const {data:tickets,error:ticketError}=await admin.from("support_tickets").select("id,subject,category,status,created_at,updated_at,last_activity_at").eq("user_id",user.id).order("last_activity_at",{ascending:false}).order("id",{ascending:false}).range(offset,offset+PAGE_SIZE);
    if(ticketError)return NextResponse.json({error:"No se pudieron consultar tus solicitudes."},{status:503,headers:noStore});
    const page=(tickets??[]).slice(0,PAGE_SIZE);
    const ids=page.map(ticket=>ticket.id);
    const {data:messages,error:messageError}=ids.length
      ?await admin.from("support_ticket_messages").select("id,ticket_id,sender_role,body,created_at").in("ticket_id",ids).order("created_at",{ascending:true}).order("id",{ascending:true})
      :{data:[],error:null};
    if(messageError)return NextResponse.json({error:"No se pudo consultar el historial de mensajes."},{status:503,headers:noStore});
    const grouped=new Map<string,NonNullable<typeof messages>>();
    for(const message of messages??[])grouped.set(message.ticket_id,[...(grouped.get(message.ticket_id)??[]),message]);
    return NextResponse.json({
      tickets:page.map(ticket=>({...ticket,messages:grouped.get(ticket.id)??[]})),
      hasMore:(tickets??[]).length>PAGE_SIZE,
      nextOffset:offset+page.length
    },{headers:noStore});
  }catch{
    return NextResponse.json({error:"El centro de soporte no está disponible."},{status:503,headers:noStore});
  }
}

export async function POST(request:Request){
  if(isCrossSiteMutation(request))return NextResponse.json({error:"Solicitud no autorizada."},{status:403,headers:noStore});
  const session=await createClient();
  const {data:{user},error}=await session.auth.getUser();
  if(error||!user)return NextResponse.json({error:"Iniciá sesión para crear una solicitud."},{status:401,headers:noStore});
  let raw:unknown;
  try{raw=await readJsonBodyLimited(request,8192);}
  catch(e){return requestBodyErrorResponse(e)??NextResponse.json({error:"Solicitud inválida."},{status:400,headers:noStore});}
  const parsed=schema.safeParse(raw);
  if(!parsed.success)return NextResponse.json({error:"Revisá el asunto, la categoría y el mensaje."},{status:400,headers:noStore});
  try{
    const {data,error:rpcError}=await createAdminClient().rpc("create_support_ticket",{p_user_id:user.id,p_subject:parsed.data.subject,p_category:parsed.data.category,p_body:parsed.data.body});
    if(rpcError||typeof data!=="string")return NextResponse.json({error:"No se pudo registrar la solicitud."},{status:503,headers:noStore});
    return NextResponse.json({ticketId:data},{status:201,headers:noStore});
  }catch{
    return NextResponse.json({error:"No se pudo registrar la solicitud."},{status:503,headers:noStore});
  }
}
