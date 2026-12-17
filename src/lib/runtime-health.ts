import { z } from "zod";

export const runtimeHealthSchema = z.object({
  status: z.enum(["ok", "degraded"]),
  service: z.literal("inmemori-web"),
  checks: z.object({
    supabaseReachable: z.boolean(),
    workerHealthy: z.boolean(),
    ffmpegAvailable: z.boolean()
  })
});

export type RuntimeHealthChecks = z.infer<typeof runtimeHealthSchema>["checks"];
export type RuntimeHealthResponse = z.infer<typeof runtimeHealthSchema>;

export function createRuntimeHealthResponse(
  checks: RuntimeHealthChecks
): RuntimeHealthResponse {
  const status = Object.values(checks).every(Boolean) ? "ok" : "degraded";
  return runtimeHealthSchema.parse({
    status,
    service: "inmemori-web",
    checks
  });
}

export function runtimeHealthHttpStatus(response: RuntimeHealthResponse): 200 | 503 {
  return response.status === "ok" ? 200 : 503;
}
