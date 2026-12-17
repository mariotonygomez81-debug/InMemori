import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export async function POST(request:Request) {
  const secret=process.env.INMEMORI_CRON_SECRET;
  const authorization=request.headers.get("authorization") || "";
  const supplied=authorization.startsWith("Bearer ")?authorization.slice(7):"";
  if(!secret || supplied.length!==secret.length ||
    !timingSafeEqual(Buffer.from(supplied),Buffer.from(secret))) {
    return NextResponse.json({error:"No autorizado."},{status:401,headers:{"Cache-Control":"no-store"}});
  }
  try {
    const admin=createAdminClient();
    const {data,error}=await admin.rpc("release_due_time_capsules",{p_limit:500});
    if(error) throw error;
    const releasedCount=Number(data?.released_count ?? 0);
    return NextResponse.json({ok:true,releasedCount},{headers:{"Cache-Control":"no-store, max-age=0"}});
  } catch {
    return NextResponse.json({error:"No se pudo ejecutar la liberación programada."},{status:503,headers:{"Cache-Control":"no-store"}});
  }
}
