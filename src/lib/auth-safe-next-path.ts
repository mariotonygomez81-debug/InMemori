const UUID_PATTERN = "[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";

/**
 * Allows only known same-origin continuation routes after Supabase email confirmation.
 * Preview claims retain their UUID so the authenticated user can finish saving the
 * anonymous draft; every other unrecognized path falls back to the dashboard.
 */
export function safeAuthNextPath(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return "/dashboard";
  }
  if (new RegExp("^/preview-claim\\?id=" + UUID_PATTERN + "$", "i").test(value)) return value;
  if (/^\/partner\/claim\?token=[a-f0-9]{64}$/.test(value)) return value;
  if (/^\/checkout\/(esencial|homenaje|legado)$/.test(value)) return value;
  if (/^\/dashboard\?universe=(pets|living)$/.test(value)) return value;
  if (value === "/dashboard" || value === "/preview-claim" || value === "/admin" || value === "/reset-password") return value;
  return "/dashboard";
}
