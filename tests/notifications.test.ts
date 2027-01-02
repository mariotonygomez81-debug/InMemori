import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

test("notifications are created only from persisted order transitions and admin support replies", () => {
  const sql = read("supabase/migrations/067_owner_scoped_in_app_notifications.sql");
  assert.match(sql, /create table public\.user_notifications/);
  assert.match(sql, /unique check\(char_length\(source_key\)/);
  assert.match(sql, /user_notifications_owner_feed_idx/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on public\.user_notifications from public,anon,authenticated/);
  assert.match(sql, /order_status_event_notify_owner/);
  assert.match(sql, /new\.event_type<>'status_changed'/);
  assert.match(sql, /support_admin_reply_notify_owner/);
  assert.match(sql, /new\.sender_role<>'admin'/);
  assert.match(sql, /on conflict\(source_key\) do nothing/);
  assert.match(sql, /USER_NOTIFICATION_CONTENT_IMMUTABLE/);
  assert.match(sql, /USER_NOTIFICATION_READ_STATE_MONOTONIC/);
  assert.match(sql, /USER_NOTIFICATION_IMMUTABLE/);
  assert.doesNotMatch(sql, /grant[^;]*user_notifications[^;]*authenticated/i);
  assert.match(sql, /grant select,insert,update,delete on public\.user_notifications to service_role/);
  assert.match(sql, /auth\.role\(\),''\)='service_role'/);
  const erasureWorker = read("workers/account_deletion_processor.py");
  assert.match(erasureWorker, /data\["user_notifications"\]/);
  assert.match(erasureWorker, /notifications_removed/);
  assert.match(erasureWorker, /remove_account_deletion_notifications/);
  assert.match(sql, /ACCOUNT_DELETION_NOTIFICATION_MANIFEST_INCOMPLETE/);
  assert.match(sql, /ACCOUNT_DELETION_NOTIFICATION_STAGE_INVALID/);
});

test("notification API authenticates owners, never trusts a supplied owner id, and uses no-store", () => {
  const api = read("src/app/api/notifications/route.ts");
  assert.match(api, /auth\.getUser\(\)/);
  assert.match(api, /\.eq\("user_id", user\.id\)/);
  assert.match(api, /isCrossSiteMutation/);
  assert.match(api, /readJsonBodyLimited\(request, 2048\)/);
  assert.match(api, /private, no-store/);
  assert.match(api, /notificationId: z\.string\(\)\.uuid\(\)/);
  assert.doesNotMatch(api, /userId|ownerId/);
  assert.match(api, /\.is\("read_at", null\)/);
  assert.match(api, /PAGE_SIZE = 50/);
  assert.match(api, /MAX_OFFSET = 100000/);
  assert.match(api, /searchParams\.get\("offset"\)/);
  assert.match(api, /Number\.isSafeInteger\(offset\)/);
  assert.match(api, /\.range\(offset, offset \+ PAGE_SIZE\)/);
  assert.match(api, /hasMore/);
  assert.match(api, /nextOffset/);
});

test("customer dashboard exposes persistent order and support notifications", () => {
  const dashboard = read("src/app/dashboard/page.tsx");
  const ui = read("src/components/dashboard/NotificationCenter.tsx");
  assert.match(dashboard, /NotificationCenter/);
  assert.match(dashboard, /label: "Avisos"/);
  assert.match(ui, /api\/notifications/);
  assert.match(ui, /markAll/);
  assert.match(ui, /Marcar como leída/);
  assert.match(ui, /Ver conversación/);
  assert.match(ui, /Ver pedido/);
  assert.ok(ui.includes('item.href === "/dashboard#ordenes"'));
  assert.ok(ui.includes('"/dashboard?section=ordenes"'));
  assert.ok(ui.includes('"/dashboard?section=soporte"'));
  assert.ok(ui.includes("<Link href={destination}"));
  assert.match(dashboard, /<section id="avisos" aria-labelledby="avisos-heading"/);
  assert.match(dashboard, /<h1 id="avisos-heading" className="sr-only">Avisos<\/h1>/);
  assert.match(dashboard, /<h1 className="mt-1 font-display text-2xl font-semibold">Mis órdenes<\/h1>/);
  assert.match(dashboard, /<h1 className="mt-1 font-display text-2xl font-semibold">Crear una historia<\/h1>/);
  assert.match(dashboard, /label: "Crear una historia"/);
  assert.match(dashboard, /crear: "Crear una historia"/);
  assert.doesNotMatch(dashboard, /label: "Crear historia"|crear: "Crear historia"/);
  assert.match(dashboard, /<h1 className="mt-1 font-display text-2xl font-semibold">Mis historias<\/h1>/);
  assert.match(dashboard, /<h1 className="mt-1 font-display text-2xl font-semibold">Tu cuenta<\/h1>/);
  assert.doesNotMatch(dashboard, /<h2 className="mt-1 font-display text-2xl font-semibold">(Mis órdenes|Crear una historia|Mis historias|Tu cuenta)<\/h2>/);
  assert.match(ui, /<div aria-busy=\{loading \|\| loadingMore\} className="min-w-0">/);
  assert.doesNotMatch(ui, /<section id="avisos"/);
  assert.match(ui, /no-store/);
  assert.match(ui, /loadingMore/);
  assert.match(ui, /Cargar más avisos/);
  assert.match(ui, /requestSequence/);
  assert.match(ui, /current\.map\(item => item\.id\)/);
  assert.match(ui, /items\.length === 0 && !error/);
});

test("both API security matrices include the owner-scoped notification route", () => {
  const a = read("docs/API_SECURITY_MATRIX_HITO_036.md");
  const b = read("docs/API_SECURITY_MATRIX_HITO036.md");
  for (const matrix of [a, b]) {
    assert.ok(matrix.split("| /api/").length - 1 >= 72, "the API inventory must retain its established route coverage");
    assert.match(matrix, /\/api\/health\/live/);
    assert.match(matrix, /\/api\/notifications/);
    assert.match(matrix, /GET, PATCH/);
  }
});


test("a confirmed read-state mutation invalidates older in-flight notification queries", () => {
  const ui = read("src/components/dashboard/NotificationCenter.tsx");
  const mutation = ui.slice(ui.indexOf("async function markRead"));
  const confirmed = mutation.indexOf("if (!response.ok)");
  const invalidate = mutation.indexOf("requestSequence.current += 1;");
  const localUpdate = mutation.indexOf("setItems(current => current.map");
  assert.ok(confirmed >= 0, "the server mutation must be confirmed first");
  assert.ok(invalidate > confirmed, "only a confirmed mutation invalidates pending reads");
  assert.ok(localUpdate > invalidate, "stale reads are invalidated before local state changes");
  assert.match(mutation, /requestSequence\.current \+= 1;/);
});


test("notification feed validates server-side status filters without changing owner scope or unread totals", () => {
  const api = read("src/app/api/notifications/route.ts");
  assert.match(api, /searchParams\.get\("status"\)/);
  assert.match(api, /status !== "all" && status !== "unread"/);
  assert.match(api, /status === "unread"/);
  assert.match(api, /feedQuery\.is\("read_at", null\)/);
  assert.match(api, /\.eq\("user_id", user\.id\)/);
  assert.match(api, /unread\.count/);
  assert.match(api, /headers: noStore/);
});

test("notification filter changes preserve the last confirmed feed and roll back after a failed request", () => {
  const ui = read("src/components/dashboard/NotificationCenter.tsx");
  assert.match(ui, /useState<"all" \| "unread">\("all"\)/);
  assert.match(ui, /status=\$\{requestedFilter\}/);
  assert.match(ui, /aria-pressed=\{filter === "all"\}/);
  assert.match(ui, /aria-pressed=\{filter === "unread"\}/);
  assert.match(ui, /function changeFilter\(nextFilter: "all" \| "unread"\)/);
  assert.match(ui, /setFilter\(nextFilter\)/);
  assert.match(ui, /appliedFilterRef\.current = requestedFilter/);
  assert.match(ui, /skipFilterLoadRef\.current = true/);
  assert.match(ui, /setFilter\(appliedFilterRef\.current\)/);
  assert.match(ui, /Se conserva la bandeja anterior/);
  const changeFilter = ui.slice(ui.indexOf("function changeFilter"), ui.indexOf("async function markRead"));
  assert.doesNotMatch(changeFilter, /setItems\(\[\]\)/);
  assert.doesNotMatch(changeFilter, /setNextOffset\(null\)/);
  assert.match(ui, /mantenemos visibles tus avisos actuales hasta confirmar la respuesta/);
});

test("notification center switches server filters and refreshes unread items after a confirmed read", () => {
  const ui = read("src/components/dashboard/NotificationCenter.tsx");
  const mutation = ui.slice(ui.indexOf("async function markRead"));
  const confirmed = mutation.indexOf("if (!response.ok)");
  const refresh = mutation.indexOf('await load(0, false, "unread")');
  assert.ok(confirmed >= 0, "the server mutation must be confirmed first");
  assert.ok(refresh > confirmed, "unread feed refresh must follow a confirmed PATCH");
});
