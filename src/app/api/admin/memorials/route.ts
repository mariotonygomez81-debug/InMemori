import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/admin/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: Request) {
  const context = await getAdminContext();
  if (!context) return NextResponse.json({ error: "Acceso administrativo no autorizado." }, { status: 403 });
  const query = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 80).toLocaleLowerCase("es");
  try {
    const { data, error } = await context.admin.from("memorials")
      .select("id,user_id,order_id,slug,category,full_name,is_public,is_preview_draft,published_at,created_at")
      .order("created_at", { ascending: false }).limit(150);
    if (error) return NextResponse.json({ error: "No se pudieron consultar los homenajes." }, { status: 503 });
    const ids = Array.from(new Set((data ?? []).map(item => item.user_id)));
    const { data: owners, error: ownersError } = ids.length
      ? await context.admin.from("profiles").select("id,full_name").in("id", ids)
      : { data: [], error: null };
    if (ownersError) return NextResponse.json({ error: "No se pudieron consultar los titulares." }, { status: 503 });
    const byId = new Map((owners ?? []).map(owner => [owner.id, owner.full_name]));
    const memorials = (data ?? []).map(item => {
      const { user_id, order_id, ...safeItem } = item;
      return { ...safeItem, ownerName: byId.get(user_id) ?? "Titular" };
    }).filter(item => !query || [item.slug,item.full_name,item.ownerName,item.category].some(value => String(value ?? "").toLocaleLowerCase("es").includes(query)));
    return NextResponse.json({ memorials }, { headers: { "Cache-Control": "no-store, max-age=0", "Vary": "Cookie" } });
  } catch {
    return NextResponse.json({ error: "No se pudieron consultar los homenajes." }, { status: 503 });
  }
}
