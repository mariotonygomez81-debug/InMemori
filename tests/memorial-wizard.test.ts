import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { isPaidOrder, memorialWizardSchema, slugifyMemorialName } from "../src/lib/memorial-wizard";

const valid = {
  slug: "maria-del-carmen",
  category: "person",
  full_name: "María del Carmen",
  birth_date: "1940-02-10",
  death_date: "2020-04-15",
  epitaph: "Siempre en nuestros corazones",
  cemetery_name: "Cementerio del Norte",
  grave_lat: -26.8241,
  grave_lng: -65.2226,
  grave_sector_notes: "Sector 4, parcela 12"
};

test("wizard accepts person and pet records with optional cemetery location", () => {
  assert.equal(memorialWizardSchema.safeParse(valid).success, true);
  assert.equal(memorialWizardSchema.safeParse({ ...valid, category: "pet", grave_lat: null, grave_lng: null }).success, true);
  assert.equal(memorialWizardSchema.safeParse({ ...valid, category: "historical" }).success, false);
});

test("wizard rejects invalid dates, partial GPS and out-of-range coordinates", () => {
  assert.equal(memorialWizardSchema.safeParse({ ...valid, birth_date: "2020-01-01", death_date: "2019-01-01" }).success, false);
  assert.equal(memorialWizardSchema.safeParse({ ...valid, grave_lng: null }).success, false);
  assert.equal(memorialWizardSchema.safeParse({ ...valid, grave_lat: 91 }).success, false);
  assert.equal(memorialWizardSchema.safeParse({ ...valid, death_date: "not-a-date" }).success, false);
});

test("wizard rejects client attempts to send order ownership or payment fields", () => {
  assert.equal(memorialWizardSchema.safeParse({ ...valid, order_id: "other-order", user_id: "other-user" }).success, false);
  assert.equal(memorialWizardSchema.safeParse({ ...valid, is_public: true }).success, false);
});

test("paid order gate requires a verified payment and accepts later fulfillment states", () => {
  assert.equal(isPaidOrder("draft", null, null, null), false);
  assert.equal(isPaidOrder("pending_payment", null, null, "approved"), false);
  assert.equal(isPaidOrder("paid", "2026-12-17T10:00:00Z", "payment-1", "approved"), true);
  assert.equal(isPaidOrder("paid", "2026-12-17T10:00:00Z", "payment-1", "pending"), false);
  assert.equal(isPaidOrder("queued_render", "2026-12-17T10:00:00Z", "payment-1", "approved"), true);
  assert.equal(isPaidOrder("shipped", "2026-12-17T10:00:00Z", "payment-1", "approved"), true);
  assert.equal(isPaidOrder("paid", null, "payment-1", "approved"), false);
  assert.equal(isPaidOrder("paid", "2026-12-17T10:00:00Z", null, "approved"), false);
});

test("slug normalization removes accents and produces stable URL slugs", () => {
  assert.equal(slugifyMemorialName(" María del Carmen Gómez "), "maria-del-carmen-gomez");
});

test("claimed free memorial editor exposes only ready photos and distinguishes pending reservations", () => {
  const page = readFileSync("src/app/dashboard/memorials/[id]/page.tsx", "utf8");
  const editor = readFileSync("src/components/memorials/EditMemorialForm.tsx", "utf8");
  assert.match(page, /select\("id,storage_path,upload_status"\)/);
  assert.match(page, /item\.upload_status === "ready"/);
  assert.match(page, /item\.upload_status === "pending"/);
  assert.match(page, /if \(mediaError \|\| !media\) throw new Error/);
  assert.match(page, /if \(signedError \|\| !data\?\.signedUrl\) throw new Error/);
  assert.match(page, /initialPendingPhotoCount=\{pendingPhotoCount\}/);
  assert.match(editor, /initialPendingPhotoCount\?: number/);
  assert.match(editor, /pendingPhotoCount > 0/);
  assert.match(editor, /photos\.length \+ pendingPhotoCount < 3/);
});

