import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const url = process.env.API_URL;
const anonKey = process.env.ANON_KEY;
const serviceKey = process.env.SERVICE_ROLE_KEY;

assert.ok(url, "local Supabase API_URL is required");
assert.ok(anonKey, "local Supabase ANON_KEY is required");
assert.ok(serviceKey, "local Supabase SERVICE_ROLE_KEY is required");

const bucket = "time-capsule-media";
const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const anonymous = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
const objectPath = [randomUUID(), randomUUID(), randomUUID(), randomUUID()].join("/");
const payload = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 73, 78, 77, 69, 77, 79, 82, 73]);
let uploaded = false;

test("time-capsule-media is private and enforces the configured binary limit", async () => {
  const { data, error } = await admin.storage.getBucket(bucket);
  assert.ifError(error);
  assert.equal(data.public, false);
  assert.equal(data.file_size_limit, 104857600);
  assert.ok(data.allowed_mime_types.includes("image/png"));
});

test("private object lifecycle: upload, anonymous denial, signed read, expiry and delete", async () => {
  try {
    const upload = await admin.storage.from(bucket).upload(objectPath, payload, {
      contentType: "image/png",
      upsert: false,
    });
    assert.ifError(upload.error);
    uploaded = true;

    const anonymousRead = await anonymous.storage.from(bucket).download(objectPath);
    assert.ok(anonymousRead.error, "anonymous clients must not read private objects");
    assert.equal(anonymousRead.data, null);

    const signed = await admin.storage.from(bucket).createSignedUrl(objectPath, 2);
    assert.ifError(signed.error);
    assert.ok(signed.data.signedUrl);

    const response = await fetch(signed.data.signedUrl);
    assert.equal(response.status, 200);
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()), payload);

    await new Promise((resolve) => setTimeout(resolve, 2300));
    const expired = await fetch(signed.data.signedUrl);
    assert.notEqual(expired.status, 200, "expired signed URLs must no longer grant access");

    const deletion = await admin.storage.from(bucket).remove([objectPath]);
    assert.ifError(deletion.error);
    uploaded = false;

    const afterDelete = await admin.storage.from(bucket).download(objectPath);
    assert.ok(afterDelete.error, "deleted object must no longer be readable");
    assert.equal(afterDelete.data, null);
  } finally {
    if (uploaded) {
      await admin.storage.from(bucket).remove([objectPath]);
    }
  }
});
