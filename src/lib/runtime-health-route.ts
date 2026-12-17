import { createRuntimeHealthResponse, runtimeHealthHttpStatus } from "@/lib/runtime-health";

export interface RuntimeHealthDependencies {
  checkSupabase: () => Promise<boolean>;
  checkWorkerSupervisor: () => Promise<boolean>;
  checkFfmpeg: () => boolean;
}

export function createRuntimeHealthHandler(dependencies: RuntimeHealthDependencies) {
  return async function GET(): Promise<Response> {
    const [supabaseReachable, workerHealthy] = await Promise.all([
      dependencies.checkSupabase().catch(() => false),
      dependencies.checkWorkerSupervisor().catch(() => false)
    ]);
    let ffmpegAvailable = false;
    try {
      ffmpegAvailable = dependencies.checkFfmpeg();
    } catch {
      ffmpegAvailable = false;
    }

    const health = createRuntimeHealthResponse({
      supabaseReachable,
      workerHealthy,
      ffmpegAvailable
    });
    return Response.json(health, {
      status: runtimeHealthHttpStatus(health),
      headers: { "Cache-Control": "no-store" }
    });
  };
}
