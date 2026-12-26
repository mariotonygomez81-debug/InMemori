import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;
const PAGE_SIZE = 50;
const querySchema = z.object({
  offset: z.coerce.number().int().min(0).max(100000).default(0)
});

export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store, max-age=0, must-revalidate", "Vary": "Cookie" };
  try {
    const url = new URL(request.url);
    const parsed = querySchema.safeParse({ offset: url.searchParams.get("offset") ?? 0 });
    if (!parsed.success) return NextResponse.json({ error: "Página inválida." }, { status: 400, headers });
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError) return NextResponse.json({ error: "No se pudo verificar la sesión." }, { status: 503, headers });
    if (!user) return NextResponse.json({ error: "Iniciá sesión." }, { status: 401, headers });
    const offset = parsed.data.offset;
    const { data, error } = await supabase.from("memorials")
      .select("id,order_id,slug,category,story_purpose,life_status,full_name,birth_date,death_date,epitaph,created_at,archived_at,is_preview_draft,is_public,published_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + PAGE_SIZE);
    if (error || !data) return NextResponse.json({ error: "No se pudo cargar la biblioteca." }, { status: 503, headers });
    const hasMore = data.length > PAGE_SIZE;
    const stories = data.slice(0, PAGE_SIZE);
    return NextResponse.json({ stories, page: { offset, limit: PAGE_SIZE, hasMore, nextOffset: hasMore ? offset + PAGE_SIZE : null } }, { headers });
  } catch {
    return NextResponse.json({ error: "La biblioteca no está disponible." }, { status: 503, headers });
  }
}
