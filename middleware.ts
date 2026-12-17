import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getRuntimeEnv } from "@/lib/runtime-env";

const protectedPrefixes = ["/dashboard", "/admin", "/partner"];

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const isProtected = protectedPrefixes.some((prefix) =>
    pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  if (!isProtected) return NextResponse.next();

  const url = getRuntimeEnv("NEXT_PUBLIC_SUPABASE_URL");
  const key = getRuntimeEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  if (!url || !key) {
    const destination = new URL("/login", request.url);
    destination.searchParams.set("auth", "configuration-required");
    return NextResponse.redirect(destination);
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet: Array<{ name: string; value: string; options: Parameters<typeof response.cookies.set>[2] }>) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      }
    }
  });

  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) {
    const destination = new URL("/login", request.url);
    destination.searchParams.set("auth", "required");
    if (pathname === "/partner/claim") {
      destination.searchParams.set("next", pathname + request.nextUrl.search);
    }
    return NextResponse.redirect(destination);
  }

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    const { data: adminAccess, error: adminAccessError } = await supabase.rpc("get_current_admin_access");
    if (adminAccessError || !adminAccess ||
        !["admin", "superadmin"].includes(String(adminAccess.access_level)) ||
        (adminAccess.access_level === "admin" && adminAccess.scope !== "operations") ||
        (adminAccess.access_level === "superadmin" && adminAccess.scope !== "global")) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
  }

  if ((pathname === "/partner" || pathname.startsWith("/partner/")) && pathname !== "/partner/claim") {
    const { data: profile, error: profileError } = await supabase
      .from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (profileError || profile?.role !== "partner") {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
  }

  return response;
}

export const config = {
  matcher: ["/dashboard/:path*", "/admin/:path*", "/partner/:path*"]
};
