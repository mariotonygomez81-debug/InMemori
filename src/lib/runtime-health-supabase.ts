/**
 * Public-key-compatible Supabase availability probe.
 * The PostgREST OpenAPI root is restricted to secret/service-role keys.
 */
export async function checkSupabaseReachable(
  projectUrl: string | undefined,
  anonKey: string | undefined,
  fetcher: typeof fetch = fetch
): Promise<boolean> {
  if (!projectUrl || !anonKey) return false;
  try {
    const baseUrl = projectUrl.replace(/\/$/, "");
    const response = await fetcher(`${baseUrl}/auth/v1/health`, {
      headers: { apikey: anonKey },
      cache: "no-store",
      signal: AbortSignal.timeout(2500)
    });
    return response.ok;
  } catch {
    return false;
  }
}
