import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MIME_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp"
};
const paramsSchema = z.string().uuid();

type RouteContext = { params: { id: string } };

export async function POST(request: Request, { params }: RouteContext) {
  let uploadedPath: string | null = null;
  let supabase: Awaited<ReturnType<typeof createClient>> | null = null;

  try {
    if (!paramsSchema.safeParse(params.id).success) {
      return NextResponse.json({ error: "Identificador de homenaje inválido." }, { status: 400 });
    }

    supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Iniciá sesión para cargar fotografías." }, { status: 401 });

    const { data: memorial, error: memorialError } = await supabase.from("memorials")
      .select("id")
      .eq("id", params.id)
      .eq("user_id", user.id)
      .eq("is_preview_draft", true)
      .eq("is_public", false)
      .maybeSingle();

    if (memorialError) return NextResponse.json({ error: "No se pudo verificar el homenaje." }, { status: 500 });
    if (!memorial) return NextResponse.json({ error: "No se encontró un borrador propio editable." }, { status: 404 });

    let formData: FormData;
    try { formData = await request.formData(); }
    catch { return NextResponse.json({ error: "No se recibió un formulario de archivos válido." }, { status: 400 }); }

    const file = formData.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "Seleccioná una fotografía." }, { status: 400 });
    const extension = MIME_EXTENSIONS[file.type];
    if (!extension) return NextResponse.json({ error: "Formato no permitido. Usá JPG, PNG o WebP." }, { status: 415 });
    if (file.size <= 0 || file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: "Cada fotografía debe pesar como máximo 5 MB." }, { status: 413 });
    }

    const { count, error: countError } = await supabase.from("media_items")
      .select("id", { count: "exact", head: true })
      .eq("memorial_id", params.id)
      .eq("owner_id", user.id)
      .eq("media_type", "photo");
    if (countError) return NextResponse.json({ error: "No se pudo comprobar el límite de fotografías." }, { status: 500 });
    if ((count ?? 0) >= 3) return NextResponse.json({ error: "Este homenaje ya tiene el máximo de 3 fotografías." }, { status: 409 });

    const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const isJpeg = file.type === "image/jpeg" && bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const isPng = file.type === "image/png" && bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
    const isWebp = file.type === "image/webp" && bytes.length >= 12 && String.fromCharCode.apply(null, Array.from(bytes.slice(0, 4))) === "RIFF" && String.fromCharCode.apply(null, Array.from(bytes.slice(8, 12))) === "WEBP";
    if (!isJpeg && !isPng && !isWebp) return NextResponse.json({ error: "El contenido del archivo no coincide con un JPG, PNG o WebP válido." }, { status: 415 });

    const storagePath = user.id + "/" + params.id + "/" + crypto.randomUUID() + "." + extension;
    const { error: uploadError } = await supabase.storage.from("memorial-uploads")
      .upload(storagePath, file, { contentType: file.type, cacheControl: "3600", upsert: false });
    if (uploadError) return NextResponse.json({ error: "No se pudo cargar la fotografía. Revisá el almacenamiento e intentá otra vez." }, { status: 500 });
    uploadedPath = storagePath;

    const { data: media, error: mediaError } = await supabase.from("media_items")
      .insert({
        memorial_id: params.id,
        owner_id: user.id,
        media_type: "photo",
        storage_path: storagePath,
        sort_order: count ?? 0
      })
      .select("id,storage_path,media_type,created_at")
      .single();

    if (mediaError) {
      await supabase.storage.from("memorial-uploads").remove([storagePath]);
      uploadedPath = null;
      if (mediaError.message.includes("MEMORIAL_PHOTO_LIMIT")) {
        return NextResponse.json({ error: "Este homenaje ya tiene el máximo de 3 fotografías." }, { status: 409 });
      }
      return NextResponse.json({ error: "La fotografía se cargó pero no pudo asociarse al homenaje." }, { status: 500 });
    }

    uploadedPath = null;
    return NextResponse.json({ media }, { status: 201 });
  } catch {
    if (uploadedPath && supabase) {
      await supabase.storage.from("memorial-uploads").remove([uploadedPath]);
    }
    return NextResponse.json({ error: "El servicio de fotografías no está disponible." }, { status: 503 });
  }
}
