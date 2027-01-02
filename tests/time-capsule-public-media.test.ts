import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";

const migration = readFileSync("supabase/migrations/20270102030000_time_capsule_public_media_projection.sql", "utf8");
const api = readFileSync("src/app/api/public/memorials/[slug]/time-capsule-media/route.ts", "utf8");
const component = readFileSync("src/components/memorials/PublicTimeCapsuleMedia.tsx", "utf8");
const page = readFileSync("src/app/m/[slug]/page.tsx", "utf8");

test("public media projection requires release, explicit consent, active publication and eligible paid Legado order", () => {
  assert.match(migration, /tc\.release_status='released'/);
  assert.match(migration, /tc\.public_release_enabled=true/);
  assert.match(migration, /tc\.public_consent_at is not null/);
  assert.match(migration, /tc\.unlock_date <= now\(\)/);
  assert.match(migration, /m\.is_public=true and m\.is_preview_draft=false and m\.published_at is not null/);
  assert.match(migration, /p\.revoked_at is null/);
  assert.match(migration, /pl\.slug='legado'/);
  assert.match(migration, /public_ref uuid not null default gen_random_uuid\(\)/);
  assert.match(migration, /tc\.public_ref/);
});

test("browser roles cannot read private Storage paths from the public media projection", () => {
  assert.match(migration, /revoke all on public\.public_memorial_time_capsule_media from public,anon,authenticated/);
  assert.match(migration, /grant select on public\.public_memorial_time_capsule_media to service_role/);
  assert.match(api, /from\("public_memorial_time_capsule_media"\)/);
  assert.match(api, /createSignedUrl\(item\.storage_path, 60\)/);
  assert.match(api, /public_ref: item\.public_ref/);
  assert.doesNotMatch(api, /storage_path:\s*item\.storage_path/);
  assert.match(api, /"Cache-Control": "no-store, max-age=0"/);
});

test("public API returns short-lived signed URLs only after querying the consent-gated view", () => {
  const viewRead = api.indexOf('from("public_memorial_time_capsule_media")');
  const sign = api.indexOf("createSignedUrl(item.storage_path, 60)");
  const response = api.indexOf("return json({ attachments })");
  assert.ok(viewRead >= 0 && sign > viewRead && response > sign);
  assert.match(api, /expires_in_seconds: 60/);
  assert.match(api, /if \(error \|\| !Array\.isArray\(data\)\)/);
});

test("public memorial renders images, video, audio and PDFs without autoplay", () => {
  assert.match(component, /<img src=\{item\.url\}/);
  assert.match(component, /<video controls preload="none"/);
  assert.match(component, /<audio controls preload="none"/);
  assert.match(component, /application\/pdf/);
  assert.doesNotMatch(component, /autoPlay/);
  assert.match(component, /item\.public_ref === capsule\.public_ref/);
  assert.match(page, /public_ref: string/);
  assert.match(page, /const legacy = await supabase/);
  assert.match(page, /PublicTimeCapsuleMedia slug=\{memorial\.slug\} capsules=\{memorial\.time_capsules\}/);
});


test("public media signed URLs renew before expiry and on tab visibility recovery", () => {
  assert.match(component, /expires_in_seconds/);
  assert.match(component, /Math\.min\(\.\.\.attachments\.map/);
  assert.match(component, /schedule\(Math\.max\(5, nextExpiry - 10\)\)/);
  assert.match(component, /Math\.max\(1, delaySeconds\) \* 1000/);
  assert.match(component, /document\.visibilityState !== "visible"/);
  assert.match(component, /document\.addEventListener\("visibilitychange", onVisible\)/);
  assert.match(component, /window\.clearTimeout\(timeout\)/);
});

test("public media refresh retries transient failures and isolates requests by memorial slug", () => {
  assert.match(component, /refreshInFlight\.current\?\.endpoint === endpoint/);
  assert.match(component, /requestVersion\.current/);
  assert.match(component, /if \(!disposed && !renewed\) schedule\(5\)/);
  assert.match(component, /void refresh\(\)\.then\(renewed =>/);
  assert.match(component, /if \(refreshInFlight\.current === request\) refreshInFlight\.current = null/);
});


test("public media retries an initial load failure and recovers when the tab becomes visible", () => {
  assert.match(component, /else if \(error\)\s*\{\s*schedule\(5\);\s*\}/);
  assert.match(component, /\[attachments, error, refresh\]/);
  assert.match(component, /document\.addEventListener\("visibilitychange", onVisible\)/);
  assert.match(component, /void refresh\(\)\.then\(renewed =>/);
  assert.match(component, /if \(!disposed && !renewed\) schedule\(5\)/);
});
