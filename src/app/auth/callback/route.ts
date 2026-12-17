import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

function safeNextPath(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\\\")) return "/dashboard";
  if (/^\/partner\/claim\?token=[a-f0-9]{64}$/.test(value)) return value;
  if (/^\/checkout\/(esencial|homenaje|legado)$/.test(value)) return value;
  if (value === "/dashboard" || value === "/preview-claim" || value === "/admin") return value;
  return "/dashboard";
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const nextPath = safeNextPath(request.nextUrl.searchParams.get("next"));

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
