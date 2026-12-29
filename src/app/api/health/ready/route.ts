import { createRuntimeHealthHandler } from "@/lib/runtime-health-route";
import { runtimeHealthDependencies } from "@/lib/runtime-health-dependencies";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const GET = createRuntimeHealthHandler(runtimeHealthDependencies);
