import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeAuthNextPath } from "@/lib/auth-safe-next-path";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const nextPath = safeAuthNextPath(request.nextUrl.searchParams.get("next"));

  if (code) {
    try {
      const supabase = await createClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) return NextResponse.redirect(new URL(nextPath, request.url));
    } catch {
      // The user receives a safe error route below; no auth details are exposed.
    }
  }

  const destination = new URL("/login", request.url);
  destination.searchParams.set("auth", "confirmation-failed");
  return NextResponse.redirect(destination);
}
