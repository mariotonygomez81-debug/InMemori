import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { publishedMemorialDetailsSchema } from "../src/lib/memorial-wizard";
const valid = { full_name:"María Gómez", birth_date:"1940-03-02", death_date:"2020-05-01", epitaph:"Siempre en nuestros corazones", biography:"Una historia compartida con cariño por toda su familia y amistades.", cemetery_name:"Cementerio", grave_lat:-26.8241, grave_lng:-65.2226, grave_sector_notes:"Sector B" };
test("published memorial details accept bounded editable fields without changing QR identity",()=>{
 assert.equal(publishedMemorialDetailsSchema.safeParse(valid).success,true);
 assert.equal(publishedMemorialDetailsSchema.safeParse({...valid,slug:"nuevo-enlace"}).success,false);
 assert.equal(publishedMemorialDetailsSchema.safeParse({...valid,category:"pet"}).success,false);
});
test("published memorial details reject invalid chronology and partial GPS coordinates",()=>{
 assert.equal(publishedMemorialDetailsSchema.safeParse({...valid,birth_date:"2021-01-01"}).success,false);
 assert.equal(publishedMemorialDetailsSchema.safeParse({...valid,grave_lng:null}).success,false);
 assert.equal(publishedMemorialDetailsSchema.safeParse({...valid,grave_lat:91}).success,false);
 assert.equal(publishedMemorialDetailsSchema.safeParse({...valid,full_name:" "}).success,false);
 assert.equal(publishedMemorialDetailsSchema.safeParse({...valid,biography:"breve"}).success,false);
 assert.equal(publishedMemorialDetailsSchema.safeParse({...valid,biography:null}).success,true);
});
test("published details API requires owner session, paid order and still-published memorial",()=>{
 const api=readFileSync("src/app/api/memorials/[id]/details/route.ts","utf8");
 assert.match(api,/auth\.getUser\(\)/); assert.match(api,/\.eq\("id", id\)\.eq\("user_id", user\.id\)/);
 assert.match(api,/!memorial\.is_public \|\| memorial\.is_preview_draft \|\| !memorial\.published_at/);
 assert.match(api,/isPaidOrder\(/); assert.match(api,/getCommercialPlan\(/);
 assert.match(api,/\.eq\("is_public", true\)\.eq\("is_preview_draft", false\)/);
 assert.match(api,/private, no-store/);
 const schema=readFileSync("src/lib/memorial-wizard.ts","utf8").split("export const publishedMemorialDetailsSchema")[1] || "";
 assert.doesNotMatch(schema,/^\s*(slug|category)\s*:/m);
 assert.match(api,/buildMemorialBiographyUpdate\(/);
 assert.match(api,/biography_raw,biography_ai_enhanced/);
 assert.match(api,/\.update\(\{ \.\.\.details, \.\.\.biographyUpdate \}\)/);
});
test("paid memorial form switches to published editing without altering the QR slug",()=>{
 const form=readFileSync("src/components/memorials/MemorialWizardForm.tsx","utf8");
 const page=readFileSync("src/app/dashboard/create/[orderId]/page.tsx","utf8");
 assert.match(form,/published = false/); assert.match(form,/\/api\/memorials\/\$\{memorialId\}\/details/);
 assert.match(form,/readOnly=\{published\}/); assert.match(form,/Guardar cambios publicados/);
 assert.match(page,/published=\{published\}/); assert.match(page,/!memorial\.is_preview_draft/);
 assert.match(page,/initialBiography=\{memorial\?\.biography_ai_enhanced \?\? memorial\?\.biography_raw \?\? ""\}/);
 assert.match(page, /\.\.\.\(!published \? \[\{[\s\S]*id: "historia"[\s\S]*content: <BiographyAiEditor/);
 assert.match(form, /Actualizar la biografía/);
 assert.match(form, /biography: biography\.trim\(\) \|\| null/);
});


test("existing story editor associates and announces the epitaph character counter", () => {
  const editor = readFileSync("src/components/memorials/EditMemorialForm.tsx", "utf8");
  assert.match(editor, /id="story-epitaph" aria-describedby="story-epitaph-count" maxLength=\{180\}/);
  assert.match(editor, /id="story-epitaph-count" aria-live="polite"[\s\S]*\{epitaph\.length\}\/180 caracteres/);
  assert.match(editor, /id="story-biography" aria-describedby="story-biography-help story-biography-count"/);
});

test("Hito 150 associates editor date chronology errors with both accessible date controls", () => {
  const editor = readFileSync("src/components/memorials/EditMemorialForm.tsx", "utf8");
  assert.ok(editor.includes('id="story-birth-date" type="date" value={birthDate} max={deathDate || undefined}'));
  assert.ok(editor.includes('id="story-death-date" type="date" value={deathDate} min={birthDate || undefined}'));
  assert.ok(editor.includes('aria-invalid={datesInvalid}'));
  assert.ok(editor.includes('aria-describedby={datesInvalid ? "story-date-order-error" : undefined}'));
  assert.ok(editor.includes('id="story-date-order-error" role="alert"'));
  assert.ok(editor.includes('disabled={busy || datesInvalid || gpsIncomplete}'));
  assert.ok(editor.includes('setBirthDate(e.target.value)'));
  assert.ok(editor.includes('setDeathDate(e.target.value)'));
});
