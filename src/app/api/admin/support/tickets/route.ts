import {NextResponse} from "next/server";
import {getAdminContext} from "@/lib/admin/server";
import {buildSupportSubjectPattern,normalizeSupportSubjectQuery} from "@/lib/support/search";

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
  const category=params.get("category")??"all";
  const categories=["all","account","stories","orders","payments","technical","other"];
  const search=normalizeSupportSubjectQuery(params.get("q"));
  if(search.invalid)return NextResponse.json({error:"Búsqueda inválida."},{status:400,headers:noStore});
  const rawOffset=params.get("offset")??"0";
  if(!["all","open","in_progress","waiting_user","resolved","closed"].includes(status))return NextResponse.json({error:"Filtro de estado inválido."},{status:400,headers:noStore});
  if(!categories.includes(category))return NextResponse.json({error:"Filtro de tema inválido."},{status:400,headers:noStore});
  if(!/^\d{1,6}$/.test(rawOffset)||!Number.isSafeInteger(Number(rawOffset))||Number(rawOffset)>MAX_OFFSET)return NextResponse.json({error:"Paginación inválida."},{status:400,headers:noStore});
  const offset=Number(rawOffset);
  try{
    let query=context.admin.from("support_tickets").select("id,user_id,subject,category,status,created_at,updated_at,last_activity_at,profiles(full_name,email)");
    if(status!=="all")query=query.eq("status",status);
    if(category!=="all")query=query.eq("category",category);
    if(search.query)query=query.ilike("subject",buildSupportSubjectPattern(search.query));
    const {data:tickets,error}=await query.order("last_activity_at",{ascending:false}).order("id",{ascending:false}).range(offset,offset+PAGE_SIZE);
    if(error)return NextResponse.json({error:"No se pudo consultar la bandeja de soporte."},{status:503,headers:noStore});
    const page=(tickets??[]).slice(0,PAGE_SIZE);
    const ids=page.map(ticket=>ticket.id);
    return NextResponse.json({
      tickets:page,
      hasMore:(tickets??[]).length>PAGE_SIZE,
      nextOffset:offset+page.length
    },{headers:noStore});
  }catch{
    return NextResponse.json({error:"No se pudo consultar la bandeja de soporte."},{status:503,headers:noStore});
  }
}
