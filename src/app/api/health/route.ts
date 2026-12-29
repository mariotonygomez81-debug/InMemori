import { createRuntimeHealthHandler } from "@/lib/runtime-health-route";
import { runtimeHealthDependencies } from "@/lib/runtime-health-dependencies";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Render's configured health check uses this path, so it must verify readiness,
// not merely that the Next.js process can answer HTTP requests.
export const GET = createRuntimeHealthHandler(runtimeHealthDependencies);
