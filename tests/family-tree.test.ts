import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { ancestryWouldCycle, canExposeFamilyLink, familyRequestSchema, inverseFamilyRelationship } from "../src/lib/family-tree";

test("los tipos de parentesco tienen inversas correctas", () => {
  assert.equal(inverseFamilyRelationship("parent"), "child");
  assert.equal(inverseFamilyRelationship("child"), "parent");
  assert.equal(inverseFamilyRelationship("grandparent"), "grandchild");
  assert.equal(inverseFamilyRelationship("grandchild"), "grandparent");
  assert.equal(inverseFamilyRelationship("spouse"), "spouse");
  assert.equal(inverseFamilyRelationship("sibling"), "sibling");
});

test("solicitudes exigen slug público acotado y parentesco tipado", () => {
  assert.equal(familyRequestSchema.safeParse({targetSlug:"ana-perez",relationship:"sibling"}).success,true);
  assert.equal(familyRequestSchema.safeParse({targetSlug:"../private",relationship:"sibling"}).success,false);
  assert.equal(familyRequestSchema.safeParse({targetSlug:"ana",relationship:"friend"}).success,false);
  assert.equal(familyRequestSchema.safeParse({targetSlug:"a".repeat(81),relationship:"other"}).success,false);
});

test("el vínculo público exige aprobación, publicación y consentimiento de ambos", () => {
  const valid = {linkApproved:true,currentPublished:true,otherPublished:true,currentConsent:true,otherConsent:true,currentRevoked:false,otherRevoked:false};
  assert.equal(canExposeFamilyLink(valid),true);
  assert.equal(canExposeFamilyLink({...valid,linkApproved:false}),false);
  assert.equal(canExposeFamilyLink({...valid,otherPublished:false}),false);
  assert.equal(canExposeFamilyLink({...valid,currentConsent:false}),false);
  assert.equal(canExposeFamilyLink({...valid,otherRevoked:true}),false);
});

test("la ascendencia rechaza autorreferencias y ciclos pero admite árboles válidos", () => {
  const edges = [{parent:"a",child:"b"},{parent:"b",child:"c"}];
  assert.equal(ancestryWouldCycle(edges,"c","a"),true);
  assert.equal(ancestryWouldCycle(edges,"a","d"),false);
  assert.equal(ancestryWouldCycle(edges,"a","a"),true);
});

test("el árbol público solo incluye campos expresamente aprobados", () => {
  const viewSql = readFileSync("supabase/migrations/018_consent_based_family_tree.sql","utf8") as string;
  assert.match(viewSql,/l\.status='approved'/);
  assert.match(viewSql,/op\.show_family_tree/);
  assert.match(viewSql,/p\.show_family_tree/);
  assert.match(viewSql,/other\.is_public and not other\.is_preview_draft/);
  assert.match(viewSql,/op\.revoked_at is null/);
});

test("el árbol SSR forma parte del HTML público que guarda voluntariamente la PWA", () => {
  const page = readFileSync("src/app/m/[slug]/page.tsx","utf8");
  const worker = readFileSync("public/sw.js","utf8");
  assert.match(page,/memorial\.family_links/);
  assert.match(page,/PublicMemorialOffline/);
  assert.match(worker,/SAVE_PROFILE/);
  assert.match(worker,/new URL\("\/m\/" \+ slug/);
});
test("la API familiar exige sesión y delega escrituras en RPC restringidos", () => {
  const route = readFileSync("src/app/api/memorials/[id]/family/route.ts","utf8");
  assert.match(route,/session\.auth\.getUser\(\)/);
  assert.match(route,/request_memorial_family_link/);
  assert.match(route,/approve_memorial_family_link/);
  assert.match(route,/revoke_memorial_family_link/);
  assert.match(route,/set_memorial_family_consent/);
});

test("la respuesta GET de administración familiar incluye solicitudes salientes que consume la UI", () => {
  const route = readFileSync("src/app/api/memorials/[id]/family/route.ts","utf8");
  const manager = readFileSync("src/components/memorials/MemorialFamilyManager.tsx","utf8");
  assert.match(route,/const outgoingRequests =/);
  assert.match(route,/familyLinks,\s*incomingRequests,\s*outgoingRequests/);
  assert.match(manager,/state\.outgoingRequests\.length/);
  assert.match(manager,/Solicitudes enviadas pendientes/);
});


test("GET familiar falla cerrado ante errores de cada lectura dependiente", () => {
  const route = readFileSync("src/app/api/memorials/[id]/family/route.ts", "utf8");
  const reads = [
    "requesterRows",
    "publicRequesters",
    "outgoingPending",
    "outgoingRows",
    "outgoingProfiles",
    "approvedLinks",
    "otherRows",
    "otherProfiles"
  ];
  for (const name of reads) {
    assert.ok(route.includes(`error: ${name}Error`), `la lectura ${name} debe capturar error`);
    assert.ok(route.includes(`if (${name}Error) return familyReadErrorResponse();`), `la lectura ${name} debe abortar con 503`);
  }
  assert.ok(route.includes("function familyReadErrorResponse()"));
  assert.ok(route.includes('status: 503, headers: { "Cache-Control": "no-store, private" }'));
  assert.doesNotMatch(route, /const \\{ data: (?:requesterRows|publicRequesters|outgoingPending|outgoingRows|outgoingProfiles|approvedLinks|otherRows|otherProfiles) \\} =/);
});

test("la administración familiar muestra el error inicial de lectura y permite reintentar", () => {
  const manager = readFileSync("src/components/memorials/MemorialFamilyManager.tsx", "utf8");
  assert.match(manager, /if \(!state\) return <section/);
  assert.match(manager, /error \? <div className="space-y-3">/);
  assert.match(manager, /role="alert" className="text-red-700">\{error\}/);
  assert.match(manager, /Reintentar lectura/);
  assert.match(manager, /onClick=\{\(\) => refresh\(\)\.catch/);
  assert.ok(manager.indexOf("if (!state) return <section") < manager.indexOf("Reintentar lectura"));
});


test("la solicitud familiar distingue un fallo transitorio del destino inexistente y conserva el slug", () => {
  const route = readFileSync("src/app/api/memorials/[id]/family/route.ts", "utf8");
  const manager = readFileSync("src/components/memorials/MemorialFamilyManager.tsx", "utf8");
  const targetRead = route.indexOf('const { data: target, error: targetError }');
  const targetFailure = route.indexOf('if (targetError) return NextResponse.json', targetRead);
  const targetMissing = route.indexOf('if (!target) return NextResponse.json', targetRead);
  assert.ok(targetRead >= 0 && targetFailure > targetRead && targetMissing > targetFailure);
  assert.match(route.slice(targetFailure, targetMissing), /status: 503/);
  assert.match(route.slice(targetMissing, route.indexOf('const { data, error } = await ctx.admin.rpc("request_memorial_family_link"', targetMissing)), /status: 404/);
  const submit = manager.slice(manager.indexOf('<form className="mt-4'), manager.indexOf('</form>', manager.indexOf('<form className="mt-4')));
  assert.match(submit, /const confirmed = await act/);
  assert.ok(submit.indexOf('if (confirmed) setTargetSlug("")') > submit.indexOf('await act'));
  assert.match(manager, /async function act\([\s\S]*?\): Promise<boolean>/);
  assert.match(manager, /return false;/);
});


test("las relaciones entrantes se muestran desde la perspectiva del homenaje que las recibe", () => {
  const route = readFileSync("src/app/api/memorials/[id]/family/route.ts", "utf8");
  const manager = readFileSync("src/components/memorials/MemorialFamilyManager.tsx", "utf8");
  const incomingStart = route.indexOf("const incomingRequests =");
  const incomingEnd = route.indexOf("const { data: outgoingPending", incomingStart);
  assert.ok(incomingStart >= 0 && incomingEnd > incomingStart);
  assert.match(route.slice(incomingStart, incomingEnd), /relationship: inverseFamilyRelationship\(row\.relationship_type as FamilyRelationship\)/);
  assert.match(manager, /Relación del otro homenaje respecto de este/);
  assert.match(manager, /El otro homenaje es progenitor\/a de este/);
  assert.match(manager, /El otro homenaje es hijo\/a de este/);
});


test("la administración familiar descarta respuestas obsoletas y limpia el estado al cambiar de homenaje", () => {
  const manager = readFileSync("src/components/memorials/MemorialFamilyManager.tsx", "utf8");
  assert.match(manager, /const refreshVersion = useRef\(0\)/);
  assert.match(manager, /const activeMemorialId = useRef<string \| null>\(null\)/);
  assert.match(manager, /if \(activeMemorialId\.current !== memorialId\) return/);
  assert.match(manager, /const requestVersion = \+\+refreshVersion\.current/);
  assert.match(manager, /requestVersion !== refreshVersion\.current \|\| activeMemorialId\.current !== requestedMemorialId/);
  assert.match(manager, /return \(\) => \{/);
  assert.match(manager, /refreshVersion\.current \+= 1/);
  assert.match(manager, /activeMemorialId\.current = null/);
  const effectStart = manager.indexOf("useEffect(() => {");
  const effectEnd = manager.indexOf("},[refresh,memorialId]);", effectStart);
  assert.ok(effectStart >= 0 && effectEnd > effectStart);
  assert.match(manager, /\},\[refresh,memorialId\]\)/);
  const effect = manager.slice(effectStart, effectEnd);
  for (const reset of [
    "setState(null)",
    'setTargetSlug("")',
    'setRelationship("sibling")',
    "setBusy(false)",
    'setMessage("")',
    'setError("")'
  ]) assert.ok(effect.includes(reset), `al cambiar memorialId debe ejecutar ${reset}`);
});
