import { NextResponse } from "next/server";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { qrPlateEligibility, qrPlateStoragePaths, qrPlateDestination, qrPlateMatchesDestination } from "@/lib/qr-plate";
import { getRuntimeEnv } from "@/lib/runtime-env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;
const execFileAsync = promisify(execFile);
const idSchema = z.string().uuid();
const NO_STORE = { "Cache-Control": "private, no-store, max-age=0, must-revalidate", Vary: "Cookie" };

type OwnerContext = {
  userId: string;
  admin: ReturnType<typeof createAdminClient>;
  memorial: { id: string; slug: string; user_id: string; order_id: string; youtube_video_id: string | null; youtube_video_privacy: string | null };
  order: { id: string };
  plan: { slug: string; plaques_count: number; includes_ai_video: boolean };
};

async function getOwnerContext(id: string): Promise<OwnerContext | NextResponse> {
  const userClient = await createClient();
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Iniciá sesión." }, { status: 401, headers: NO_STORE });
  const admin = createAdminClient();
  const { data: memorial, error: memorialError } = await admin.from("memorials")
    .select("id,slug,user_id,order_id,youtube_video_id,youtube_video_privacy").eq("id", id).eq("user_id", user.id).maybeSingle();
  if (memorialError) return NextResponse.json({ error: "No se pudo verificar el homenaje." }, { status: 503, headers: NO_STORE });
  if (!memorial || memorial.user_id !== user.id || !memorial.order_id) {
    return NextResponse.json({ error: "No se encontró un homenaje propio vinculado a una orden." }, { status: 404, headers: NO_STORE });
  }
  const { data: order, error: orderError } = await admin.from("orders")
    .select("id,user_id,plan_id,status,amount_ars,paid_at,mp_payment_id,mp_provider_status")
    .eq("id", memorial.order_id).eq("user_id", user.id).maybeSingle();
  if (orderError) return NextResponse.json({ error: "No se pudo verificar el pago." }, { status: 503, headers: NO_STORE });
  const { data: plan, error: planError } = order ? await admin.from("plans")
    .select("slug,price_ars,plaques_count,includes_ai_video").eq("id", order.plan_id).maybeSingle() : { data: null, error: null };
  if (planError) return NextResponse.json({ error: "No se pudo verificar el plan." }, { status: 503, headers: NO_STORE });
  const eligibility = qrPlateEligibility({
    memorialUserId: memorial.user_id, memorialOrderId: memorial.order_id,
    order: order ? { id: order.id, userId: order.user_id, status: order.status,
      amountArs: Number(order.amount_ars), paidAt: order.paid_at,
      paymentId: order.mp_payment_id, providerStatus: order.mp_provider_status } : null,
    plan: plan ? { priceArs: Number(plan.price_ars), plaquesCount: Number(plan.plaques_count) } : null
  });
  if (eligibility === "owner_mismatch") return NextResponse.json({ error: "La orden no corresponde al titular." }, { status: 403, headers: NO_STORE });
  if (eligibility === "payment_unverified") return NextResponse.json({ error: "La placa requiere un pago aprobado." }, { status: 409, headers: NO_STORE });
  if (eligibility) return NextResponse.json({ error: "El plan no incluye una placa disponible." }, { status: 403, headers: NO_STORE });
  return { userId: user.id, admin, memorial, order: order!, plan: plan! };
}

async function getDownloads(context: OwnerContext, row: Record<string, unknown>) {
  const geometry = row.geometry as { destination?: string } | null;
  const expected = qrPlateStoragePaths(context.order.id, context.memorial.id, geometry?.destination === "youtube" ? "v2" : "v1");
  if (row.storage_bucket !== "memorial-plates" || row.stl_path !== expected.stl || row.svg_path !== expected.svg) {
    throw new Error("PLATE_STORAGE_IDENTITY_MISMATCH");
  }
  const storage = context.admin.storage.from("memorial-plates");
  const [stl, svg] = await Promise.all([
    storage.createSignedUrl(String(row.stl_path), 60),
    storage.createSignedUrl(String(row.svg_path), 60)
  ]);
  if (stl.error || svg.error || !stl.data?.signedUrl || !svg.data?.signedUrl) {
    throw new Error("PLATE_SIGNED_URL_FAILED");
  }
  return {
    generated: true,
    plate: {
      createdAt: row.created_at, triangleCount: row.triangle_count,
      volumeMm3: Number(row.volume_mm3), qrMatrixModules: row.qr_matrix_modules,
      geometry: row.geometry
    },
    downloads: { stl: stl.data.signedUrl, svg: svg.data.signedUrl, expiresInSeconds: 60 }
  };
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) { const { id } = await params; 
  if (!idSchema.safeParse(id).success) return NextResponse.json({ error: "Homenaje inválido." }, { status: 400, headers: NO_STORE });
  try {
    const context = await getOwnerContext(id);
    if (context instanceof NextResponse) return context;
    const { data: row, error } = await context.admin.from("memorial_qr_plates")
      .select("*").eq("memorial_id", id).eq("order_id", context.order.id).maybeSingle();
    if (error) return NextResponse.json({ error: "No se pudo consultar la placa." }, { status: 503, headers: NO_STORE });
    const target = qrPlateDestination(context.plan.includes_ai_video, context.memorial.youtube_video_id, context.memorial.youtube_video_privacy);
    if (!row || !qrPlateMatchesDestination(row.geometry, target)) return NextResponse.json({ generated: false, awaitingVideo: target.kind === "pending" }, { headers: NO_STORE });
    return NextResponse.json(await getDownloads(context, row), { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: "No se pudo preparar la descarga privada." }, { status: 503, headers: NO_STORE });
  }
}

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) { const { id } = await params; 
  if (!idSchema.safeParse(id).success) return NextResponse.json({ error: "Homenaje inválido." }, { status: 400, headers: NO_STORE });
  let tempDir = "";
  try {
    const context = await getOwnerContext(id);
    if (context instanceof NextResponse) return context;
    const target = qrPlateDestination(context.plan.includes_ai_video, context.memorial.youtube_video_id, context.memorial.youtube_video_privacy);
    if (target.kind === "pending") return NextResponse.json({ error: "El video de YouTube debe estar disponible como no listado antes de generar su QR." }, { status: 409, headers: NO_STORE });
    const { data: existing, error: existingError } = await context.admin.from("memorial_qr_plates")
      .select("*").eq("memorial_id", context.memorial.id).eq("order_id", context.order.id).maybeSingle();
    if (existingError) return NextResponse.json({ error: "No se pudo consultar la placa existente." }, { status: 503, headers: NO_STORE });
    if (existing && qrPlateMatchesDestination(existing.geometry, target)) {
      try { return NextResponse.json(await getDownloads(context, existing), { headers: NO_STORE }); }
      catch { /* A missing private object is regenerated deterministically below. */ }
    }

    tempDir = await mkdtemp(join(tmpdir(), "inmemori-qr-owner-"));
    const { stdout } = await execFileAsync(process.env.PYTHON_BIN || "python3", [
      "workers/generate_qr_plate.py", "--slug", context.memorial.slug, "--output-dir", tempDir,
      "--public-origin", getRuntimeEnv("NEXT_PUBLIC_APP_URL") || "https://inmemori.ar",
      ...(target.kind === "youtube" ? ["--youtube-video-id", target.videoId] : [])
    ], { cwd: process.cwd(), timeout: 90000, maxBuffer: 1024 * 1024 });
    const generated = JSON.parse(stdout.trim()) as Record<string, any>;
    if (generated.validation?.watertight !== true || generated.validation?.manifold !== true ||
        generated.stl_size_bytes > 5 * 1024 * 1024 || generated.svg_size_bytes > 5 * 1024 * 1024 ||
        JSON.stringify(generated.validation?.bounds_mm) !== JSON.stringify([0,80,0,80,0,3.2]) ||
        generated.pause_z_mm !== 2.2 || generated.qr_error_correction !== "H") {
      throw new Error("GEOMETRY_VALIDATION_FAILED");
    }
    const [stl, svg] = await Promise.all([readFile(generated.stl_path), readFile(generated.svg_path)]);
    const paths = qrPlateStoragePaths(context.order.id, context.memorial.id, target.kind === "youtube" ? "v2" : "v1");
    const storage = context.admin.storage.from("memorial-plates");
    const [stlUpload, svgUpload] = await Promise.all([
      storage.upload(paths.stl, stl, { contentType: "model/stl", upsert: true, cacheControl: "0" }),
      storage.upload(paths.svg, svg, { contentType: "image/svg+xml", upsert: true, cacheControl: "0" })
    ]);
    if (stlUpload.error || svgUpload.error) throw new Error("PRIVATE_STORAGE_UPLOAD_FAILED");
    const record = {
      memorial_id: context.memorial.id, order_id: context.order.id, generated_by: context.userId,
      storage_bucket: "memorial-plates", stl_path: paths.stl, svg_path: paths.svg,
      payload_sha256: generated.payload_sha256, stl_sha256: generated.stl_sha256,
      svg_sha256: generated.svg_sha256, triangle_count: generated.validation.triangles,
      volume_mm3: generated.validation.volume_mm3, qr_matrix_modules: generated.qr_matrix_modules,
      geometry: {
        dimensions_mm: [80,80,3.2], corner_radius_mm: 3, base_z_mm: [0,2], relief_z_mm: [2,3.2],
        pause_z_mm: 2.2, quiet_zone_mm: 5, qr_error_correction: "H",
        domain: generated.domain, public_origin: generated.public_origin, destination: generated.destination, youtube_video_id: generated.youtube_video_id, plan_slug: context.plan.slug, entitled_plaques: context.plan.plaques_count,
        units: "mm", watertight: true, manifold: true
      }
    };
    const { data: saved, error: saveError } = await context.admin.from("memorial_qr_plates")
      .upsert(record, { onConflict: "memorial_id" }).select("*").single();
    if (saveError || !saved) throw new Error("PLATE_METADATA_SAVE_FAILED");
    return NextResponse.json(await getDownloads(context, saved), { status: 201, headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: "No se pudo generar y guardar la placa QR privada." }, { status: 503, headers: NO_STORE });
  } finally {
    if (tempDir) await rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
