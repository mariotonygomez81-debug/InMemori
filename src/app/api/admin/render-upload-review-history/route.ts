import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminContext } from "@/lib/admin/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;
const uuid=z.string().uuid();
const noStore={"Cache-Control":"no-store, max-age=0","Vary":"Cookie"};

export async function GET(request:Request){
  const context=await getAdminContext();
  if(!context||context.access.access_level!=="superadmin")
    return NextResponse.json({error:"Esta operación requiere acceso superadministrador."},{status:403,headers:noStore});
  const params=new URL(request.url).searchParams;
  const reviewId=params.get("reviewId");
  const rawLimit=params.get("limit")??"25";
  const afterCreatedAt=params.get("afterCreatedAt");
  const afterEventId=params.get("afterEventId");
  if(!uuid.safeParse(reviewId).success||!/^(?:[1-9]|1[0-9]|2[0-5])$/.test(rawLimit)||
    ((afterCreatedAt===null)!==(afterEventId===null))||
    (afterCreatedAt!==null&&(!Number.isFinite(Date.parse(afterCreatedAt))||!uuid.safeParse(afterEventId).success)))
    return NextResponse.json({error:"La consulta histórica no es válida."},{status:400,headers:noStore});
  try{
    const {data,error}=await context.admin.rpc("list_render_storage_upload_review_events",{
      p_actor_id:context.user.id,p_review_id:reviewId,p_limit:Number(rawLimit)+1,
      p_after_created_at:afterCreatedAt,p_after_event_id:afterEventId
    });
    if(error||!Array.isArray(data))
      return NextResponse.json({error:"No se pudo consultar el historial de revisión."},{status:error?.message?.includes("SUPERADMIN_REQUIRED")?403:503,headers:noStore});
    const hasMore=data.length>Number(rawLimit);
    const events=data.slice(0,Number(rawLimit));
    const last=events.at(-1);
    return NextResponse.json({events,hasMore,nextCursor:hasMore&&last?{createdAt:last.created_at,eventId:last.event_id}:null},{headers:noStore});
  }catch{
    return NextResponse.json({error:"No se pudo consultar el historial de revisión."},{status:503,headers:noStore});
  }
}
