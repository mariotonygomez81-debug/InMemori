import assert from "node:assert/strict";
import test from "node:test";
import { createResendSandboxAdapter } from "../src/lib/time-capsule-resend";

test("Resend sandbox sends only to provider-controlled test recipients and uses idempotency", async () => {
  const captured: { url?: string; init?: RequestInit } = {};
  const adapter = createResendSandboxAdapter({
    mode: "sandbox",
    apiKey: "re_test_inmemori",
    fetchImpl: async (url, init) => {
      captured.url = String(url);
      captured.init = init;
      return new Response(JSON.stringify({ id: "email_test_123" }), {
        status: 200, headers: { "content-type": "application/json" }
      });
    }
  });
  const result = await adapter.send({
    to: "delivered+capsule-373@resend.dev",
    subject: "InMemori sandbox test",
    text: "This is a provider test event.",
    idempotencyKey: "time-capsule-e2e/fixture-373",
    attachments: [{ filename: "fixture.png", content: new Uint8Array([1, 2, 3]), contentType: "image/png" }]
  });
  assert.equal(captured.url, "https://api.resend.com/emails");
  assert.equal(captured.init?.method, "POST");
  const headers = new Headers(captured.init?.headers);
  assert.equal(headers.get("Authorization"), "Bearer re_test_inmemori");
  assert.equal(headers.get("Idempotency-Key"), "time-capsule-e2e/fixture-373");
  const payload = JSON.parse(String(captured.init?.body));
  assert.deepEqual(payload.to, ["delivered+capsule-373@resend.dev"]);
  assert.equal(payload.from, "InMemori Sandbox <onboarding@resend.dev>");
  assert.equal(payload.attachments[0].content, "AQID");
  assert.equal("contentType" in payload.attachments[0], false, "REST payload uses only documented attachment fields");
  assert.deepEqual(result, { provider: "resend", mode: "sandbox", id: "email_test_123", accepted: true });
});

test("Resend sandbox rejects real recipients before any network request", async () => {
  let calls = 0;
  const adapter = createResendSandboxAdapter({
    mode: "sandbox", apiKey: "re_test_inmemori",
    fetchImpl: async () => { calls += 1; return new Response("{}", { status: 200 }); }
  });
  await assert.rejects(adapter.send({
    to: "family@example.com", subject: "Must not send", text: "Blocked",
    idempotencyKey: "time-capsule/real-recipient"
  }), /RESEND_SANDBOX_RECIPIENT_REQUIRED/);
  await assert.rejects(adapter.send({
    to: "suppressed+label@resend.dev", subject: "Unsupported label", text: "Blocked",
    idempotencyKey: "time-capsule/suppressed-label"
  }), /RESEND_SANDBOX_RECIPIENT_REQUIRED/);
  assert.equal(calls, 0);
});

test("Resend sandbox validates mode, key, content, and provider failures", async () => {
  assert.throws(() => createResendSandboxAdapter({
    mode: "production", apiKey: "re_test_inmemori"
  }), /RESEND_SANDBOX_MODE_REQUIRED/);
  assert.throws(() => createResendSandboxAdapter({
    mode: "sandbox", apiKey: "invalid"
  }), /RESEND_API_KEY_INVALID/);

  const failed = createResendSandboxAdapter({
    mode: "sandbox", apiKey: "re_test_inmemori",
    fetchImpl: async () => new Response(JSON.stringify({ name: "validation_error" }), { status: 422 })
  });
  await assert.rejects(failed.send({
    to: "delivered@resend.dev", subject: "Test", text: "Test",
    idempotencyKey: "time-capsule/provider-error"
  }), /RESEND_SANDBOX_REQUEST_FAILED:validation_error/);
});
