import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read=(path:string)=>readFileSync(path,"utf8");

test("Hito 154 records every order status transition in an append-only owner-scoped table",()=>{
 const sql=read("supabase/migrations/061_customer_order_tracking_timeline.sql");
 assert.match(sql,/create table public\.order_status_events/);
 assert.match(sql,/event_type in \('created','status_changed','snapshot'\)/);
 assert.match(sql,/enable row level security/);
 assert.match(sql,/order_status_events_owner_read/);
 assert.match(sql,/o\.user_id=auth\.uid\(\)/);
 assert.match(sql,/after insert or update of status on public\.orders/);
 assert.match(sql,/record_order_status_event/);
 assert.match(sql,/ORDER_STATUS_EVENT_IMMUTABLE/);
 assert.match(sql,/before update or delete on public\.order_status_events/);
 assert.match(sql,/event_type='snapshot'/);
 assert.match(sql,/revoke all on public\.order_status_events from public,anon,authenticated/);
 assert.match(sql,/grant select on public\.order_status_events to authenticated,service_role/);
});

test("customer order status endpoint returns tracking and history only after verifying ownership",()=>{
 const api=read("src/app/api/orders/[orderId]/status/route.ts");
 assert.match(api,/auth\.getUser\(\)/);
 assert.match(api,/\.eq\("id", orderId\)\.eq\("user_id", user\.id\)/);
 assert.match(api,/tracking_code,tracking_carrier,tracking_url/);
 assert.match(api,/from\("order_status_events"\)/);
 assert.match(api,/\.eq\("order_id", orderId\)/);
 assert.match(api,/status_events: statusEvents \?\? \[\]/);
 assert.match(api,/private, no-store/);
});

test("dashboard and order card display current shipment code and chronological status events without customer mutations",()=>{
 const dashboard=read("src/app/dashboard/page.tsx");
 const collection=read("src/components/dashboard/OrderCollection.tsx");
 const item=read("src/components/dashboard/OrderStatusItem.tsx");
 assert.match(dashboard,/tracking_code,tracking_carrier,tracking_url,created_at,plans/);
 assert.match(dashboard,/from\("order_status_events"\)/);
 assert.match(dashboard,/OrderCollection/);
 assert.match(collection,/<OrderStatusItem/);
 assert.match(collection,/initialStatusEvents=\{loadedEvents\.filter/);
 assert.match(item,/Seguimiento de tu pedido/);
 assert.match(item,/Seguimiento del envío/);
 assert.match(item,/tracking_carrier/);
 assert.match(item,/tracking_url/);
 assert.match(item,/noopener noreferrer/);
 assert.match(item,/status_events\.map/);
 assert.match(item,/Actualizar seguimiento/);
 assert.match(item,/event_type === "snapshot"/);
 assert.match(item,/fetch\("\/api\/checkout\/retry"/);
 assert.match(item,/fetch\(`\/api\/orders\/\$\{order\.id\}\/status`, \{\s*cache:/);
});
