import { NextResponse } from "next/server";
import { z } from "zod";

const healthResponseSchema = z.object({
  status: z.enum(["ok", "degraded"]),
  service: z.literal("inmemori-web"),
  checks: z.object({
    supabaseConfigured: z.boolean(),
    workerConfigured: z.boolean()
  })
});

export async function GET() {
  const response = healthResponseSchema.parse({
    status: process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ? "ok" : "degraded",
    service: "inmemori-web",
    checks: {
      supabaseConfigured: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
      workerConfigured: false
    }
  });
  return NextResponse.json(response, { status: response.status === "ok" ? 200 : 503 });
}
