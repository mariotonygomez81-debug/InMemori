import { execFileSync } from "node:child_process";
import { createRuntimeHealthHandler } from "@/lib/runtime-health-route";
import { getRuntimeEnv } from "@/lib/runtime-env";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function checkWorkerSupervisor(): Promise<boolean> {
  const port = getRuntimeEnv("WORKER_HEALTH_PORT") ?? "8765";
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
  const url = getRuntimeEnv("NEXT_PUBLIC_SUPABASE_URL");
  const anonKey = getRuntimeEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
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

export const GET = createRuntimeHealthHandler({
  checkSupabase,
  checkWorkerSupervisor,
  checkFfmpeg
});
