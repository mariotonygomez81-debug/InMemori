import { execFileSync } from "node:child_process";
import { NextResponse } from "next/server";
import { z } from "zod";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const healthResponseSchema = z.object({
  status: z.enum(["ok", "degraded"]),
  service: z.literal("inmemori-web"),
  checks: z.object({
    supabaseReachable: z.boolean(),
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

async function checkSupabase(): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return false;

  try {
    const response = await fetch(`${url.replace(/\/$/, "")}/rest/v1/`, {
      headers: { apikey: anonKey },
      cache: "no-store",
      signal: AbortSignal.timeout(2500)
    });
    return response.ok;
  } catch {
    return false;
  }
}

function checkFfmpeg(): boolean {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore", timeout: 1500 });
    return true;
  } catch {
    return false;
  }
}

export async function GET() {
  const [supabaseReachable, workerHealthy] = await Promise.all([
    checkSupabase(),
    checkWorkerSupervisor()
  ]);
  const ffmpegAvailable = checkFfmpeg();
  const response = healthResponseSchema.parse({
    status: supabaseReachable && workerHealthy && ffmpegAvailable ? "ok" : "degraded",
    service: "inmemori-web",
    checks: { supabaseReachable, workerHealthy, ffmpegAvailable }
  });

  return NextResponse.json(response, {
    status: response.status === "ok" ? 200 : 503,
    headers: { "Cache-Control": "no-store" }
  });
}
