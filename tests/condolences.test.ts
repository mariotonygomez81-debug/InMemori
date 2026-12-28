import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

const root=process.cwd();
const read=(path:string)=>readFileSync(join(root,path),"utf8");

test("condolence migration makes submissions private and moderation server-only",()=>{
  const sql=read("supabase/migrations/020_moderated_condolence_book.sql");
  assert.match(sql,/moderation_status text not null default 'pending'/);
  assert.match(sql,/revoke all on public\.condolences from public,anon,authenticated/i);
  assert.match(sql,/submit_public_condolence_secure/);
  assert.match(sql,/moderate_public_condolence/);
  assert.match(sql,/set_memorial_condolences_consent/);
  assert.match(sql,/CONDOLENCE_RATE_LIMITED/);
  assert.match(sql,/v_recent>=5 or v_hour>=20/);
  assert.match(sql,/c\.moderation_status='approved' and c\.is_approved=true/);
  assert.match(sql,/p\.show_condolences=true and p\.condolences_consent_at is not null/);
  assert.match(sql,/withdraw_condolences_on_unpublish/);
  assert.match(sql,/candle_lit boolean not null default false/);
});

test("public submission validates bounded text and never returns submitted content",()=>{
  const lib=read("src/lib/condolences.ts");
  const api=read("src/app/api/public/memorials/[slug]/condolences/route.ts");
  assert.match(lib,/authorName: z\.string\(\)\.trim\(\)\.min\(2\)\.max\(80\)/);
  assert.match(lib,/message: z\.string\(\)\.trim\(\)\.min\(1\)\.max\(1000\)/);
  assert.match(api,/submit_public_condolence_secure/);
  assert.match(api,/status: "pending"/);
  assert.doesNotMatch(api,/\.from\("condolences"\)/);
  assert.match(api,/429/);
});

test("owner moderation requires authenticated ownership and uses atomic RPCs",()=>{
  const api=read("src/app/api/memorials/[id]/condolences/route.ts");
  assert.match(api,/auth\.getUser\(\)/);
  assert.match(api,/\.eq\("user_id", user\.id\)/);
  assert.match(api,/moderate_public_condolence/);
  assert.match(api,/delete_public_condolence/);
  assert.match(api,/set_memorial_condolences_consent/);
  assert.match(api,/Cache-Control.*no-store/);
});

test("public SSR only queries allowlisted approved view and PWA reconciles its revision",()=>{
  const page=read("src/app/m/[slug]/page.tsx");
  const sw=read("public/sw.js");
  const status=read("src/app/api/public/memorials/[slug]/status/route.ts");
  assert.match(page,/public_memorial_condolences/);
  assert.match(page,/accepting_condolences/);
  assert.doesNotMatch(page,/\.from\("condolences"\)/);
  assert.match(sw,/condolenceRevision/);
  assert.match(sw,/valid\.condolenceRevision !== profile\.condolenceRevision/);
  assert.match(status,/public_memorial_condolence_settings/);
});

test("virtual candle is submitted as persisted consented state and rendered only with approved message",()=>{
  const publicUi=read("src/components/memorials/PublicCondolenceBook.tsx");
  const ownerUi=read("src/components/memorials/MemorialCondolencesManager.tsx");
  assert.match(publicUi,/lightCandle/);
  assert.match(publicUi,/Vela encendida/);
  assert.match(publicUi,/new Intl\.DateTimeFormat\("es-AR",\{dateStyle:"medium"\}\)/);
  assert.doesNotMatch(publicUi,/timeZone:\s*["\x27]UTC["\x27]/);
  assert.match(publicUi,/revisará antes de publicarlo/);
  assert.match(ownerUi,/Aprobar/);
});


test("owner condolence manager fails closed when the moderation read fails",()=>{
  const ownerUi=read("src/components/memorials/MemorialCondolencesManager.tsx");
  assert.ok(ownerUi.includes("useState<Payload | null>(null)"));
  const refreshStart=ownerUi.indexOf("const refresh = useCallback");
  const refreshEnd=ownerUi.indexOf("useEffect(() =>",refreshStart);
  assert.ok(refreshStart>=0 && refreshEnd>refreshStart);
  assert.doesNotMatch(ownerUi.slice(refreshStart,refreshEnd),/setData\(null\)/);
  assert.ok(ownerUi.includes("if (!visibleData) return <section"));
  assert.match(ownerUi,/Reintentar lectura/);
  assert.ok(ownerUi.includes('disabled={!visibleData.published || !published || busy==="consent"}'));
  assert.match(ownerUi,/Todavía no hay mensajes/);
  assert.ok(ownerUi.indexOf("if (!visibleData) return <section") < ownerUi.indexOf("Todavía no hay mensajes"));
});


test("la moderación conserva los mensajes cargados si falla el refresco posterior",()=>{
  const ownerUi=read("src/components/memorials/MemorialCondolencesManager.tsx");
  const refreshStart=ownerUi.indexOf("const refresh = useCallback");
  const refreshEnd=ownerUi.indexOf("useEffect(() =>",refreshStart);
  assert.ok(refreshStart>=0 && refreshEnd>refreshStart);
  const refresh=ownerUi.slice(refreshStart,refreshEnd);
  assert.equal(refresh.includes("setData(null)"),false);
  assert.ok(refresh.includes("setError(e instanceof Error ? e.message"));
  assert.ok(ownerUi.includes('setNotice("Cambios guardados.");'));
  assert.ok(ownerUi.includes("await refresh();"));
  assert.ok(ownerUi.includes("if (!visibleData) return <section"));
});


test("public condolence history uses stable bounded pages and exposes only the approved public projection",()=>{
  const page=read("src/app/m/[slug]/page.tsx");
  const api=read("src/app/api/public/memorials/[slug]/condolences/route.ts");
  const component=read("src/components/memorials/PublicCondolenceBook.tsx");
  assert.match(page,/PUBLIC_CONDOLENCE_PAGE_SIZE = 50/);
  assert.match(page,/\.order\("created_at",\{ascending:false\}\)\.order\("id",\{ascending:false\}\)/);
  assert.match(page,/\.range\(0, PUBLIC_CONDOLENCE_PAGE_SIZE\)/);
  assert.match(page,/condolence_has_more/);
  assert.doesNotMatch(page,/\.limit\(100\)/);
  assert.match(api,/export async function GET/);
  assert.match(api,/createPublicClient\(\)/);
  assert.match(api,/public_memorial_condolences/);
  assert.match(api,/\.range\(offset, offset \+ PAGE_SIZE\)/);
  assert.match(api,/MAX_OFFSET = 100_000/);
  assert.match(api,/private|no-store/);
  assert.doesNotMatch(api,/\.from\("condolences"\)/);
  assert.match(component,/Cargar más mensajes/);
  assert.match(component,/cache:"no-store"/);
  assert.match(component,/new Set\(current\.map\(item=>item\.id\)\)/);
  assert.match(component,/setLoadMoreError/);
});


test("owner condolence moderation history is server-paginated with stable ordering and bounded offsets",()=>{
  const api=read("src/app/api/memorials/[id]/condolences/route.ts");
  const ownerUi=read("src/components/memorials/MemorialCondolencesManager.tsx");
  assert.match(api,/PAGE_SIZE = 50/);
  assert.match(api,/MAX_OFFSET = 100_000/);
  assert.match(api,/searchParams\.get\("offset"\)/);
  assert.match(api,/Number\.isSafeInteger\(offset\)/);
  assert.match(api,/\.order\("created_at", \{ ascending: false \}\)\.order\("id", \{ ascending: false \}\)/);
  assert.match(api,/\.range\(offset, offset \+ PAGE_SIZE\)/);
  assert.match(api,/messages: rows\.slice\(0, PAGE_SIZE\)/);
  assert.match(api,/hasMore/);
  assert.match(api,/nextOffset/);
  assert.match(api,/\.eq\("user_id", user\.id\)/);
  assert.match(api,/Cache-Control.*no-store/);
  assert.doesNotMatch(api,/\.limit\(150\)/);
  assert.match(ownerUi,/Cargar más mensajes/);
  assert.match(ownerUi,/condolences\?offset=/);
  assert.match(ownerUi,/new Set\(current\.messages\.map\(item => item\.id\)\)/);
  assert.match(ownerUi,/requestVersion/);
  assert.match(ownerUi,/activeMemorialId/);
  assert.match(ownerUi,/pendientes en los mensajes cargados/);
});
