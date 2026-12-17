import { NextResponse } from "next/server";
import { createPublicClient } from "@/lib/supabase/public";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(_request: Request, { params }: { params: { slug: string } }) {
  const slug = params.slug;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) {
    return NextResponse.json({ published: false }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  try {
    const supabase = createPublicClient();
    const { data, error } = await supabase.from("public_memorial_profiles").select("slug,published_at").eq("slug", slug).maybeSingle();
    if (error || !data?.published_at) return NextResponse.json({ published: false }, { status: 404, headers: { "Cache-Control": "no-store" } });
    return NextResponse.json({ published: true, slug: data.slug }, { headers: { "Cache-Control": "no-store, max-age=0", "Vary": "Cookie" } });
  } catch {
    return NextResponse.json({ published: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
