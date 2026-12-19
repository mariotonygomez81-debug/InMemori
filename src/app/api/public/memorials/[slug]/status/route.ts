import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { createPublicClient } from "@/lib/supabase/public";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(_request: Request, { params }: { params: { slug: string } }) {
  const slug = params.slug;
  const headers = { "Cache-Control": "no-store, max-age=0", "Vary": "Cookie" };
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) {
    return NextResponse.json({ published: false }, { status: 404, headers });
  }
  try {
    const supabase = createPublicClient();
    const { data, error } = await supabase.from("public_memorial_profiles").select("slug,published_at,photos").eq("slug", slug).maybeSingle();
    if (error || !data?.published_at) return NextResponse.json({ published: false }, { status: 404, headers });
    const { data: capsules, error: capsuleError } = await supabase.from("public_memorial_time_capsules")
      .select("released_at").eq("slug", slug).order("released_at", { ascending: true });
    if (capsuleError) return NextResponse.json({ error: "No se pudo verificar la vigencia del homenaje." }, { status: 503, headers });
    const dates = (capsules ?? []).map(item => item.released_at);
    if (!Array.isArray(data.photos)) return NextResponse.json({ error: "No se pudo verificar la galería pública." }, { status: 503, headers });
    const publicPhotos = data.photos as Array<{ path?: unknown; sort_order?: unknown }>;
    if (publicPhotos.some(photo => typeof photo.path !== "string" || !Number.isFinite(Number(photo.sort_order)))) {
      return NextResponse.json({ error: "No se pudo verificar la galería pública." }, { status: 503, headers });
    }
    const mediaManifest = publicPhotos
      .map(photo => ({ path: photo.path as string, sort_order: Number(photo.sort_order) }))
      .sort((a, b) => a.sort_order - b.sort_order || a.path.localeCompare(b.path));
    const mediaRevision = createHash("sha256").update(JSON.stringify(mediaManifest)).digest("hex");
    const capsuleRevision = dates.length + ":" + (dates[0] ?? "") + ":" + (dates[dates.length - 1] ?? "");
    const { data: condolenceSettings, error: condolenceError } = await supabase.from("public_memorial_condolence_settings")
      .select("revision").eq("slug",slug).maybeSingle();
    if (condolenceError || !condolenceSettings?.revision) return NextResponse.json({ error: "No se pudo verificar la vigencia del libro de condolencias." }, { status: 503, headers });
    return NextResponse.json({ published: true, slug: data.slug, capsuleRevision, condolenceRevision: condolenceSettings.revision, mediaRevision }, { headers });
  } catch {
    return NextResponse.json({ published: false }, { status: 503, headers });
  }
}
