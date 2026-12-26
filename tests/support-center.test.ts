import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

test("support schema is private, server-only and append-only", () => {
  const schema = read("supabase/migrations/062_private_support_center.sql");
  assert.match(schema, /create table public\\.support_tickets/);
  assert.match(schema, /create table public\\.support_ticket_messages/);
  assert.match(schema, /enable row level security/);
  assert.match(schema, /revoke all on public\\.support_tickets,public\\.support_ticket_messages from public,anon,authenticated/);
  assert.match(schema, /support_ticket_messages_append_only/);
  assert.match(schema, /grant execute on function public\\.create_support_ticket\\(uuid,text,text,text\\) to service_role/);
  assert.match(schema, /grant execute on function public\\.append_support_ticket_message\\(uuid,uuid,text,boolean,text\\) to service_role/);
});

test("owner support endpoints authenticate, enforce ticket ownership and protect mutations", () => {
  const list = read("src/app/api/support/tickets/route.ts");
  const messages = read("src/app/api/support/tickets/[ticketId]/messages/route.ts");
  assert.match(list, /auth\\.getUser\\(\\)/);
  assert.match(list, /\\.eq\\("user_id",user\\.id\\)/);
  assert.match(list, /isCrossSiteMutation/);
  assert.match(list, /create_support_ticket/);
  assert.match(messages, /auth\\.getUser\\(\\)/);
  assert.match(messages, /\\.eq\\("user_id", user\\.id\\)/);
  assert.match(messages, /append_support_ticket_message/);
  assert.match(messages, /p_is_admin: false/);
  assert.match(messages, /NOT_OWNED/);
});

test("admin support endpoints require an active admin context and append-only RPC", () => {
  const list = read("src/app/api/admin/support/tickets/route.ts");
  const messages = read("src/app/api/admin/support/tickets/[ticketId]/route.ts");
  const schema = read("supabase/migrations/062_private_support_center.sql");
  assert.match(list, /getAdminContext\\(\\)/);
  assert.match(messages, /getAdminContext\\(\\)/);
  assert.match(messages, /append_support_ticket_message/);
  assert.match(messages, /p_is_admin: true/);
  assert.match(schema, /g\\.access_level='admin' and g\\.scope in \\('operations','global'\\)/);
});

test("support list APIs return conversation metadata only, not unbounded message histories", () => {
  const admin = read("src/app/api/admin/support/tickets/route.ts");
  const owner = read("src/app/api/support/tickets/route.ts");
  assert.doesNotMatch(admin, /from\\("support_ticket_messages"\\)/);
  assert.doesNotMatch(owner, /from\\("support_ticket_messages"\\)/);
  assert.match(admin, /getAdminContext\\(\\)/);
  assert.match(owner, /auth\\.getUser\\(\\)/);
  assert.match(owner, /\\.eq\\("user_id",user\\.id\\)/);
  for (const source of [admin, owner]) {
    assert.match(source, /PAGE_SIZE=50/);
    assert.match(source, /MAX_OFFSET=100_000/);
    assert.match(source, /Number\\.isSafeInteger/);
    assert.match(source, /\\.range\\(offset,offset\\+PAGE_SIZE\\)/);
    assert.match(source, /hasMore:/);
    assert.match(source, /nextOffset:/);
    assert.match(source, /private, no-store/);
  }
});

test("owner and admin message-history APIs return bounded stable pages in chronological order", () => {
  const owner = read("src/app/api/support/tickets/[ticketId]/messages/route.ts");
  const admin = read("src/app/api/admin/support/tickets/[ticketId]/route.ts");
  for (const source of [owner, admin]) {
    assert.match(source, /PAGE_SIZE = 50/);
    assert.match(source, /MAX_OFFSET = 100_000/);
    assert.match(source, /Number\\.isSafeInteger/);
    assert.match(source, /\\.order\\("created_at", \\{ ascending: false \\}\\)\\.order\\("id", \\{ ascending: false \\}\\)/);
    assert.match(source, /\\.range\\(offset, offset \\+ PAGE_SIZE\\)/);
    assert.match(source, /slice\\(0, PAGE_SIZE\\)\\.reverse\\(\\)/);
    assert.match(source, /hasMore:/);
    assert.match(source, /nextOffset:/);
    assert.match(source, /private, no-store/);
  }
  assert.match(owner, /\\.eq\\("ticket_id", ticketId\\)/);
  assert.match(admin, /\\.eq\\("ticket_id", ticketId\\)/);
  assert.match(owner, /\\.eq\\("user_id", user\\.id\\)/);
  assert.match(admin, /export async function PATCH/);
});

test("both dashboards fetch messages only for the selected conversation and support loading older pages", () => {
  const owner = read("src/components/dashboard/SupportCenter.tsx");
  const admin = read("src/components/admin/SupportInbox.tsx");
  for (const [source, phrase] of [[owner, "Cargar mensajes anteriores"], [admin, "Cargar mensajes anteriores"]] as const) {
    assert.match(source, /messagesLoading/);
    assert.match(source, /messagesLoadingMore/);
    assert.match(source, /messagesHasMore/);
    assert.match(source, /messagesNextOffset/);
    assert.match(source, /messageRequestId=useRef\\(0\\)/);
    assert.match(source, /messagesRefreshVersion/);
    assert.ok(source.includes(phrase));
    assert.match(source, /setMessages\\(current=>/);
    assert.match(source, /new Set\\(current\\.map\\(item=>item\\.id\\)\\)/);
    assert.match(source, /role="alert"/);
  }
  assert.match(owner, /api\\/support\\/tickets\\/\\$\\{ticketId\\}\\/messages\\?offset=0/);
  assert.match(admin, /api\\/admin\\/support\\/tickets\\/\\$\\{ticketId\\}\\?offset=0/);
  assert.doesNotMatch(owner, /selected\\.messages/);
  assert.doesNotMatch(admin, /selected\\.messages/);
});

test("both dashboards remain connected to account and admin support areas", () => {
  const dashboard = read("src/app/dashboard/page.tsx");
  const adminConsole = read("src/components/admin/AdminConsole.tsx");
  assert.match(dashboard, /SupportCenter/);
  assert.match(adminConsole, /SupportInbox/);
});

test("security matrices include paginated message-history reads and preserve the complete API inventory", () => {
  const first = read("docs/API_SECURITY_MATRIX_HITO_036.md");
  const second = read("docs/API_SECURITY_MATRIX_HITO036.md");
  for (const matrix of [first, second]) {
    assert.equal(matrix.split("| /api/").length - 1, 63);
    assert.ok(matrix.includes("/api/support/tickets"));
    assert.ok(matrix.includes("/api/admin/support/tickets"));
    assert.ok(matrix.includes("GET, POST"));
    assert.ok(matrix.includes("GET, PATCH"));
    assert.ok(matrix.includes("50 mensajes"));
    assert.ok(matrix.includes("titular autenticado"));
  }
});
