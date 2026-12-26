import {readFileSync} from "node:fs";import {join} from "node:path";import test from "node:test";import assert from "node:assert/strict";const read=(p:string)=>readFileSync(join(process.cwd(),p),"utf8");
test("support schema is private, server-only and append-only",()=>{const s=read("supabase/migrations/062_private_support_center.sql");assert.match(s,/create table public\.support_tickets/);assert.match(s,/create table public\.support_ticket_messages/);assert.match(s,/enable row level security/);assert.match(s,/revoke all on public\.support_tickets,public\.support_ticket_messages from public,anon,authenticated/);assert.match(s,/support_ticket_messages_append_only/);assert.match(s,/grant execute on function public\.create_support_ticket\(uuid,text,text,text\) to service_role/);assert.match(s,/grant execute on function public\.append_support_ticket_message\(uuid,uuid,text,boolean,text\) to service_role/);});
test("user support endpoints authenticate, scope ownership and protect mutations",()=>{const a=read("src/app/api/support/tickets/route.ts"),b=read("src/app/api/support/tickets/[ticketId]/messages/route.ts");assert.match(a,/auth\.getUser\(\)/);assert.match(a,/\.eq\("user_id",user\.id\)/);assert.match(a,/isCrossSiteMutation/);assert.match(a,/create_support_ticket/);assert.match(b,/append_support_ticket_message/);assert.match(b,/p_is_admin:false/);});
test("admin endpoints require active admin context and guarded RPC",()=>{const a=read("src/app/api/admin/support/tickets/route.ts"),b=read("src/app/api/admin/support/tickets/[ticketId]/route.ts"),s=read("supabase/migrations/062_private_support_center.sql");assert.match(a,/getAdminContext\(\)/);assert.match(a,/support_ticket_messages/);assert.match(b,/getAdminContext\(\)/);assert.match(b,/append_support_ticket_message/);assert.match(s,/g\.access_level='admin' and g\.scope in \('operations','global'\)/);});
test("both dashboards expose support conversations",()=>{const d=read("src/app/dashboard/page.tsx"),a=read("src/components/admin/AdminConsole.tsx"),u=read("src/components/dashboard/SupportCenter.tsx"),i=read("src/components/admin/SupportInbox.tsx");assert.match(d,/SupportCenter/);assert.match(a,/SupportInbox/);assert.match(u,/api\/support\/tickets/);assert.match(i,/api\/admin\/support\/tickets/);assert.match(i,/Enviar respuesta y actualizar estado/);});

test("security matrices include every new support route and keep the complete API inventory synchronized",()=>{const a=read("docs/API_SECURITY_MATRIX_HITO_036.md"),b=read("docs/API_SECURITY_MATRIX_HITO036.md");for(const matrix of [a,b]){assert.equal(matrix.split("| /api/").length-1,63);assert.ok(matrix.includes("/api/support/tickets"));assert.ok(matrix.includes("/api/admin/support/tickets"));assert.ok(matrix.includes("/api/account/deletion"));assert.ok(matrix.includes("/api/admin/account-deletions"));}});


test("support inbox APIs expose bounded stable server-side pagination",()=>{
  const admin=read("src/app/api/admin/support/tickets/route.ts"),owner=read("src/app/api/support/tickets/route.ts");
  for(const source of [admin,owner]){
    assert.match(source,/PAGE_SIZE=50/);
    assert.match(source,/MAX_OFFSET=100_000/);
    assert.match(source,/Number\.isSafeInteger/);
    assert.match(source,/\.range\(offset,offset\+PAGE_SIZE\)/);
    assert.match(source,/\.order\("id",\{ascending:false\}\)/);
    assert.match(source,/hasMore:/);
    assert.match(source,/nextOffset:/);
    assert.match(source,/private, no-store/);
  }
  assert.match(admin,/getAdminContext\(\)/);
  assert.match(owner,/auth\.getUser\(\)/);
  assert.match(owner,/\.eq\("user_id",user\.id\)/);
});

test("support inbox interfaces preserve conversations while loading additional pages",()=>{
  const admin=read("src/components/admin/SupportInbox.tsx"),owner=read("src/components/dashboard/SupportCenter.tsx");
  for(const source of [admin,owner]){
    assert.match(source,/Cargar más/);
    assert.match(source,/setTickets\(current=>/);
    assert.match(source,/new Set\(current\.map\(ticket=>ticket\.id\)\)/);
    assert.match(source,/requestId=useRef\(0\)/);
    assert.match(source,/setHasMore\(Boolean\(data\.hasMore\)\)/);
    assert.match(source,/role="alert"/);
  }
  assert.ok(admin.includes("status=${encodeURIComponent(filter)}"));
  assert.match(owner,/api\/support\/tickets\?offset=/);
});


test("support ticket pagination accepts decimal offsets on both owner and admin inboxes",()=>{
  const admin=read("src/app/api/admin/support/tickets/route.ts"),owner=read("src/app/api/support/tickets/route.ts");
  for(const source of [admin,owner]){
    assert.match(source,/!\/\^\\d\{1,6\}\$\/\.test\(rawOffset\)/);
  }
  const offsetPattern=/^\d{1,6}$/;
  for(const value of ["0","1","50","100000","100001"])assert.match(value,offsetPattern);
  for(const value of ["","-1","1000000","1.5","abc","\\0"])assert.doesNotMatch(value,offsetPattern);
});
