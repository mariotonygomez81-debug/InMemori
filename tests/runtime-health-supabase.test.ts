import assert from "node:assert/strict";
import test from "node:test";
import { checkSupabaseReachable } from "../src/lib/runtime-health-supabase";

test("Supabase readiness probes the public-key-compatible Auth health endpoint", async () => {
  let requestedUrl = "";
  let requestedInit: RequestInit | undefined;
  const fetcher: typeof fetch = async (input, init) => {
    requestedUrl = String(input);
    requestedInit = init;
    return new Response(null, { status: 200 });
  };
  assert.equal(await checkSupabaseReachable("https://project.supabase.co/", "public-anon-key", fetcher), true);
  assert.equal(requestedUrl, "https://project.supabase.co/auth/v1/health");
  assert.equal(new Headers(requestedInit?.headers).get("apikey"), "public-anon-key");
  assert.equal(requestedInit?.cache, "no-store");
});

test("Supabase readiness fails closed when configuration is missing", async () => {
  let called = false;
  const fetcher: typeof fetch = async () => { called = true; return new Response(null, { status: 200 }); };
  assert.equal(await checkSupabaseReachable(undefined, "key", fetcher), false);
  assert.equal(await checkSupabaseReachable("https://project.supabase.co", undefined, fetcher), false);
  assert.equal(called, false);
});

test("Supabase readiness rejects non-success responses", async () => {
  const fetcher: typeof fetch = async () => new Response(null, { status: 401 });
  assert.equal(await checkSupabaseReachable("https://project.supabase.co", "public-anon-key", fetcher), false);
});

test("Supabase readiness treats network failures as unavailable", async () => {
  const fetcher: typeof fetch = async () => { throw new Error("network unavailable"); };
  assert.equal(await checkSupabaseReachable("https://project.supabase.co", "public-anon-key", fetcher), false);
});
