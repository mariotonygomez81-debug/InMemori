import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export type AdminAccessLevel = "admin" | "superadmin";
export type AdminScope = "operations" | "global";
export type AdminContext = {
  user: { id: string; email?: string };
  access: { access_level: AdminAccessLevel; scope: AdminScope; granted_at: string };
  admin: ReturnType<typeof createAdminClient>;
};

/**
 * Resolve administrative authority from the authenticated server session and
 * the database grant on every request. Any unexpected auth/RPC/client failure
 * is fail-closed; callers never receive provider error details.
 */
export async function getAdminContext(): Promise<AdminContext | null> {
  try {
    const session = await createClient();
    const { data: { user }, error: authError } = await session.auth.getUser();
    if (authError || !user) return null;

    const { data, error } = await session.rpc("get_current_admin_access");
    if (error || !data || typeof data !== "object") return null;

    const access = data as Record<string, unknown>;
    if (!["admin", "superadmin"].includes(String(access.access_level)) ||
        !["operations", "global"].includes(String(access.scope))) return null;
    if ((access.access_level === "admin" && access.scope !== "operations") ||
        (access.access_level === "superadmin" && access.scope !== "global")) return null;

    const admin = createAdminClient();
    return {
      user: { id: user.id, ...(user.email ? { email: user.email } : {}) },
      access: {
        access_level: access.access_level as AdminAccessLevel,
        scope: access.scope as AdminScope,
        granted_at: String(access.granted_at ?? "")
      },
      admin
    };
  } catch {
    // Auth, RPC, and privileged-client initialization failures deny access.
    return null;
  }
}
