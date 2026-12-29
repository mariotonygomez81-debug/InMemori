import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { buildMemorialBiographyUpdate, isPaidOrder, isSameFreeMemorialDraft, memorialEditSchema, memorialWizardSchema, slugifyMemorialName } from "../src/lib/memorial-wizard";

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
  assert.equal(memorialWizardSchema.parse(valid).story_purpose, undefined);
  assert.equal(memorialWizardSchema.parse(valid).life_status, undefined);
  assert.equal(memorialWizardSchema.safeParse({ ...valid, story_purpose: "pet_profile" }).success, true);
  assert.equal(memorialWizardSchema.safeParse({ ...valid, life_status: "alive" }).success, true);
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



test("private linked memorial edit persists cemetery and GPS fields with paired-coordinate validation", () => {
  const input = {
    slug: "maria-del-carmen",
    category: "person",
    story_purpose: "memorial",
    life_status: "deceased",
    full_name: "María del Carmen",
    birth_date: "1940-02-10",
    death_date: "2020-04-15",
    epitaph: "Siempre en nuestros corazones",
    biography: "Su historia familiar.",
    cemetery_name: "Cementerio del Norte",
    grave_lat: -26.8241,
    grave_lng: -65.2226,
    grave_sector_notes: "Sector 4, parcela 12"
  };
  assert.equal(memorialEditSchema.safeParse(input).success, true);
  assert.equal(memorialEditSchema.safeParse({ ...input, grave_lng: null }).success, false);
  assert.equal(memorialEditSchema.safeParse({ ...input, grave_lat: 91 }).success, false);
  assert.equal(memorialEditSchema.safeParse({ ...input, grave_lat: null, grave_lng: null }).success, true);
  assert.equal(memorialEditSchema.safeParse({ ...input, grave_sector_notes: "x".repeat(1001) }).success, false);

  const page = readFileSync("src/app/dashboard/memorials/[id]/page.tsx", "utf8");
  const editor = readFileSync("src/components/memorials/EditMemorialForm.tsx", "utf8");
  const route = readFileSync("src/app/api/memorials/[id]/route.ts", "utf8");
  assert.match(page, /biography_raw,biography_ai_enhanced,cemetery_name,grave_lat,grave_lng,grave_sector_notes/);
  assert.ok(editor.includes("cemetery_name: string | null"));
  assert.ok(editor.includes("cemetery_name: cemeteryName.trim() || null"));
  assert.ok(editor.includes("grave_lat: latitude.trim() ? Number(latitude) : null"));
  assert.ok(editor.includes("grave_lng: longitude.trim() ? Number(longitude) : null"));
  assert.ok(editor.includes("value={sectorNotes}"));
  assert.match(route, /memorialEditSchema\.safeParse\(payload\)/);
});


test("linked memorial editor round-trips the biography currently shown without stale AI fallback", () => {
  const input = {
    slug: "maria-del-carmen", category: "person", story_purpose: "memorial", life_status: "deceased", full_name: "María del Carmen",
    birth_date: "1940-02-10", death_date: "2020-04-15", epitaph: null,
    biography: "Historia corregida por la familia.", cemetery_name: null,
    grave_lat: null, grave_lng: null, grave_sector_notes: null
  };
  assert.equal(memorialEditSchema.safeParse(input).success, true);
  assert.deepEqual(buildMemorialBiographyUpdate(null, input.biography), { biography_raw: input.biography });
  assert.deepEqual(buildMemorialBiographyUpdate("Versión IA anterior", input.biography), { biography_ai_enhanced: input.biography });
  assert.deepEqual(buildMemorialBiographyUpdate("Versión IA anterior", null), { biography_raw: null, biography_ai_enhanced: null });

  const page = readFileSync("src/app/dashboard/memorials/[id]/page.tsx", "utf8");
  const editor = readFileSync("src/components/memorials/EditMemorialForm.tsx", "utf8");
  const route = readFileSync("src/app/api/memorials/[id]/route.ts", "utf8");
  const preview = readFileSync("src/app/dashboard/memorials/[id]/preview/page.tsx", "utf8");
  assert.match(page, /biography_raw,biography_ai_enhanced,cemetery_name/);
  assert.match(editor, /memorial\.biography_ai_enhanced \?\? memorial\.biography_raw/);
  assert.match(editor, /biography: biography\.trim\(\) \|\| null/);
  assert.match(route, /select\("order_id,biography_ai_enhanced,is_preview_draft,is_public,archived_at"\)/);
  assert.match(route, /buildMemorialBiographyUpdate\(existing\.biography_ai_enhanced, biography\)/);
  assert.match(preview, /memorial\.biography_ai_enhanced \|\| memorial\.biography_raw/);
});


test("private preview fails closed on gallery retrieval errors and tolerates individual signed photo URL failures", () => {
  const preview = readFileSync("src/app/dashboard/memorials/[id]/preview/page.tsx", "utf8");
  const editor = readFileSync("src/app/dashboard/memorials/[id]/page.tsx", "utf8");

  assert.match(preview, /if \(mediaError \|\| !media\) throw new Error/);
  assert.match(preview, /Promise\.all\(readyMedia\.map\(async item =>/);
  assert.match(preview, /error: signedError/);
  assert.match(preview, /if \(signedError \|\| !data\?\.signedUrl\) return null/);
  assert.match(preview, /const failedPhotoCount = readyMedia\.length - photos\.length/);
  assert.match(preview, /no pudieron prepararse para esta vista/);
  assert.match(preview, /url: data\.signedUrl/);
  assert.doesNotMatch(preview, /media \?\? \[\]/);
  assert.doesNotMatch(preview, /data\?\.signedUrl \?\? null/);
  assert.match(editor, /if \(mediaError \|\| !media\) throw new Error/);
  assert.match(editor, /if \(signedError \|\| !data\?\.signedUrl\) throw new Error/);
});


test("dashboard does not report zero orders when the order query failed", () => {
  const dashboard = readFileSync("src/app/dashboard/page.tsx", "utf8");
  assert.match(dashboard, /ordersError \? "Órdenes no disponibles" : `\$\{initialOrders.length\} órdenes cargadas`/);
  assert.match(dashboard, /ordersError \? <p/);
});


test("private preview exposes only ready photos and clearly reports pending uploads", () => {
  const preview = readFileSync("src/app/dashboard/memorials/[id]/preview/page.tsx", "utf8");
  assert.match(preview, /select\("id,storage_path,caption,sort_order,upload_status"\)/);
  assert.match(preview, /const readyMedia = media\.filter\(item => item\.upload_status === "ready"\)/);
  assert.match(preview, /const pendingPhotoCount = media\.filter\(item => item\.upload_status === "pending"\)\.length/);
  assert.match(preview, /Promise\.all\(readyMedia\.map\(async item =>/);
  assert.match(preview, /pendingPhotoCount === 0/);
  assert.match(preview, /pendingPhotoCount > 0/);
  assert.match(preview, /Se mostrarán cuando su carga quede confirmada/);
});


test("linked memorial editor locks every editable field during an in-flight save", () => {
  const editor = readFileSync("src/components/memorials/EditMemorialForm.tsx", "utf8");
  const formStart = editor.indexOf('<form onSubmit={save}');
  const fieldsetStart = editor.indexOf('<fieldset disabled={busy}', formStart);
  const fieldsetEnd = editor.indexOf('</fieldset>', fieldsetStart);
  const formEnd = editor.indexOf('</form>', fieldsetEnd);
  assert.ok(formStart >= 0 && fieldsetStart > formStart && fieldsetEnd > fieldsetStart && formEnd > fieldsetEnd);
  const saveForm = editor.slice(formStart, formEnd);
  assert.match(saveForm, /<fieldset disabled=\{busy\}/);
  assert.match(saveForm, /Guardar cambios/);
  assert.match(editor, /setBusy\(true\)/);
  assert.match(editor, /finally \{ setBusy\(false\); \}/);
});


test("render enqueue reconciles durable job state after an ambiguous network response", () => {
  const panel = readFileSync("src/components/memorials/RenderMemorialPanel.tsx", "utf8");
  const enqueueStart = panel.indexOf("async function enqueueRender()");
  const enqueueEnd = panel.indexOf("async function retryYouTube()", enqueueStart);
  assert.ok(enqueueStart >= 0 && enqueueEnd > enqueueStart);
  const enqueue = panel.slice(enqueueStart, enqueueEnd);
  assert.match(enqueue, /await loadLatest\(\)/);
  assert.match(enqueue, /No pudimos confirmar la respuesta/);
  assert.match(enqueue, /revisá si ya está en cola antes de volver a solicitarlo/);
  const catchStart = enqueue.indexOf("} catch {");
  const reconcileIndex = enqueue.indexOf("await loadLatest()", catchStart);
  const uncertainMessageIndex = enqueue.indexOf("No pudimos confirmar la respuesta", catchStart);
  assert.ok(catchStart >= 0 && reconcileIndex > catchStart && uncertainMessageIndex > reconcileIndex);
});


test("YouTube retry reconciles the durable job after an ambiguous RPC response", () => {
  const panel = readFileSync("src/components/memorials/RenderMemorialPanel.tsx", "utf8");
  const retryStart = panel.indexOf("async function retryYouTube()");
  const retryEnd = panel.indexOf("const active =", retryStart);
  assert.ok(retryStart >= 0 && retryEnd > retryStart);
  const retry = panel.slice(retryStart, retryEnd);
  assert.match(retry, /supabase\.rpc\("retry_youtube_upload"/);
  assert.match(retry, /if \(rpcError \|\| !data\)/);
  assert.match(retry, /await loadLatest\(\)/);
  assert.match(retry, /catch \{/);
  assert.match(retry, /No pudimos confirmar la respuesta/);
  const ambiguousBranch = retry.slice(retry.indexOf("if (rpcError || !data)"), retry.indexOf("} else {"));
  assert.ok(ambiguousBranch.indexOf("await loadLatest()") > ambiguousBranch.indexOf("if (rpcError || !data)"));
  const catchBranch = retry.slice(retry.indexOf("} catch {"));
  assert.ok(catchBranch.indexOf("await loadLatest()") > catchBranch.indexOf("} catch {"));
  assert.ok(catchBranch.indexOf("await loadLatest()") < catchBranch.indexOf("setError("));
});

test("public condolence retries reuse an idempotency key and never create a duplicate after an ambiguous response", () => {
  const component = readFileSync("src/components/memorials/PublicCondolenceBook.tsx", "utf8");
  const route = readFileSync("src/app/api/public/memorials/[slug]/condolences/route.ts", "utf8");
  const schema = readFileSync("src/lib/condolences.ts", "utf8");
  const migration = readFileSync("supabase/migrations/047_idempotent_public_condolence_submissions.sql", "utf8");
  assert.match(component, /sessionStorage\.getItem\(storageKey\)/);
  assert.match(component, /sessionStorage\.setItem\(storageKey,key\)/);
  assert.match(component, /submissionKey:key/);
  assert.match(component, /setUncertain\(true\)/);
  assert.match(component, /Reenviá el mismo contenido para comprobarlo sin duplicarlo/);
  assert.match(component, /disabled=\{busy\|\|uncertain\}/);
  assert.match(route, /p_submission_key: parsed\.data\.submissionKey/);
  assert.match(route, /CONDOLENCE_IDEMPOTENCY_CONFLICT/);
  assert.match(schema, /submissionKey: z\.string\(\)\.uuid\(\)/);
  assert.match(migration, /unique index if not exists condolences_memorial_submission_key_uidx/);
  assert.match(migration, /where memorial_id=v_memorial\.id and submission_key=p_submission_key/);
  assert.match(migration, /v_existing\.message is distinct from btrim\(p_message\)/);
  assert.match(migration, /return jsonb_build_object\('id',v_existing\.id/);
});


test("paid order memorial retries persist the latest wizard fields before acknowledging success", () => {
  const route = readFileSync("src/app/api/orders/[orderId]/memorial/route.ts", "utf8");
  const rpcIndex = route.indexOf('admin.rpc("create_paid_order_memorial"');
  const updateIndex = route.indexOf(".update({", rpcIndex);
  const responseIndex = route.indexOf("return NextResponse.json({ memorialId: savedMemorial.id }", updateIndex);
  assert.ok(rpcIndex >= 0 && updateIndex > rpcIndex && responseIndex > updateIndex);
  for (const field of ["slug", "category", "story_purpose", "life_status", "full_name", "birth_date", "death_date", "epitaph", "cemetery_name", "grave_lat", "grave_lng", "grave_sector_notes"]) {
    assert.ok(route.slice(updateIndex, responseIndex).includes(field + ": input." + field));
  }
  const guardedUpdate = route.slice(updateIndex, responseIndex);
  assert.ok(guardedUpdate.includes('.eq("order_id", orderId)'));
  assert.ok(guardedUpdate.includes('.eq("user_id", user.id)'));
  assert.ok(guardedUpdate.includes('.eq("is_preview_draft", true)'));
  assert.ok(guardedUpdate.includes('.eq("is_public", false)'));
  assert.ok(guardedUpdate.includes("if (!savedMemorial)"));
  assert.ok(!route.includes("reused: false"));
});


test("paid order wizard locks every editable field while a save is in flight", () => {
  const form = readFileSync("src/components/memorials/MemorialWizardForm.tsx", "utf8");
  const formStart = form.indexOf('<form onSubmit={save}');
  const fieldsetStart = form.indexOf('<fieldset disabled={busy}', formStart);
  const fieldsetEnd = form.indexOf("</fieldset>", fieldsetStart);
  const formEnd = form.indexOf("</form>", fieldsetEnd);
  assert.ok(formStart >= 0 && fieldsetStart > formStart && fieldsetEnd > fieldsetStart && formEnd > fieldsetEnd);

  const guardedForm = form.slice(formStart, formEnd);
  assert.match(guardedForm, /<fieldset disabled=\{busy\}/);
  for (const field of ["value={category}", "value={purpose}", "value={lifeStatus}", "value={fullName}", "value={slug}", "value={birthDate}", "value={deathDate}", "value={epitaph}", "value={cemeteryName}", "value={latitude}", "value={longitude}", "value={sectorNotes}"]) {
    assert.ok(guardedForm.includes(field), "expected editable field inside the busy fieldset: " + field);
  }
  assert.match(guardedForm, /disabled=\{busy \|\| !fullName\.trim\(\) \|\| !slug\.trim\(\)\}/);
  assert.match(form, /finally \{ setBusy\(false\); \}/);
});


test("paid owner dashboard mounts family and condolence management, and gates time capsules to Legado", () => {
  const page = readFileSync("src/app/dashboard/create/[orderId]/page.tsx", "utf8");
  assert.match(page, /import MemorialFamilyManager from/);
  assert.match(page, /import MemorialCondolencesManager from/);
  assert.match(page, /import MemorialTimeCapsulesManager from/);
  assert.match(page, /content: <MemorialFamilyManager memorialId=\{memorial\.id\} \/>/);
  assert.match(page, /content: <MemorialCondolencesManager memorialId=\{memorial\.id\} published=\{published\} \/>/);
  assert.match(page, /\.\.\.\(plan\?\.slug === "legado" \? \[\{\s*id: "capsulas"/);
  assert.match(page, /content: <MemorialTimeCapsulesManager memorialId=\{memorial\.id\} published=\{published\} \/>/);
  assert.match(page, /story_purpose,life_status/);
  assert.match(page, /is_public,is_preview_draft,published_at/);
  assert.match(page, /const published = Boolean\(memorial\?\.is_public && !memorial\.is_preview_draft && memorial\.published_at\)/);
});


test("paid order wizard distinguishes transient plan lookup failures from catalog conflicts", () => {
  const route = readFileSync("src/app/api/orders/[orderId]/memorial/route.ts", "utf8");
  const planLookup = route.indexOf('.select("slug,price_ars").eq("id", order.plan_id).maybeSingle()');
  const planError = route.indexOf("if (planError)", planLookup);
  const catalogConflict = route.indexOf("if (!planRow || !plan ||", planError);
  const rpc = route.indexOf('admin.rpc("create_paid_order_memorial"', catalogConflict);
  assert.ok(planLookup >= 0);
  assert.ok(planError > planLookup && planError < catalogConflict);
  assert.ok(catalogConflict > planError && catalogConflict < rpc);
  assert.match(route.slice(planError, catalogConflict), /status:\s*503/);
  assert.match(route.slice(catalogConflict, rpc), /status:\s*409/);
});

test("paid wizard plan lookup failures are retryable and distinct from catalog conflicts", () => {
  const route = readFileSync("src/app/api/memorials/[id]/wizard/route.ts", "utf8");
  const planLookup = route.indexOf('.select("slug,price_ars").eq("id", order.plan_id).maybeSingle()');
  const planError = route.indexOf("if (planError)", planLookup);
  const catalogConflict = route.indexOf("El plan o el importe de la orden no coincide con el catálogo.", planError);
  const update = route.indexOf(".update(updatePayload)", catalogConflict);
  assert.ok(planLookup >= 0);
  assert.ok(planError > planLookup && planError < catalogConflict);
  assert.match(route.slice(planError, catalogConflict), /status:\s*503/);
  assert.ok(catalogConflict > planError && catalogConflict < update);
  assert.match(route.slice(catalogConflict, update), /status:\s*409/);
});


test("free memorial draft retry is idempotent only for the exact same owner's submitted data", () => {
  const draft = {
    slug: "maria-del-carmen", category: "person" as const, story_purpose: "memorial" as const, life_status: "deceased" as const, full_name: "María del Carmen",
    birth_date: "1940-02-10", death_date: "2020-04-15",
    epitaph: "Siempre en nuestros corazones", biography_raw: "Historia familiar."
  };
  assert.equal(isSameFreeMemorialDraft(draft, { ...draft }), true);
  assert.equal(isSameFreeMemorialDraft(draft, { ...draft, biography_raw: "Otra historia." }), false);
  assert.equal(isSameFreeMemorialDraft(draft, { ...draft, slug: "otro-enlace" }), false);
  assert.equal(isSameFreeMemorialDraft(draft, { ...draft, category: "pet" }), false);
  assert.equal(isSameFreeMemorialDraft(draft, { ...draft, story_purpose: "personal_story" }), false);
  assert.equal(isSameFreeMemorialDraft(draft, { ...draft, life_status: "alive" }), false);
});

test("free memorial create route reconciles a unique-slug retry without overwriting a different draft", () => {
  const route = readFileSync("src/app/api/memorials/route.ts", "utf8");
  const duplicate = route.indexOf('if (insertError.code === "23505")');
  const read = route.indexOf('.eq("user_id", user.id).eq("slug", input.slug).maybeSingle()', duplicate);
  const compare = route.indexOf("isSameFreeMemorialDraft(existing, input)", read);
  const success = route.indexOf("alreadyCreated: true", compare);
  const conflict = route.indexOf("Ese enlace ya está en uso", success);
  assert.ok(duplicate >= 0 && read > duplicate && compare > read && success > compare && conflict > success);
  assert.match(route.slice(read, compare), /if \(existingError\)[\s\S]*?status: 503/);
  assert.match(route.slice(compare, conflict), /status: 200/);
  assert.doesNotMatch(route.slice(duplicate, conflict), /\.update\(/);
});


test("memorial editor presents a responsive live editing workspace and blocks incomplete date/GPS pairs", () => {
  const editor = readFileSync("src/components/memorials/EditMemorialForm.tsx", "utf8");
  assert.match(editor, /id="identidad"/);
  assert.match(editor, /id="historia"/);
  assert.match(editor, /id="ubicacion"/);
  assert.match(editor, /id="fotografias"/);
  assert.match(editor, /const datesInvalid = Boolean\(birthDate && deathDate && birthDate > deathDate\)/);
  assert.match(editor, /const gpsIncomplete = Boolean\(latitude\.trim\(\)\) !== Boolean\(longitude\.trim\(\)\)/);
  assert.match(editor, /disabled=\{busy \|\| datesInvalid \|\| gpsIncomplete\}/);
  assert.match(editor, /role="alert"/);
  assert.match(editor, /Vista rápida/);
  assert.match(editor, /Se actualiza mientras editás/);
  assert.match(editor, /lg:grid-cols-\[minmax\(0,1fr\)_280px\]/);
  assert.match(editor, /sticky bottom-3/);
  assert.match(editor, /dashboard\/memorials\/\$\{memorial\.id\}\/preview/);
  assert.match(editor, /onSubmit=\{save\}/);
  assert.match(editor, /onSubmit=\{uploadPhoto\}/);
});


test("private preview provides a responsive pre-sharing review without exposing a publish action", () => {
  const preview = readFileSync("src/app/dashboard/memorials/[id]/preview/page.tsx", "utf8");
  assert.match(preview, /BORRADOR PRIVADO · NO PUBLICADO/);
  assert.match(preview, /Antes de compartir/);
  assert.match(preview, /aria-label="Lista de revisión del homenaje"/);
  assert.match(preview, /role="progressbar"/);
  assert.match(preview, /completedItems/);
  assert.match(preview, /Identidad y fechas/);
  assert.match(preview, /Historia y dedicatoria/);
  assert.match(preview, /Galería de recuerdos/);
  assert.match(preview, /sm:hidden/);
  assert.match(preview, /Volver al editor/);
  assert.match(preview, /\/dashboard\/memorials\/\$\{memorial\.id\}/);
  assert.match(preview, /\.eq\("user_id", user\.id\)/);
  assert.match(preview, /\.eq\("is_preview_draft", true\)\.eq\("is_public", false\)/);
  assert.doesNotMatch(preview, /Publicar homenaje|Hacer público|is_public:\s*true|\.update\(/);
});


test("grave GPS capture uses browser permission in both paid wizard and private editor without saving implicitly", () => {
  const capture = readFileSync("src/components/memorials/GraveLocationCapture.tsx", "utf8");
  const wizard = readFileSync("src/components/memorials/MemorialWizardForm.tsx", "utf8");
  const editor = readFileSync("src/components/memorials/EditMemorialForm.tsx", "utf8");

  assert.ok(capture.includes("navigator.geolocation.getCurrentPosition"));
  assert.ok(capture.includes("enableHighAccuracy: true"));
  assert.ok(capture.includes("timeout: 15000"));
  assert.ok(capture.includes("position.coords.latitude.toFixed(6)"));
  assert.ok(capture.includes("position.coords.longitude.toFixed(6)"));
  assert.ok(capture.includes("error.PERMISSION_DENIED"));
  assert.ok(capture.includes("error.POSITION_UNAVAILABLE"));
  assert.ok(capture.includes("La ubicación solo se guarda cuando confirmás Guardar cambios."));
  assert.ok(capture.includes('type="button"'));
  assert.ok(wizard.includes("<GraveLocationCapture") && wizard.includes("setLatitude(nextLatitude); setLongitude(nextLongitude)"));
  assert.ok(editor.includes("<GraveLocationCapture") && editor.includes("setLatitude(nextLatitude); setLongitude(nextLongitude)"));
  assert.ok(wizard.includes("grave_lat: latitude.trim() ? Number(latitude) : null"));
  assert.ok(editor.includes("grave_lng: longitude.trim() ? Number(longitude) : null"));
});


test("private pre-publication preview shows cemetery details and a walking map link only inside the owner-scoped draft", () => {
  const preview = readFileSync("src/app/dashboard/memorials/[id]/preview/page.tsx", "utf8");
  assert.match(preview, /biography_ai_enhanced,cemetery_name,grave_lat,grave_lng,grave_sector_notes/);
  assert.match(preview, /\.eq\("user_id", user\.id\)/);
  assert.match(preview, /\.eq\("is_preview_draft", true\)\.eq\("is_public", false\)/);
  assert.match(preview, /aria-labelledby="private-location-title"/);
  assert.match(preview, /Ubicación y referencias/);
  assert.match(preview, /memorial\.grave_lat !== null && memorial\.grave_lng !== null/);
  assert.match(preview, /travelmode=walking/);
  assert.match(preview, /target="_blank" rel="noopener noreferrer"/);
  assert.match(preview, /memorial\.grave_lat!\.toFixed\(6\)/);
  assert.match(preview, /memorial\.grave_sector_notes/);
  assert.match(preview, /Este apartado es opcional/);
  assert.doesNotMatch(preview, /\.update\(|is_public:\s*true/);
});


test("creation flow models living stories and explicit purposes without publishing drafts", () => {
  const api = readFileSync("src/app/api/memorials/route.ts", "utf8");
  const form = readFileSync("src/components/memorials/CreateMemorialForm.tsx", "utf8");
  assert.match(api, /story_purpose: z\.enum\(\["memorial","personal_story","pet_profile","family_album","celebration","legacy"\]\)/);
  assert.match(api, /life_status: z\.enum\(\["alive","deceased","not_specified"\]\)/);
  assert.match(api, /story_purpose: input\.story_purpose/);
  assert.match(api, /life_status: input\.life_status/);
  assert.match(api, /is_public: false/);
  assert.match(api, /is_preview_draft: true/);
  assert.match(form, /Historia personal/);
  assert.match(form, /Está viviendo su historia|Acompañando esta historia/);
  assert.match(form, /No se publica ni cambia su visibilidad/);
});


test("private draft edit persists story purpose and life status without publishing", () => {
 const api=readFileSync("src/app/api/memorials/[id]/route.ts","utf8"); const schema=readFileSync("src/lib/memorial-wizard.ts","utf8"); const form=readFileSync("src/components/memorials/EditMemorialForm.tsx","utf8"); const page=readFileSync("src/app/dashboard/memorials/[id]/page.tsx","utf8");
 assert.match(schema,/story_purpose: z\.enum\(/); assert.match(schema,/life_status: z\.enum\(/); assert.match(form,/story_purpose: purpose, life_status: lifeStatus/); assert.match(form,/Tipo de historia/); assert.match(form,/Estado vital/); assert.match(page,/story_purpose,life_status/); assert.match(api,/\.eq\("is_preview_draft", true\)/); assert.match(api,/\.eq\("is_public", false\)/); assert.match(api,/\.select\("id,slug,category,story_purpose,life_status/);
});

test("paid memorial wizard persists story purpose and vital status on create and edit", () => {
  const schema = readFileSync("src/lib/memorial-wizard.ts", "utf8");
  const form = readFileSync("src/components/memorials/MemorialWizardForm.tsx", "utf8");
  const create = readFileSync("src/app/api/orders/[orderId]/memorial/route.ts", "utf8");
  const edit = readFileSync("src/app/api/memorials/[id]/wizard/route.ts", "utf8");
  assert.match(schema, /story_purpose: z\.enum\(\[.*?\]\)\.optional\(\)/);
  assert.match(schema, /life_status: z\.enum\(\[.*?\]\)\.optional\(\)/);
  assert.match(form, /Tipo de historia/);
  assert.match(form, /Estado vital/);
  assert.match(form, /story_purpose: purpose, life_status: lifeStatus/);
  assert.match(create, /story_purpose: input\.story_purpose \?\? "memorial"/);
  assert.match(create, /life_status: input\.life_status \?\? "not_specified"/);
  assert.match(edit, /story_purpose: parsed\.data\.story_purpose \?\? memorial\.story_purpose/);
  assert.match(edit, /life_status: parsed\.data\.life_status \?\? memorial\.life_status/);
  assert.match(edit, /\.update\(updatePayload\)/);
  assert.match(edit, /story_purpose: parsed\.data\.story_purpose \?\? memorial\.story_purpose/);
  assert.match(edit, /life_status: parsed\.data\.life_status \?\? memorial\.life_status/);
  assert.match(edit, /story_purpose,life_status/);
  assert.match(form, /Estos datos definen cómo se presenta la historia/);
});
