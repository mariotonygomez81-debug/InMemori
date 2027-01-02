import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import {
  TIME_CAPSULE_LIMIT,TIME_CAPSULE_MESSAGE_MAX,timeCapsuleConsentSchema,
  timeCapsuleCreateSchema,timeCapsuleUpdateSchema,validateUnlockDate,isTimeCapsuleEligible
} from "../src/lib/time-capsules";

const future=new Date(Date.now()+2*60*60*1000).toISOString();
test("capsule create schema bounds title/message and requires timezone-aware opening date",()=>{
  assert.equal(timeCapsuleCreateSchema.safeParse({title:"Para el futuro",message:"Un recuerdo",unlockDate:future}).success,true);
  assert.equal(timeCapsuleCreateSchema.safeParse({title:"",message:"Un recuerdo",unlockDate:future}).success,false);
  assert.equal(timeCapsuleCreateSchema.safeParse({title:"A".repeat(101),message:"x",unlockDate:future}).success,false);
  assert.equal(timeCapsuleCreateSchema.safeParse({title:"x",message:"x".repeat(TIME_CAPSULE_MESSAGE_MAX+1),unlockDate:future}).success,false);
  assert.equal(timeCapsuleCreateSchema.safeParse({title:"x",message:"x",unlockDate:"2030-01-01"}).success,false);
});
test("opening time is validated on the server horizon, never accepted at or behind now",()=>{
  const now=Date.now();
  assert.equal(validateUnlockDate(new Date(now+2*60*60*1000).toISOString(),now),null);
  assert.match(validateUnlockDate(new Date(now+30*60*1000).toISOString(),now) || "",/una hora/);
  assert.match(validateUnlockDate(new Date(now-1000).toISOString(),now) || "",/una hora/);
  assert.match(validateUnlockDate(new Date(now+101*365*24*60*60*1000).toISOString(),now) || "",/100 años/);
});
test("only paid approved Legado orders with catalog price and feature enable capsules",()=>{
  const base={orderStatus:"paid",paidAt:future,paymentId:"payment-1",providerStatus:"approved",orderAmount:70000,planSlug:"legado",planPrice:70000,featureEnabled:true};
  assert.equal(isTimeCapsuleEligible(base),true);
  assert.equal(isTimeCapsuleEligible({...base,planSlug:"homenaje"}),false);
  assert.equal(isTimeCapsuleEligible({...base,providerStatus:"pending"}),false);
  assert.equal(isTimeCapsuleEligible({...base,orderAmount:1}),false);
  assert.equal(isTimeCapsuleEligible({...base,featureEnabled:false}),false);
});
test("consent action is capsule-specific and update payload cannot be empty",()=>{
  const capsuleId="123e4567-e89b-42d3-a456-426614174000";
  assert.equal(timeCapsuleConsentSchema.safeParse({action:"publicConsent",capsuleId,enabled:true}).success,true);
  assert.equal(timeCapsuleConsentSchema.safeParse({action:"publicConsent",enabled:true}).success,false);
  assert.equal(timeCapsuleUpdateSchema.safeParse({}).success,false);
  assert.equal(timeCapsuleUpdateSchema.safeParse({capsuleId:"123e4567-e89b-42d3-a456-426614174000",message:"Updated"}).success,true);
  assert.equal(TIME_CAPSULE_LIMIT,10);
});
test("public SSR reads only allowlisted released capsules and the offline worker never calls private capsule APIs",()=>{
  const page=readFileSync("src/app/m/[slug]/page.tsx","utf8");
  const migration=readFileSync("supabase/migrations/019_secure_time_capsules.sql","utf8");
  const worker=readFileSync("public/sw.js","utf8");
  const api=readFileSync("src/app/api/memorials/[id]/time-capsules/route.ts","utf8");
  assert.match(page,/public_memorial_time_capsules/);
  // Public SSR and metadata generation are read-only; the independent worker owns release mutations.
  assert.doesNotMatch(page,/createAdminClient|release_due_time_capsules/);
  const queueWorker = readFileSync("workers/queue_worker.py", "utf8");
  assert.match(queueWorker,/def capsule_release_scheduler\(\)/);
  assert.match(queueWorker,/release_due_time_capsules\(capsule_db\)/);
  assert.match(migration,/set_time_capsule_public_consent/);
  assert.match(migration,/release_status='released'/);
  assert.match(migration,/tc\.unlock_date <= now\(\)/);
  assert.match(migration,/revoke all on public\.time_capsules from public,anon,authenticated/i);
  assert.match(api,/set_time_capsule_public_consent/);
  assert.match(api,/auth\.getUser\(\)/);
  assert.doesNotMatch(worker,/time-capsules/);
  assert.match(worker,/\/m\//);
  assert.match(worker,/capsuleRevision/);
  assert.match(worker,/valid\.capsuleRevision !== profile\.capsuleRevision/);
});

test("time capsule owner manager fails closed on the initial read and preserves its last snapshot on refresh failure",()=>{
  const ownerUi=readFileSync("src/components/memorials/MemorialTimeCapsulesManager.tsx","utf8");
  assert.match(ownerUi,/useState<Capsule\[\]\|null>\(null\)/);
  const refreshCatchStart=ownerUi.indexOf("}catch(e){");
  const refreshCatchEnd=ownerUi.indexOf("}finally{",refreshCatchStart);
  assert.ok(refreshCatchStart>=0&&refreshCatchEnd>refreshCatchStart);
  assert.doesNotMatch(ownerUi.slice(refreshCatchStart,refreshCatchEnd),/setCapsules\(null\)/);
  const memorialEffectStart=ownerUi.indexOf("useEffect(()=>{");
  const memorialEffectEnd=ownerUi.indexOf("},[refresh,memorialId]);",memorialEffectStart);
  assert.ok(memorialEffectStart>=0&&memorialEffectEnd>memorialEffectStart);
  assert.match(ownerUi.slice(memorialEffectStart,memorialEffectEnd),/setCapsules\(null\)/);
  assert.match(ownerUi,/if\(!capsules\)return <section/);
  assert.match(ownerUi,/Reintentar lectura/);
  assert.match(ownerUi,/Array\.isArray\(data\.capsules\)/);
  assert.match(ownerUi,/Todavía no creaste cápsulas/);
  assert.ok(ownerUi.indexOf("if(!capsules)return <section")<ownerUi.indexOf("Todavía no creaste cápsulas"));
});

test("a confirmed capsule mutation remains successful when its follow-up refresh fails",()=>{
  const ownerUi=readFileSync("src/components/memorials/MemorialTimeCapsulesManager.tsx","utf8");
  const actStart=ownerUi.indexOf("async function act(");
  const actEnd=ownerUi.indexOf("function resetForm()",actStart);
  assert.ok(actStart>=0 && actEnd>actStart);
  const act=ownerUi.slice(actStart,actEnd);
  const confirmed=act.indexOf("if(!response.ok)");
  const success=act.indexOf("setMessage(success)",confirmed);
  const refresh=act.indexOf("await refresh()",success);
  const returned=act.indexOf("return true",refresh);
  assert.ok(confirmed>=0 && success>confirmed && refresh>success && returned>refresh);
  assert.doesNotMatch(act.slice(refresh,returned),/return false/);
  assert.match(ownerUi,/if\(saved\)resetForm\(\)/);
});


test("capsule edits and deletes use atomic database operations with their audit events", () => {
  const api = readFileSync("src/app/api/memorials/[id]/time-capsules/route.ts", "utf8");
  const migration = readFileSync("supabase/migrations/048_atomic_time_capsule_mutations.sql", "utf8");
  const postgresTest = readFileSync("workers/tests/test_time_capsule_atomic_mutations_postgres.py", "utf8");
  assert.match(api, /rpc\("update_time_capsule_secure"/);
  assert.match(api, /rpc\("delete_time_capsule_secure"/);
  assert.doesNotMatch(api, /from\("time_capsules"\)\.update/);
  assert.doesNotMatch(api, /from\("time_capsules"\)\.delete/);
  assert.doesNotMatch(api, /recordEvent\(/);
  assert.match(migration, /create or replace function public\.update_time_capsule_secure/);
  assert.match(migration, /create or replace function public\.delete_time_capsule_secure/);
  assert.match(migration, /update public\.time_capsules[\s\S]*?insert into public\.time_capsule_events/);
  assert.match(migration, /insert into public\.time_capsule_events[\s\S]*?delete from public\.time_capsules/);
  assert.match(migration, /for update/);
  assert.match(migration, /revoke all on function public\.update_time_capsule_secure/);
  assert.match(migration, /revoke all on function public\.delete_time_capsule_secure/);
});


test("owner consent mutation does not run the global capsule release batch inline", () => {
  const api = readFileSync("src/app/api/memorials/[id]/time-capsules/route.ts", "utf8");
  const worker = readFileSync("workers/queue_worker.py", "utf8");
  const consent = api.indexOf('rpc("set_time_capsule_public_consent"');
  const response = api.indexOf("return json(data)", consent);
  assert.ok(consent >= 0 && response > consent);
  assert.doesNotMatch(api, /release_due_time_capsules/);
  assert.match(worker, /def capsule_release_scheduler\(\)/);
  assert.match(worker, /release_due_time_capsules\(capsule_db\)/);
});


test("capsule manager isolates snapshots and pending operations when the memorial changes",()=>{
  const ownerUi=readFileSync("src/components/memorials/MemorialTimeCapsulesManager.tsx","utf8");
  assert.match(ownerUi,/const requestVersion=useRef\(0\)/);
  assert.match(ownerUi,/const activeMemorialId=useRef<string\|null>\(null\)/);
  assert.match(ownerUi,/loadedMemorialId!==memorialId/);
  assert.match(ownerUi,/setCapsules\(null\)/);
  assert.match(ownerUi,/setLoadedMemorialId\(null\)/);
  assert.match(ownerUi,/setMessage\(""/);
  assert.match(ownerUi,/requestVersion\.current\+=1/);
  assert.match(ownerUi,/activeMemorialId\.current===requestedMemorialId/);
  assert.match(ownerUi,/version!==requestVersion\.current\|\|activeMemorialId\.current!==requestedMemorialId/);
  assert.match(ownerUi,/if\(activeMemorialId\.current!==requestedMemorialId\)return false/);
  assert.match(ownerUi,/if\(!loaded\|\|loadedMemorialId!==memorialId\)return <section/);
});


test("capsules may be created without text when multimedia is the content", () => {
  assert.equal(timeCapsuleCreateSchema.safeParse({title:"Un recuerdo para el futuro",message:"",unlockDate:future}).success,true);
  assert.equal(timeCapsuleCreateSchema.safeParse({title:"Un recuerdo para el futuro",unlockDate:future}).success,true);\n  assert.equal(timeCapsuleCreateSchema.parse({title:"Un recuerdo para el futuro",unlockDate:future}).message,"");
  const ownerUi=readFileSync("src/components/memorials/MemorialTimeCapsulesManager.tsx","utf8");
  const migration=readFileSync("supabase/migrations/20270102020000_time_capsule_media_first.sql","utf8");
  assert.match(ownerUi,/if\(!title\.trim\(\)\|\|!unlockAt\)return/);
  assert.match(ownerUi,/Cápsula multimedia sin mensaje escrito/);
  assert.match(migration,/coalesce\(btrim\(p_message\),''\)/);
  assert.match(migration,/create or replace function public\.create_time_capsule_secure/);
});
