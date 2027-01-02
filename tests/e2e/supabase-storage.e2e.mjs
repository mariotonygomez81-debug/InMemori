import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const url = process.env.API_URL;
const anonKey = process.env.ANON_KEY;
const serviceKey = process.env.SERVICE_ROLE_KEY;

assert.ok(url, "local Supabase API_URL is required");
assert.ok(anonKey, "local Supabase ANON_KEY is required");
assert.ok(serviceKey, "local Supabase SERVICE_ROLE_KEY is required");

const bucket = "time-capsule-media";
const objectPath = [randomUUID(), randomUUID(), randomUUID(), randomUUID()].join("/");
const payload = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 73, 78, 77, 69, 77, 79, 82, 73]);

function storageRequest(path, key, init = {}) {
  return fetch(new URL(`/storage/v1${path}`, url), {
    ...init,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      ...(init.headers ?? {}),
    },
  });
}

test("time-capsule-media is private and enforces the configured binary limit", async () => {
  const response = await storageRequest(`/bucket/${bucket}`, serviceKey);
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.public, false);
  assert.equal(data.file_size_limit, 104857600);
  assert.ok(data.allowed_mime_types.includes("image/png"));
});

test("private object lifecycle: upload, anonymous denial, signed read, expiry and delete", async () => {
  let uploaded = false;
  try {
    const upload = await storageRequest(`/object/${bucket}/${objectPath}`, serviceKey, {
      method: "POST",
      headers: { "Content-Type": "image/png", "x-upsert": "false" },
      body: payload,
    });
    if (!upload.ok) throw new Error(`service upload failed: ${upload.status} ${await upload.text()}`);
    uploaded = true;

    const anonymousRead = await storageRequest(`/object/${bucket}/${objectPath}`, anonKey);
    assert.notEqual(anonymousRead.status, 200, "anonymous clients must not read private objects");

    const signedResponse = await storageRequest(`/object/sign/${bucket}/${objectPath}`, serviceKey, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expiresIn: 2 }),
    });
    if (!signedResponse.ok) throw new Error(`signed URL creation failed: ${signedResponse.status} ${await signedResponse.text()}`);
    const signed = await signedResponse.json();
    assert.ok(signed.signedURL);
    const signedPath = signed.signedURL.startsWith("/") ? signed.signedURL : `/${signed.signedURL}`;
    const signedUrl = new URL(`/storage/v1${signedPath}`, url);

    const response = await fetch(signedUrl);
    assert.equal(response.status, 200);
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()), payload);

    await new Promise((resolve) => setTimeout(resolve, 2300));
    const expired = await fetch(signedUrl);
    assert.notEqual(expired.status, 200, "expired signed URLs must no longer grant access");

    const deletion = await storageRequest(`/object/${bucket}`, serviceKey, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prefixes: [objectPath] }),
    });
    if (!deletion.ok) throw new Error(`object deletion failed: ${deletion.status} ${await deletion.text()}`);
    uploaded = false;

    const afterDelete = await storageRequest(`/object/${bucket}/${objectPath}`, serviceKey);
    assert.notEqual(afterDelete.status, 200, "deleted object must no longer be readable");
  } finally {
    if (uploaded) {
      await storageRequest(`/object/${bucket}`, serviceKey, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prefixes: [objectPath] }),
      });
    }
  }
});
