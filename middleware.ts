import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isCrossSiteMutation } from "@/lib/security/csrf";

const protectedPrefixes = ["/dashboard", "/admin", "/partner"];

function nextResponse(request: NextRequest) {
  const response = NextResponse.next({ request });
  if (request.headers.get("accept")?.includes("text/html")) {
    response.headers.set("Cache-Control", "private, no-store, max-age=0, must-revalidate");
    response.headers.set("CDN-Cache-Control", "no-store");
    response.headers.set("Vercel-CDN-Cache-Control", "no-store");
  }
  return response;
}

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // CSRF defense for API mutations. Signed webhooks and bearer-protected
  // maintenance calls are server-to-server and normally carry no browser origin.
  if (pathname.startsWith("/api/") && isCrossSiteMutation(request)) {
    return NextResponse.json({ error: "Origen de solicitud no permitido." }, {
      status: 403,
      headers: { "Cache-Control": "no-store", "Vary": "Origin, Sec-Fetch-Site" }
    });
  }

  let response = nextResponse(request);
  const isProtected = protectedPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  if (!isProtected) return response;
  // Edge Runtime needs statically analyzable process.env.NAME access.
  // Non-NEXT_PUBLIC aliases are injected by Render at runtime.
  const url = process.env.INMEMORI_SUPABASE_URL;
  const key = process.env.INMEMORI_SUPABASE_ANON_KEY;
  if (!url || !key) {
    const destination = new URL("/login", request.url);
    destination.searchParams.set("auth", "configuration-required");
    return NextResponse.redirect(destination);
  }
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet: Array<{ name: string; value: string; options: Parameters<typeof response.cookies.set>[2] }>) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = nextResponse(request);
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      }
    }
  });
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) {
    const destination = new URL("/login", request.url);
    destination.searchParams.set("auth", "required");
    if (pathname === "/partner/claim") destination.searchParams.set("next", pathname + request.nextUrl.search);
    return NextResponse.redirect(destination);
  }
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    const { data: adminAccess, error: adminAccessError } = await supabase.rpc("get_current_admin_access");
    if (adminAccessError || !adminAccess || !["admin", "superadmin"].includes(String(adminAccess.access_level)) || (adminAccess.access_level === "admin" && adminAccess.scope !== "operations") || (adminAccess.access_level === "superadmin" && adminAccess.scope !== "global")) return NextResponse.redirect(new URL("/dashboard", request.url));
  }
  if ((pathname === "/partner" || pathname.startsWith("/partner/")) && pathname !== "/partner/claim") {
    const { data: profile, error: profileError } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (profileError || profile?.role !== "partner") return NextResponse.redirect(new URL("/dashboard", request.url));
  }
  return response;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"] };
