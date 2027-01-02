import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const json = (body: unknown, status = 200) => NextResponse.json(body, {
  status,
  headers: { "Cache-Control": "no-store, max-age=0", Pragma: "no-cache" }
});

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) {
    return json({ error: "Homenaje inválido." }, 400);
  }

  try {
    const admin = createAdminClient();
    const { data, error } = await admin.from("public_memorial_time_capsule_media")
      .select("title,unlock_date,mime_type,byte_size,created_at,storage_path")
      .eq("slug", slug)
      .order("created_at", { ascending: true });

    if (error || !Array.isArray(data)) {
      return json({ error: "No se pudieron consultar los recuerdos multimedia publicados." }, 503);
    }

    const attachments = [];
    for (const item of data) {
      const { data: signed, error: signedError } = await admin.storage
        .from("time-capsule-media")
        .createSignedUrl(item.storage_path, 60);
      if (signedError || !signed?.signedUrl) {
        return json({ error: "No se pudo preparar un acceso multimedia temporal." }, 503);
      }
      attachments.push({
        title: item.title,
        unlock_date: item.unlock_date,
        mime_type: item.mime_type,
        byte_size: item.byte_size,
        created_at: item.created_at,
        url: signed.signedUrl,
        expires_in_seconds: 60
      });
    }

    return json({ attachments });
  } catch {
    return json({ error: "No se pudieron consultar los recuerdos multimedia publicados." }, 503);
  }
}
