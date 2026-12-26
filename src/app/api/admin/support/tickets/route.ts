import {NextResponse} from "next/server";
import {getAdminContext} from "@/lib/admin/server";

export const dynamic="force-dynamic";
export const revalidate=0;
const noStore={"Cache-Control":"private, no-store, max-age=0","Vary":"Cookie"};
const PAGE_SIZE=50;
const MAX_OFFSET=100_000;

export async function GET(request:Request){
  const context=await getAdminContext();
  if(!context)return NextResponse.json({error:"Acceso administrativo no autorizado."},{status:403,headers:noStore});
  const params=new URL(request.url).searchParams;
  const status=params.get("status")??"all";
  const rawOffset=params.get("offset")??"0";
  if(!["all","open","in_progress","waiting_user","resolved","closed"].includes(status))return NextResponse.json({error:"Filtro de estado inválido."},{status:400,headers:noStore});
  if(!/^\d{1,6}$/.test(rawOffset)||!Number.isSafeInteger(Number(rawOffset))||Number(rawOffset)>MAX_OFFSET)return NextResponse.json({error:"Paginación inválida."},{status:400,headers:noStore});
  const offset=Number(rawOffset);
  try{
    let query=context.admin.from("support_tickets").select("id,user_id,subject,category,status,created_at,updated_at,last_activity_at,profiles(full_name,email)").order("last_activity_at",{ascending:false}).order("id",{ascending:false}).range(offset,offset+PAGE_SIZE);
    if(status!=="all")query=query.eq("status",status);
    const {data:tickets,error}=await query;
    if(error)return NextResponse.json({error:"No se pudo consultar la bandeja de soporte."},{status:503,headers:noStore});
    const page=(tickets??[]).slice(0,PAGE_SIZE);
    const ids=page.map(ticket=>ticket.id);
    const {data:messages,error:messageError}=ids.length
      ?await context.admin.from("support_ticket_messages").select("id,ticket_id,sender_role,body,created_at").in("ticket_id",ids).order("created_at",{ascending:true}).order("id",{ascending:true})
      :{data:[],error:null};
    if(messageError)return NextResponse.json({error:"No se pudo consultar el historial de soporte."},{status:503,headers:noStore});
    const grouped=new Map<string,NonNullable<typeof messages>>();
    for(const message of messages??[])grouped.set(message.ticket_id,[...(grouped.get(message.ticket_id)??[]),message]);
    return NextResponse.json({
      tickets:page.map(ticket=>({...ticket,messages:grouped.get(ticket.id)??[]})),
      hasMore:(tickets??[]).length>PAGE_SIZE,
      nextOffset:offset+page.length
    },{headers:noStore});
  }catch{
    return NextResponse.json({error:"No se pudo consultar la bandeja de soporte."},{status:503,headers:noStore});
  }
}
