"use client";

import { createBrowserClient } from "@supabase/ssr";

declare global {
  interface Window {
    __INMEMORI_PUBLIC_CONFIG__?: {
      supabaseUrl?: string;
      supabaseAnonKey?: string;
    };
  }
}

export function createClient() {
  const config = typeof window === "undefined" ? undefined : window.__INMEMORI_PUBLIC_CONFIG__;
  const url = config?.supabaseUrl;
  const key = config?.supabaseAnonKey;
  if (!url || !key) {
    throw new Error("Falta configurar NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY en el runtime.");
  }
  return createBrowserClient(url, key);
}
