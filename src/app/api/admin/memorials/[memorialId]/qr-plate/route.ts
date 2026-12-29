import { NextResponse } from "next/server";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { getAdminContext } from "@/lib/admin/server";
import { qrPlateEligibility, qrPlateStoragePaths, qrPlateDestination, qrPlateMatchesDestination } from "@/lib/qr-plate";
import { getRuntimeEnv } from "@/lib/runtime-env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;
const execFileAsync = promisify(execFile);
const idSchema = z.string().uuid();
const NO_STORE = { "Cache-Control": "no-store, max-age=0", Vary: "Cookie" };
type Context = Awaited<ReturnType<typeof getAdminContext>>;

async function resolvePaidMemorial(context: NonNullable<Context>, memorialId: string) {
  const { data: memorial, error: memorialError } = await context.admin.from("memorials")
    .select("id,slug,user_id,order_id,youtube_video_id,youtube_video_privacy").eq("id", memorialId).maybeSingle();
  if (memorialError) throw new Error("MEMORIAL_LOOKUP_FAILED");
  if (!memorial || !memorial.order_id) throw new Error("MEMORIAL_NOT_ORDER_BACKED");
  const { data: order, error: orderError } = await context.admin.from("orders")
    .select("id,user_id,plan_id,status,amount_ars,paid_at,mp_payment_id,mp_provider_status")
    .eq("id", memorial.order_id).maybeSingle();
  if (orderError || !order) throw new Error("ORDER_OWNER_MISMATCH");
  const { data: plan, error: planError } = await context.admin.from("plans")
    .select("slug,price_ars,plaques_count,includes_ai_video").eq("id", order.plan_id).maybeSingle();
  if (planError) throw new Error("ORDER_PLAN_MISMATCH");
  const eligibility = qrPlateEligibility({
    memorialUserId: memorial.user_id, memorialOrderId: memorial.order_id,
    order: { id: order.id, userId: order.user_id, status: order.status,
      amountArs: Number(order.amount_ars), paidAt: order.paid_at,
      paymentId: order.mp_payment_id, providerStatus: order.mp_provider_status },
    plan: plan ? { priceArs: Number(plan.price_ars), plaquesCount: Number(plan.plaques_count) } : null
  });
  if (eligibility === "owner_mismatch") throw new Error("ORDER_OWNER_MISMATCH");
  if (eligibility === "payment_unverified") throw new Error("ORDER_PAYMENT_NOT_VERIFIED");
  if (eligibility) throw new Error("ORDER_PLAN_MISMATCH");
  return { memorial, order, plan: plan! };
}

async function signedArtifacts(context: NonNullable<Context>, row: Record<string, any>) {
  const storage = context.admin.storage.from("memorial-plates");
  const [stl, svg] = await Promise.all([
    storage.createSignedUrl(row.stl_path, 60),
    storage.createSignedUrl(row.svg_path, 60)
  ]);
  if (stl.error || svg.error || !stl.data?.signedUrl || !svg.data?.signedUrl) {
    throw new Error("PLATE_SIGNED_URL_FAILED");
  }
  return {
    generated: true,
    plate: {
      createdAt: row.created_at, triangleCount: row.triangle_count,
      volumeMm3: Number(row.volume_mm3), qrMatrixModules: row.qr_matrix_modules,
      geometry: row.geometry, stlSha256: row.stl_sha256, svgSha256: row.svg_sha256
    },
    downloads: { stl: stl.data.signedUrl, svg: svg.data.signedUrl, expiresInSeconds: 60 }
  };
}

type RouteParams = { params: Promise<{ memorialId: string }> };

export async function GET(_request: Request, { params }: RouteParams) {
  const { memorialId } = await params;
  if (!idSchema.safeParse(memorialId).success) return NextResponse.json({ error: "Memorial inválido." }, { status: 400, headers: NO_STORE });
  const context = await getAdminContext();
  if (!context) return NextResponse.json({ error: "Acceso administrativo no autorizado." }, { status: 403, headers: NO_STORE });
  try {
    const { memorial, plan } = await resolvePaidMemorial(context, memorialId);
    const target = qrPlateDestination(plan.includes_ai_video, memorial.youtube_video_id, memorial.youtube_video_privacy);
    const { data: row, error } = await context.admin.from("memorial_qr_plates")
      .select("*").eq("memorial_id", memorialId).maybeSingle();
    if (error) return NextResponse.json({ error: "No se pudo consultar el estado de la placa." }, { status: 503, headers: NO_STORE });
    if (!row || !qrPlateMatchesDestination(row.geometry, target)) return NextResponse.json({ generated: false, awaitingVideo: target.kind === "pending" }, { headers: NO_STORE });
    return NextResponse.json(await signedArtifacts(context, row), { headers: NO_STORE });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message === "MEMORIAL_NOT_ORDER_BACKED" ? 404 :
      message === "ORDER_PAYMENT_NOT_VERIFIED" ? 409 :
      message === "ORDER_OWNER_MISMATCH" ? 403 : 503;
    return NextResponse.json({ error: status === 409 ? "La placa requiere una orden con pago aprobado." :
      status === 403 ? "La orden no corresponde al titular del homenaje." :
      status === 404 ? "El homenaje no está vinculado a una orden." :
      "No se pudo verificar la elegibilidad de la placa." }, { status, headers: NO_STORE });
  }
}

export async function POST(_request: Request, { params }: RouteParams) {
  const { memorialId } = await params;
  if (!idSchema.safeParse(memorialId).success) return NextResponse.json({ error: "Memorial inválido." }, { status: 400, headers: NO_STORE });
  const context = await getAdminContext();
  if (!context) return NextResponse.json({ error: "Acceso administrativo no autorizado." }, { status: 403, headers: NO_STORE });
  let tempDir = "";
  try {
    const { memorial, order, plan } = await resolvePaidMemorial(context, memorialId);
    const target = qrPlateDestination(plan.includes_ai_video, memorial.youtube_video_id, memorial.youtube_video_privacy);
    if (target.kind === "pending") return NextResponse.json({ error: "El video de YouTube debe estar disponible como no listado antes de generar su QR." }, { status: 409, headers: NO_STORE });
    const { data: existing, error: existingError } = await context.admin.from("memorial_qr_plates")
      .select("*").eq("memorial_id", memorial.id).maybeSingle();
    if (existingError) return NextResponse.json({ error: "No se pudo consultar la placa existente." }, { status: 503, headers: NO_STORE });
    if (existing && qrPlateMatchesDestination(existing.geometry, target)) {
      try { return NextResponse.json(await signedArtifacts(context, existing), { headers: NO_STORE }); }
      catch { /* Missing object: regenerate deterministically below. */ }
    }

    tempDir = await mkdtemp(join(tmpdir(), "inmemori-qr-"));
    const python = process.env.PYTHON_BIN || "python3";
    const { stdout } = await execFileAsync(python, [
      "workers/generate_qr_plate.py", "--slug", memorial.slug, "--output-dir", tempDir,
      "--public-origin", getRuntimeEnv("NEXT_PUBLIC_APP_URL") || "https://inmemori.ar",
      ...(target.kind === "youtube" ? ["--youtube-video-id", target.videoId] : [])
    ], { cwd: process.cwd(), timeout: 90000, maxBuffer: 1024 * 1024 });
    const generated = JSON.parse(stdout.trim()) as Record<string, any>;
    if (generated.validation?.watertight !== true || generated.validation?.manifold !== true ||
        generated.stl_size_bytes > 5 * 1024 * 1024 ||
        generated.svg_size_bytes > 5 * 1024 * 1024 ||
        JSON.stringify(generated.validation?.bounds_mm) !== JSON.stringify([0,80,0,80,0,3.2]) ||
        generated.pause_z_mm !== 2.2 || generated.qr_error_correction !== "H") {
      throw new Error("GEOMETRY_VALIDATION_FAILED");
    }
    const stl = await readFile(generated.stl_path);
    const svg = await readFile(generated.svg_path);
    const paths = qrPlateStoragePaths(order.id, memorial.id, target.kind === "youtube" ? "v2" : "v1");
    const stlPath = paths.stl;
    const svgPath = paths.svg;
    const storage = context.admin.storage.from("memorial-plates");
    const [stlUpload, svgUpload] = await Promise.all([
      storage.upload(stlPath, stl, { contentType: "model/stl", upsert: true, cacheControl: "0" }),
      storage.upload(svgPath, svg, { contentType: "image/svg+xml", upsert: true, cacheControl: "0" })
    ]);
    if (stlUpload.error || svgUpload.error) throw new Error("PRIVATE_STORAGE_UPLOAD_FAILED");

    const record = {
      memorial_id: memorial.id, order_id: order.id, generated_by: context.user.id,
      storage_bucket: "memorial-plates", stl_path: stlPath, svg_path: svgPath,
      payload_sha256: generated.payload_sha256, stl_sha256: generated.stl_sha256,
      svg_sha256: generated.svg_sha256, triangle_count: generated.validation.triangles,
      volume_mm3: generated.validation.volume_mm3, qr_matrix_modules: generated.qr_matrix_modules,
      geometry: {
        dimensions_mm: [80,80,3.2], corner_radius_mm: 3, base_z_mm: [0,2], relief_z_mm: [2,3.2],
        pause_z_mm: 2.2, quiet_zone_mm: 5, qr_error_correction: "H",
        domain: generated.domain, public_origin: generated.public_origin, destination: generated.destination, youtube_video_id: generated.youtube_video_id, plan_slug: plan.slug, entitled_plaques: plan.plaques_count,
        units: "mm", watertight: true, manifold: true
      }
    };
    const { data: saved, error: saveError } = await context.admin.from("memorial_qr_plates")
      .upsert(record, { onConflict: "memorial_id" }).select("*").single();
    if (saveError || !saved) throw new Error("PLATE_METADATA_SAVE_FAILED");
    return NextResponse.json(await signedArtifacts(context, saved), { status: 201, headers: NO_STORE });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message === "ORDER_PAYMENT_NOT_VERIFIED" ? 409 :
      message === "MEMORIAL_NOT_ORDER_BACKED" ? 404 :
      message === "ORDER_OWNER_MISMATCH" ? 403 : 503;
    return NextResponse.json({ error: status === 409 ? "La placa requiere una orden con pago aprobado." :
      status === 403 ? "La orden no corresponde al titular del homenaje." :
      status === 404 ? "El homenaje no está vinculado a una orden." :
      "No se pudo generar y validar la placa QR." }, { status, headers: NO_STORE });
  } finally {
    if (tempDir) await rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
