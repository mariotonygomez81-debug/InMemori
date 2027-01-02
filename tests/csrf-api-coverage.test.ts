import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isCrossSiteMutation } from "../src/lib/security/csrf";

const routes = [
  "src/app/api/checkout/route.ts",
  "src/app/api/checkout/retry/route.ts",
  "src/app/api/partner/claim-intake/route.ts",
  "src/app/api/time-capsules/delivery-checkout/route.ts"
];

test("cookie-authenticated payment and claim mutations reject cross-site requests before processing", () => {
  for (const path of routes) {
    const source = readFileSync(path, "utf8");
    const handler = source.slice(source.indexOf("export async function POST"));
    const guard = handler.indexOf("isCrossSiteMutation(request)");
    const firstSensitiveOperation = Math.min(
      ...["readJsonBodyLimited(request", "createClient()", "auth.getUser()"]
        .map(marker => {
          const position = handler.indexOf(marker);
          return position < 0 ? Number.POSITIVE_INFINITY : position;
        })
    );
    assert.ok(guard >= 0, path + " must enforce CSRF");
    assert.ok(guard < firstSensitiveOperation, path + " must reject before body/auth/database processing");
  }
});

test("CSRF guard rejects cross-origin, null-origin and metadata-free browser mutations", () => {
  const target = "https://inmemori.example/api/checkout";
  assert.equal(isCrossSiteMutation(new Request(target, {
    method: "POST", headers: { origin: "https://attacker.example" }
  })), true);
  assert.equal(isCrossSiteMutation(new Request(target, {
    method: "POST", headers: { origin: "null" }
  })), true);
  assert.equal(isCrossSiteMutation(new Request(target, { method: "POST" })), true);
});

test("CSRF guard permits same-origin browser mutations and explicit server credentials", () => {
  const target = "https://inmemori.example/api/checkout";
  assert.equal(isCrossSiteMutation(new Request(target, {
    method: "POST", headers: { origin: "https://inmemori.example" }
  })), false);
  assert.equal(isCrossSiteMutation(new Request(target, {
    method: "POST", headers: { authorization: "Bearer service-token" }
  })), false);
  assert.equal(isCrossSiteMutation(new Request(target, {
    method: "POST", headers: { "x-signature": "signed", "x-request-id": "request-1" }
  })), false);
});
