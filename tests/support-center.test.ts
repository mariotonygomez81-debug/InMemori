import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { buildSupportSubjectPattern, normalizeSupportSubjectQuery } from "../src/lib/support/search";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

test("support schema is private, server-only and append-only", () => {
  const schema = read("supabase/migrations/062_private_support_center.sql");
  assert.ok(schema.includes("create table public.support_tickets"));
  assert.ok(schema.includes("create table public.support_ticket_messages"));
  assert.ok(schema.includes("enable row level security"));
  assert.ok(schema.includes("revoke all on public.support_tickets,public.support_ticket_messages from public,anon,authenticated"));
  assert.ok(schema.includes("support_ticket_messages_append_only"));
  assert.ok(schema.includes("grant execute on function public.create_support_ticket(uuid,text,text,text) to service_role"));
  assert.ok(schema.includes("grant execute on function public.append_support_ticket_message(uuid,uuid,text,boolean,text) to service_role"));
});

test("owner support endpoints authenticate, enforce ticket ownership and protect mutations", () => {
  const list = read("src/app/api/support/tickets/route.ts");
  const messages = read("src/app/api/support/tickets/[ticketId]/messages/route.ts");
  assert.ok(list.includes("auth.getUser()"));
  assert.ok(list.includes('.eq("user_id",user.id)'));
  assert.ok(list.includes("isCrossSiteMutation"));
  assert.ok(list.includes("create_support_ticket"));
  assert.ok(messages.includes("auth.getUser()"));
  assert.ok(messages.includes('.eq("user_id", user.id)'));
  assert.ok(messages.includes("append_support_ticket_message"));
  assert.ok(messages.includes("p_is_admin: false"));
  assert.ok(messages.includes("NOT_OWNED"));
});

test("admin support endpoints require an active admin context and append-only RPC", () => {
  const list = read("src/app/api/admin/support/tickets/route.ts");
  const messages = read("src/app/api/admin/support/tickets/[ticketId]/route.ts");
  const schema = read("supabase/migrations/062_private_support_center.sql");
  assert.ok(list.includes("getAdminContext()"));
  assert.ok(messages.includes("getAdminContext()"));
  assert.ok(messages.includes("append_support_ticket_message"));
  assert.ok(messages.includes("p_is_admin: true"));
  assert.ok(schema.includes("g.access_level='admin' and g.scope in ('operations','global')"));
});

test("support list APIs return conversation metadata only, not unbounded message histories", () => {
  const admin = read("src/app/api/admin/support/tickets/route.ts");
  const owner = read("src/app/api/support/tickets/route.ts");
  assert.ok(!admin.includes('from("support_ticket_messages")'));
  assert.ok(!owner.includes('from("support_ticket_messages")'));
  assert.ok(admin.includes("getAdminContext()"));
  assert.ok(owner.includes("auth.getUser()"));
  assert.ok(owner.includes('.eq("user_id",user.id)'));
  for (const source of [admin, owner]) {
    assert.ok(source.includes("PAGE_SIZE=50"));
    assert.ok(source.includes("MAX_OFFSET=100_000"));
    assert.ok(source.includes("Number.isSafeInteger"));
    assert.ok(source.includes(".range(offset,offset+PAGE_SIZE)"));
    assert.ok(source.includes("hasMore:"));
    assert.ok(source.includes("nextOffset:"));
    assert.ok(source.includes("private, no-store"));
  }
});

test("owner and admin message-history APIs return bounded stable pages in chronological order", () => {
  const owner = read("src/app/api/support/tickets/[ticketId]/messages/route.ts");
  const admin = read("src/app/api/admin/support/tickets/[ticketId]/route.ts");
  for (const source of [owner, admin]) {
    assert.ok(source.includes("PAGE_SIZE = 50"));
    assert.ok(source.includes("MAX_OFFSET = 100_000"));
    assert.ok(source.includes("Number.isSafeInteger"));
    assert.ok(source.includes('.order("created_at", { ascending: false }).order("id", { ascending: false })'));
    assert.ok(source.includes(".range(offset, offset + PAGE_SIZE)"));
    assert.ok(source.includes(".slice(0, PAGE_SIZE).reverse()"));
    assert.ok(source.includes("hasMore:"));
    assert.ok(source.includes("nextOffset:"));
    assert.ok(source.includes("private, no-store"));
  }
  assert.ok(owner.includes('.eq("ticket_id", ticketId)'));
  assert.ok(admin.includes('.eq("ticket_id", ticketId)'));
  assert.ok(owner.includes('.eq("user_id", user.id)'));
  assert.ok(admin.includes("export async function PATCH"));
});

test("both dashboards fetch messages only for the selected conversation and support loading older pages", () => {
  const owner = read("src/components/dashboard/SupportCenter.tsx");
  const admin = read("src/components/admin/SupportInbox.tsx");
  for (const source of [owner, admin]) {
    assert.ok(source.includes("messagesLoading"));
    assert.ok(source.includes("messagesLoadingMore"));
    assert.ok(source.includes("messagesHasMore"));
    assert.ok(source.includes("messagesNextOffset"));
    assert.ok(source.includes("messageRequestId=useRef(0)"));
    assert.ok(source.includes("messagesRefreshVersion"));
    assert.ok(source.includes("Cargar mensajes anteriores"));
    assert.ok(source.includes("setMessages(current=>"));
    assert.ok(source.includes("new Set(current.map(item=>item.id))"));
    assert.ok(source.includes('role="alert"'));
  }
  assert.ok(owner.includes("/api/support/tickets/${ticketId}/messages?offset=0"));
  assert.ok(admin.includes("/api/admin/support/tickets/${ticketId}?offset=0"));
  assert.ok(!owner.includes("selected.messages"));
  assert.ok(!admin.includes("selected.messages"));
});

test("both dashboards remain connected to account and admin support areas", () => {
  const dashboard = read("src/app/dashboard/page.tsx");
  const adminConsole = read("src/components/admin/AdminConsole.tsx");
  assert.ok(dashboard.includes("SupportCenter"));
  assert.ok(adminConsole.includes("SupportInbox"));
});

test("security matrices include paginated message-history reads and preserve the complete API inventory", () => {
  const first = read("docs/API_SECURITY_MATRIX_HITO_036.md");
  const second = read("docs/API_SECURITY_MATRIX_HITO036.md");
  const routeInventory = (matrix: string) =>
    Array.from(matrix.matchAll(/^\| (\/api\/[^|]+) \|/gm), (match) => match[1].trim());
  const firstRoutes = routeInventory(first);
  const secondRoutes = routeInventory(second);
  assert.ok(firstRoutes.length >= 72, "the API inventory must retain its established route coverage");
  assert.equal(new Set(firstRoutes).size, firstRoutes.length, "the first API matrix must not duplicate routes");
  assert.equal(new Set(secondRoutes).size, secondRoutes.length, "the second API matrix must not duplicate routes");
  assert.deepEqual([...firstRoutes].sort(), [...secondRoutes].sort(), "the two maintained API matrices must contain the same routes");
  for (const matrix of [first, second]) {
    assert.ok(matrix.includes("/api/health/live"));
    assert.ok(matrix.includes("/api/support/tickets"));
    assert.ok(matrix.includes("/api/admin/support/tickets"));
    assert.ok(matrix.includes("GET, POST"));
    assert.ok(matrix.includes("GET, PATCH"));
    assert.ok(matrix.includes("50 mensajes"));
    assert.ok(matrix.includes("user_id autenticado"));
  }
});


test("owner support list validates status filters and applies them before pagination", () => {
  const owner = read("src/app/api/support/tickets/route.ts");
  assert.ok(owner.includes('params.get("status")??"all"'));
  assert.ok(owner.includes('["all","active","waiting_user","resolved"]'));
  assert.ok(owner.includes('.in("status",["open","in_progress"])'));
  assert.ok(owner.includes('.eq("status","waiting_user")'));
  assert.ok(owner.includes('.in("status",["resolved","closed"])'));
  assert.ok(owner.indexOf('.in("status",["open","in_progress"])') < owner.indexOf(".range(offset,offset+PAGE_SIZE)"));
  assert.ok(owner.indexOf('.in("status",["resolved","closed"])') < owner.indexOf(".range(offset,offset+PAGE_SIZE)"));
  assert.ok(owner.includes('!["all","active","waiting_user","resolved"].includes(status)'));
  assert.ok(owner.includes("{status:400,headers:noStore}"));
  assert.ok(owner.includes('Filtro de estado inválido'));
});

test("owner support center exposes accessible server-side status filters for every page", () => {
  const owner = read("src/components/dashboard/SupportCenter.tsx");
  assert.ok(owner.includes('type TicketFilter="all"|"active"|"waiting_user"|"resolved"'));
  assert.ok(owner.includes('useState<TicketFilter>("all")'));
  assert.ok(owner.includes('aria-pressed={filter===option.value}'));
  assert.ok(owner.includes('Todas'));
  assert.ok(owner.includes('Activas'));
  assert.ok(owner.includes('Esperando tu respuesta'));
  assert.ok(owner.includes('Resueltas'));
  assert.ok(owner.split('status=${filter}').length - 1 >= 2);
  assert.ok(owner.includes('setNextOffset(0)'));
  const filterChange=owner.slice(owner.indexOf("function changeFilter"),owner.indexOf("async function loadMore"));
  assert.ok(filterChange.includes("requestId.current+=1"),"changing filters invalidates any in-flight page request");
  assert.doesNotMatch(filterChange,/setTickets\(\[\]\)/,"the previous conversations remain visible until the new filter succeeds");
  assert.ok(owner.includes("appliedFilterRef.current=filter"),"the last successfully applied filter is tracked for rollback");
  assert.ok(owner.includes("setFilter(appliedFilterRef.current)"),"a failed filter request restores the last successful filter");
});

test("support subject search normalizes empty, trimmed and bounded queries", () => {
  assert.deepEqual(normalizeSupportSubjectQuery(null), { query: null, invalid: false });
  assert.deepEqual(normalizeSupportSubjectQuery("   "), { query: null, invalid: false });
  assert.deepEqual(normalizeSupportSubjectQuery("  Funeral familiar  "), { query: "Funeral familiar", invalid: false });
  assert.deepEqual(normalizeSupportSubjectQuery("a".repeat(100)), { query: "a".repeat(100), invalid: false });
  assert.deepEqual(normalizeSupportSubjectQuery("a".repeat(101)), { query: null, invalid: true });
});

test("support subject search escapes LIKE wildcards as literal text", () => {
  assert.equal(buildSupportSubjectPattern(String.raw`100%_\path`), String.raw`%100\%\_\\path%`);
});

test("admin support list validates and applies subject search before pagination", () => {
  const api = read("src/app/api/admin/support/tickets/route.ts");
  assert.ok(api.includes('params.get("q")'));
  assert.ok(api.includes("normalizeSupportSubjectQuery"));
  assert.ok(api.includes("buildSupportSubjectPattern"));
  assert.ok(api.includes('.ilike("subject",buildSupportSubjectPattern(search.query))'));
  const subjectFilter=api.indexOf('.ilike("subject",buildSupportSubjectPattern(search.query))');
  const pagination=api.search(/\.range\(offset,offset\+PAGE_SIZE\)/);
  assert.ok(subjectFilter>=0,"the subject filter must be applied to the query");
  assert.ok(pagination>=0,"the admin support list must remain paginated");
  assert.ok(subjectFilter<pagination,"subject search must be applied before pagination");
  assert.ok(api.includes("{status:400,headers:noStore}"));
  assert.ok(api.indexOf("if(search.invalid)") < api.indexOf('from("support_tickets")'));
});

test("admin support inbox submits, clears and preserves subject search across pages", () => {
  const ui = read("src/components/admin/SupportInbox.tsx");
  assert.ok(ui.includes('aria-label="Buscar por asunto"'));
  assert.ok(ui.includes('type="search"'));
  assert.ok(ui.includes("Aplicar búsqueda"));
  assert.ok(ui.includes("Limpiar"));
  assert.ok(ui.split('params.set("q",search)').length - 1 >= 2);
  assert.ok(ui.includes("requestId.current+=1"));
  assert.ok(ui.includes("setNextOffset(0)"));
});


test("admin support list validates the six existing categories and applies category before pagination", () => {
  const api = read("src/app/api/admin/support/tickets/route.ts");
  assert.ok(api.includes('params.get("category")'));
  assert.ok(api.includes('["all","account","stories","orders","payments","technical","other"]'));
  assert.ok(api.includes('.eq("category",category)'));
  const categoryFilter=api.indexOf('.eq("category",category)');
  const pagination=api.search(/\.range\(offset,offset\+PAGE_SIZE\)/);
  assert.ok(categoryFilter>=0,"the category filter must be applied to the query");
  assert.ok(pagination>=0,"the admin support list must remain paginated");
  assert.ok(categoryFilter<pagination,"category filtering must happen before pagination");
  assert.ok(api.includes("Filtro de tema inválido"));
  assert.ok(api.indexOf("if(!categories.includes(category))") < api.indexOf('from("support_tickets")'));
});

test("admin support inbox exposes an accessible category filter and preserves it across pages", () => {
  const ui = read("src/components/admin/SupportInbox.tsx");
  assert.ok(ui.includes('useState("all")'));
  assert.ok(ui.includes('aria-label="Tema"'));
  assert.ok(ui.includes("Todos los temas"));
  assert.ok(ui.split('params.set("category",category)').length - 1 >= 2);
  assert.ok(ui.includes("changeCategory(event.target.value)"));
  assert.ok(ui.includes("setNextOffset(0)"));
  assert.ok(ui.includes("requestId.current+=1"));
});

test("admin support category changes preserve status and subject search", () => {
  const ui = read("src/components/admin/SupportInbox.tsx");
  assert.ok(ui.includes('new URLSearchParams({status:filter,offset:"0"})'));
  assert.ok(ui.includes('new URLSearchParams({status:filter,offset:String(offset)})'));
  assert.ok(ui.includes('if(search)params.set("q",search)'));
  assert.ok(ui.includes("setFilter("));
  assert.ok(ui.includes("setSearch("));
});

test("admin support inbox safely renders invalid activity and message timestamps", () => {
  const ui = read("src/components/admin/SupportInbox.tsx");
  assert.ok(ui.includes("const date=(value:string)=>{"));
  assert.ok(ui.includes("Number.isNaN(parsed.getTime())?null"));
  assert.ok(ui.includes('date(ticket.last_activity_at)?<time dateTime={ticket.last_activity_at}>'));
  assert.ok(ui.includes("Actividad reciente sin fecha disponible"));
  assert.ok(ui.includes("<time dateTime={ticket.last_activity_at}>"));
  assert.ok(ui.includes('date(message.created_at)??"Fecha no disponible"'));
});


test("admin support message timestamps expose machine-readable time semantics with a safe fallback", () => {
  const ui = read("src/components/admin/SupportInbox.tsx");
  assert.ok(ui.includes('<time dateTime={message.created_at}>{date(message.created_at)??"Fecha no disponible"}</time>'));
  assert.ok(ui.includes('date(message.created_at)??"Fecha no disponible"'));
});


test("owner support message timestamps expose machine-readable time semantics and invalid-date fallback", () => {
  const ui = read("src/components/dashboard/SupportCenter.tsx");
  assert.ok(ui.includes('<time dateTime={message.created_at}>{date(message.created_at)??"Fecha no disponible"}</time>'));
  assert.ok(ui.includes('date(message.created_at)??"Fecha no disponible"'));
});


test("owner support empty state distinguishes no tickets from an empty active filter", () => {
  const owner = read("src/components/dashboard/SupportCenter.tsx");
  assert.ok(owner.includes('filter==="all"?"Todavía no abriste solicitudes de soporte.":"No hay conversaciones en este filtro."'));
  assert.ok(owner.includes('onClick={()=>changeFilter("all")}'));
  assert.ok(owner.includes("Ver todas las conversaciones"));
  assert.ok(owner.includes("focus-visible:outline"));
});


test("admin support inbox uses a mobile master-detail flow without changing ticket actions", () => {
  const ui = read("src/components/admin/SupportInbox.tsx");
  assert.match(ui, /mobileDetailOpen/);
  assert.match(ui, /inmemori-support-ticket-list hidden lg:block/);
  assert.match(ui, /inmemori-support-ticket-detail hidden lg:block/);
  assert.match(ui, /setMobileDetailOpen\(true\)/);
  assert.match(ui, /setMobileDetailOpen\(false\)/);
  assert.match(ui, /Volver a solicitudes/);
  assert.match(ui, /setNextStatus\(ticket\.status==="open"\?"in_progress":"waiting_user"\)/);
});
