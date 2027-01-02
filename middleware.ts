import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isCrossSiteMutation } from "@/lib/security/csrf";

const protectedPrefixes = ["/dashboard", "/admin", "/partner"];

function nextResponse(request: NextRequest) {
  const response = NextResponse.next({ request });
  if (request.nextUrl.pathname.startsWith("/api/")) {
    // API responses can contain account, memorial, payment or signed-storage data.
    // Disable browser and intermediary caching for every API response by default.
    response.headers.set("Cache-Control", "private, no-store, max-age=0, must-revalidate");
    response.headers.set("CDN-Cache-Control", "no-store");
    response.headers.set("Vercel-CDN-Cache-Control", "no-store");
  } else if (request.headers.get("accept")?.includes("text/html")) {
    response.headers.set("Cache-Control", "private, no-store, max-age=0, must-revalidate");
    response.headers.set("CDN-Cache-Control", "no-store");
    response.headers.set("Vercel-CDN-Cache-Control", "no-store");
  }
  return response;
}

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // Early global guard for declared API body sizes. Streaming routes still
  // enforce their own byte ceilings because chunked requests may omit this header.
  if (pathname.startsWith("/api/")) {
    const declaredLength = request.headers.get("content-length");
    if (declaredLength && (!/^\d+$/.test(declaredLength) || !Number.isSafeInteger(Number(declaredLength)))) {
      return NextResponse.json({ error: "Longitud de solicitud inválida." }, { status: 400, headers: { "Cache-Control": "no-store" } });
    }
    const isMemorialAudioUpload = /^\/api\/memorials\/[^/]+\/audio$/.test(pathname) && request.method === "POST";
    const isTimeCapsuleMediaUpload = /^\/api\/memorials\/[^/]+\/time-capsules\/[^/]+\/attachments$/.test(pathname) && request.method === "POST";
    const maxDeclaredBytes = isTimeCapsuleMediaUpload ? 100 * 1024 * 1024 : isMemorialAudioUpload ? 50 * 1024 * 1024 + 256 * 1024 : 10 * 1024 * 1024;
    if (declaredLength && Number(declaredLength) > maxDeclaredBytes) {
      return NextResponse.json({ error: "La solicitud supera el tamaño máximo permitido." }, { status: 413, headers: { "Cache-Control": "no-store" } });
    }
  }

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
    if (adminAccessError || !adminAccess || adminAccess.access_level !== "admin" || !["operations", "global"].includes(String(adminAccess.scope))) return NextResponse.redirect(new URL("/dashboard", request.url));
  }
  if ((pathname === "/partner" || pathname.startsWith("/partner/")) && pathname !== "/partner/claim") {
    const { data: partnerAccount, error: partnerError } = await supabase.from("partner_accounts").select("user_id").eq("user_id", user.id).eq("active", true).maybeSingle();
    if (partnerError || !partnerAccount) return NextResponse.redirect(new URL("/dashboard", request.url));
  }
  return response;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"] };
