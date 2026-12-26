import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read=(path:string)=>readFileSync(path,"utf8");

test("Hito 161 adds constrained carrier and HTTPS tracking data without weakening verified dispatch",()=>{
  const sql=read("supabase/migrations/064_order_carrier_tracking_details.sql");
  assert.match(sql,/add column tracking_carrier text/);
  assert.match(sql,/add column tracking_url text/);
  assert.match(sql,/tracking_url ~\* '\^https:\/\//);
  assert.match(sql,/ADMIN_TRACKING_DETAILS_REQUIRED/);
  assert.match(sql,/order_row\.paid_at is null/);
  assert.match(sql,/order_row\.mp_provider_status is distinct from 'approved'/);
  assert.match(sql,/order_row\.status='printed' and p_next_status='shipped'/);
  assert.match(sql,/for update/);
  assert.match(sql,/tracking_host/);
  assert.match(sql,/revoke all on function public\.admin_advance_order_fulfillment\(uuid,uuid,text,text,text,text\)/);
  assert.match(sql,/grant execute on function public\.admin_advance_order_fulfillment\(uuid,uuid,text,text,text,text\) to service_role/);
});

test("admin dispatch requires carrier, tracking code and HTTPS URL and delegates transition to server-only RPC",()=>{
  const api=read("src/app/api/admin/orders/[id]/route.ts");
  assert.match(api,/trackingCarrier: z\.string\(\)\.trim\(\)\.min\(2\)\.max\(80\)/);
  assert.match(api,/trackingUrl: z\.string\(\)\.url\(\)\.max\(500\)/);
  assert.match(api,/new URL\(value\)\.protocol === "https:"/);
  assert.match(api,/admin_advance_order_fulfillment/);
  assert.match(api,/p_tracking_carrier/);
  assert.match(api,/p_tracking_url/);
  assert.match(api,/ADMIN_TRACKING_DETAILS_REQUIRED/);
});

test("owner order status returns shipment details only after matching the authenticated order owner",()=>{
  const api=read("src/app/api/orders/[orderId]/status/route.ts");
  assert.match(api,/auth\.getUser\(\)/);
  assert.match(api,/\.eq\("id", orderId\)\.eq\("user_id", user\.id\)/);
  assert.match(api,/tracking_carrier: order\.tracking_carrier/);
  assert.match(api,/tracking_url: order\.tracking_url/);
  assert.match(api,/private, no-store/);
});

test("admin UI collects carrier and tracking link in an accessible form instead of an unstructured prompt",()=>{
  const form=read("src/components/admin/OrderShipmentForm.tsx");
  const ui=read("src/components/admin/AdminConsole.tsx");
  assert.match(form,/aria-label="Registrar despacho"/);
  assert.match(form,/Transportista/);
  assert.match(form,/Código de seguimiento/);
  assert.match(form,/Enlace HTTPS de seguimiento/);
  assert.match(form,/role="alert"/);
  assert.match(form,/Confirmar despacho/);
  assert.match(ui,/OrderShipmentForm orderId=\{order\.id\} onSaved=\{load\}/);
});

test("customer dashboard displays carrier and opens only HTTPS tracking links in a separate safe context",()=>{
  const dashboard=read("src/app/dashboard/page.tsx");
  const item=read("src/components/dashboard/OrderStatusItem.tsx");
  assert.match(dashboard,/tracking_code,tracking_carrier,tracking_url/);
  assert.match(item,/tracking_carrier/);
  assert.match(item,/tracking_url && \/\^https:/);
  assert.match(item,/target="_blank" rel="noopener noreferrer"/);
});
