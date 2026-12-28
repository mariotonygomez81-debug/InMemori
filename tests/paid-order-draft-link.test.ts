import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkoutRequestSchema } from "../src/lib/payments/checkout";
import { getCheckoutIdempotencyKey, clearCheckoutIdempotencyKey } from "../src/lib/payments/checkout-session";

const read=(path:string)=>readFileSync(path,"utf8");
const draftId="4c46f3b9-1d80-4d34-9f2a-4e9f5b2e0f88";
const key="5c46f3b9-1d80-4d34-9f2a-4e9f5b2e0f88";

test("checkout accepts an optional draft UUID but rejects forged ownership fields",()=>{
 assert.equal(checkoutRequestSchema.safeParse({plan:"homenaje",idempotencyKey:key}).success,true);
 assert.equal(checkoutRequestSchema.safeParse({plan:"homenaje",idempotencyKey:key,memorialId:draftId}).success,true);
 assert.equal(checkoutRequestSchema.safeParse({plan:"homenaje",idempotencyKey:key,memorialId:"not-a-uuid"}).success,false);
 assert.equal(checkoutRequestSchema.safeParse({plan:"homenaje",idempotencyKey:key,memorialId:draftId,userId:draftId}).success,false);
});

test("checkout idempotency keys are isolated per memorial and survive retries",()=>{
 const values=new Map<string,string>();
 const storage={getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>{values.set(k,v)},removeItem:(k:string)=>{values.delete(k)}};
 const a=getCheckoutIdempotencyKey("homenaje",storage,()=>key,draftId);
 const b=getCheckoutIdempotencyKey("homenaje",storage,()=>"6c46f3b9-1d80-4d34-9f2a-4e9f5b2e0f88","7c46f3b9-1d80-4d34-9f2a-4e9f5b2e0f88");
 assert.notEqual(a,b);
 assert.equal(getCheckoutIdempotencyKey("homenaje",storage,()=>{throw new Error("must reuse")},draftId),a);
 clearCheckoutIdempotencyKey("homenaje",storage,draftId);
 assert.equal(values.size,1);
});

test("checkout binds only an active owner-scoped private draft to its order",()=>{
 const route=read("src/app/api/checkout/route.ts");
 assert.match(route,/\.eq\("id", parsed\.data\.memorialId\)\.eq\("user_id", user\.id\)/);
 assert.match(route,/!draft\.is_preview_draft \|\| draft\.is_public \|\| draft\.archived_at/);
 assert.match(route,/memorial_id: selectedMemorial\?\.id \?\? null/);
 assert.match(route,/order\.memorial_id !== selectedMemorial\.id/);
 assert.match(route,/\.is\("memorial_id", null\)/);
});

test("provider-approved webhook links the paid order to its private draft via restricted RPC",()=>{
 const webhook=read("src/app/api/webhooks/mercadopago/route.ts");
 const migration=read("supabase/migrations/063_paid_order_private_draft_link.sql");
 assert.match(webhook,/payment\.status === "approved" && order\.memorial_id/);
 assert.match(webhook,/admin\.rpc\("link_paid_order_memorial"/);
 assert.match(webhook,/if \(memorialLinkError \|\| linked !== true\)/);
 assert.match(migration,/create unique index orders_memorial_id_unique/);
 assert.match(migration,/mp_provider_status is distinct from 'approved'/);
 assert.match(migration,/and user_id=v_order\.user_id/);
 assert.match(migration,/v_memorial\.is_preview_draft is distinct from true/);
 assert.match(migration,/grant execute on function public\.link_paid_order_memorial\(uuid\) to service_role/);
 assert.match(migration,/revoke all on function public\.link_paid_order_memorial\(uuid\) from public,anon,authenticated/);
});

test("private preview carries the same draft into plan checkout and paid wizard continuation",()=>{
 const preview=read("src/app/dashboard/memorials/[id]/preview/page.tsx");
 const checkout=read("src/app/checkout/[plan]/page.tsx");
 const start=read("src/components/checkout/CheckoutStart.tsx");
 const wizard=read("src/app/dashboard/create/[orderId]/page.tsx");
 assert.ok(preview.includes("/checkout/") && preview.includes("memorial=${memorial.id}"));
 assert.ok(preview.includes("memorial.order_id") && preview.includes("/dashboard/create/"));
 assert.match(checkout,/searchParams: Promise<\{ memorial\?: string \}>/);
 assert.match(start,/memorialId \? \{ memorialId \} : \{\}/);
 assert.ok(wizard.includes('.eq("order_id", order.id).eq("user_id", user.id)'));
 assert.ok(wizard.includes("isPaidOrder(order.status, order.paid_at, order.mp_payment_id, order.mp_provider_status)"));
});

test("a draft with an in-flight checkout cannot be archived before the payment webhook resolves",()=>{
 const archive=read("src/app/api/memorials/[id]/archive/route.ts");
 assert.ok(archive.includes('.eq("memorial_id", id).eq("user_id", user.id)'));
 assert.ok(archive.includes("if (checkoutOrder)"));
 assert.ok(archive.includes("No se puede archivar mientras se confirma el pago"));
});

test("migration CI applies and asserts Hito 158 on disposable PostgreSQL",()=>{
 const workflow=read(".github/workflows/migration-chain-postgres.yml");
 assert.ok(workflow.includes("063_paid_order_private_draft_link.sql"));
 assert.ok(workflow.includes("PAID_ORDER_DRAFT_LINK_RPC_GRANTS_MISMATCH"));
});


test("checkout association and draft archiving serialize on the same memorial row",()=>{
 const migration=read("supabase/migrations/063_paid_order_private_draft_link.sql");
 assert.match(migration,/create trigger orders_guard_memorial_private_draft[\s\S]*?before insert or update of memorial_id, user_id on public\.orders/i);
 assert.match(migration,/from public\.memorials[\s\S]*?for update/i);
 assert.match(migration,/create or replace function public\.archive_free_memorial_draft[\s\S]*?for update[\s\S]*?from public\.orders[\s\S]*?memorial_id=p_memorial_id and user_id=p_owner_id/i);
 assert.match(migration,/DRAFT_CHECKOUT_IN_PROGRESS/);
 assert.equal((migration.match(/as \$\$/g)||[]).length,3);
 assert.equal((migration.match(/^\$\$;$/gm)||[]).length,3);
});
