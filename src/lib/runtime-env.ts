/**
 * Runtime environment access.
 *
 * Do not destructure or dot-access NEXT_PUBLIC_* values in application code:
 * Next.js replaces those expressions during next build, freezing values
 * into the client/server bundles. Indexed lookup keeps them runtime-bound.
 */
export function getRuntimeEnv(name: string): string | undefined {
  return process.env[name];
}

export interface InMemoriPublicRuntimeConfig {
  supabaseUrl?: string;
  supabaseAnonKey?: string;
}

export function getPublicRuntimeConfig(): InMemoriPublicRuntimeConfig {
  const supabaseUrl = getRuntimeEnv("NEXT_PUBLIC_SUPABASE_URL");
  const supabaseAnonKey = getRuntimeEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  return {
    ...(supabaseUrl ? { supabaseUrl } : {}),
    ...(supabaseAnonKey ? { supabaseAnonKey } : {})
  };
}

export function serializePublicRuntimeConfig(): string {
  // Escape '<' so environment content cannot terminate the script tag.
  return JSON.stringify(getPublicRuntimeConfig()).replace(/</g, "\\u003c");
}