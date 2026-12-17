import { NextResponse } from "next/server";
import { z } from "zod";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const healthResponseSchema = z.object({
  status: z.enum(["ok", "degraded"]),
  service: z.literal("inmemori-web"),
  checks: z.object({
    supabaseConfigured: z.boolean(),
    workerHealthy: z.boolean(),
    ffmpegAvailable: z.boolean()
  })
});

async function checkWorkerSupervisor(): Promise<boolean> {
  const port = process.env.WORKER_HEALTH_PORT ?? "8765";
  try {
    const response = await fetch(`http://127.0.0.1:${port}/healthz`, {
      cache: "no-store",
      signal: AbortSignal.timeout(1500)
    });
    return response.ok;
  } catch {
    return false;
  }
}

async function checkFfmpeg(): Promise<boolean> {
  // The image build sets this marker only after installing FFmpeg in the runtime stage.
  return process.env.INMEMORI_FFMPEG_INSTALLED === "1";
}

export async function GET() {
  const supabaseConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
  const [workerHealthy, ffmpegAvailable] = await Promise.all([
    checkWorkerSupervisor(),
    checkFfmpeg()
  ]);
  const response = healthResponseSchema.parse({
    status: supabaseConfigured && workerHealthy && ffmpegAvailable ? "ok" : "degraded",
    service: "inmemori-web",
    checks: { supabaseConfigured, workerHealthy, ffmpegAvailable }
  });

  return NextResponse.json(response, {
    status: response.status === "ok" ? 200 : 503,
    headers: { "Cache-Control": "no-store" }
  });
}
