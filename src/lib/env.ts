import "server-only";
import { z } from "zod";
import { getRuntimeEnv } from "@/lib/runtime-env";

const serverEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url().optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1).optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
  GEMINI_API_KEY: z.string().min(1).optional(),
  HUGGINGFACE_API_TOKEN: z.string().min(1).optional(),
  MERCADOPAGO_ACCESS_TOKEN: z.string().min(1).optional(),
  MERCADOPAGO_WEBHOOK_SECRET: z.string().min(1).optional(),
  ADMIN_EMAIL: z.string().email().optional(),
  PREVIEW_CLEANUP_SECRET: z.string().min(32).optional(),
  INMEMORI_CRON_SECRET: z.string().min(32).optional()
});

export const env = serverEnvSchema.parse({
  NEXT_PUBLIC_APP_URL: getRuntimeEnv("NEXT_PUBLIC_APP_URL"),
  NEXT_PUBLIC_SUPABASE_URL: getRuntimeEnv("NEXT_PUBLIC_SUPABASE_URL"),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: getRuntimeEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
  SUPABASE_SERVICE_ROLE_KEY: getRuntimeEnv("SUPABASE_SERVICE_ROLE_KEY"),
  GEMINI_API_KEY: getRuntimeEnv("GEMINI_API_KEY"),
  HUGGINGFACE_API_TOKEN: getRuntimeEnv("HUGGINGFACE_API_TOKEN"),
  MERCADOPAGO_ACCESS_TOKEN: getRuntimeEnv("MERCADOPAGO_ACCESS_TOKEN"),
  MERCADOPAGO_WEBHOOK_SECRET: getRuntimeEnv("MERCADOPAGO_WEBHOOK_SECRET"),
  ADMIN_EMAIL: getRuntimeEnv("ADMIN_EMAIL"),
  PREVIEW_CLEANUP_SECRET: getRuntimeEnv("PREVIEW_CLEANUP_SECRET"),
  INMEMORI_CRON_SECRET: getRuntimeEnv("INMEMORI_CRON_SECRET")
});

export function hasSupabasePublicConfig(): boolean {
  return Boolean(env.NEXT_PUBLIC_SUPABASE_URL && env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}
