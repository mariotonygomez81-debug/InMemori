import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

const read=(path:string)=>readFileSync(join(process.cwd(),path),"utf8");

test("migration 054 unifies account types and preserves B2B partner relationships",()=>{
  const sql=read("supabase/migrations/054_unified_account_types_and_partner_relationships.sql");
  assert.match(sql,/create table public\.partner_accounts/);
  assert.match(sql,/insert into public\.partner_accounts/);
  assert.match(sql,/update public\.profiles set role='user' where role='partner'/);
  assert.match(sql,/check \(role in \('user','admin'\)\)/);
  assert.match(sql,/access_level='admin'/);
  assert.match(sql,/scope in \('operations','global'\)/);
  assert.match(sql,/drop function if exists public\.is_superadmin/);
  assert.match(sql,/grant_platform_admin_access/);
  assert.match(sql,/is_active_partner/);
});


test("server admin context authenticates user and reads effective database grant",()=>{
  const helper=read("src/lib/admin/server.ts");
  assert.match(helper,/session\.auth\.getUser\(\)/);
  assert.match(helper,/session\.rpc\("get_current_admin_access"\)/);
  assert.match(helper,/access_level/);
  assert.match(helper,/scope/);
  assert.match(helper,/createAdminClient\(\)/);
  assert.doesNotMatch(helper,/user_metadata|app_metadata|role\s*:/);
});

test("admin middleware and dashboard link rely on database-granted access",()=>{
  const middleware=read("middleware.ts");
  const dashboard=read("src/app/dashboard/page.tsx");
  assert.match(middleware,/rpc\("get_current_admin_access"\)/);
  assert.match(middleware,/adminAccess\.scope/);
  assert.match(dashboard,/rpc\("get_current_admin_access"\)/);
  assert.match(dashboard,/href="\/admin"/);
});

test("admin order APIs expose provider-verified status and only allow fulfillment RPC",()=>{
  const list=read("src/app/api/admin/orders/route.ts");
  const update=read("src/app/api/admin/orders/[id]/route.ts");
  assert.match(list,/getAdminContext\(\)/);
  assert.match(list,/mp_provider_status/);
  assert.match(list,/paymentVerified/);
  assert.match(list,/const \{ mp_payment_id, user_id, \.\.\.safeOrder \} = order/);
  assert.match(list,/Boolean\(order\.paid_at && mp_payment_id && order\.mp_provider_status === "approved"\)/);
  assert.match(update,/admin_advance_order_fulfillment/);
  assert.match(update,/mark_printed/);
  assert.match(update,/trackingCode/);
  assert.match(update,/trackingCarrier/);
  assert.match(update,/trackingUrl/);
  assert.match(update,/protocol === "https:"/);
  assert.doesNotMatch(update,/apply_verified_mercadopago_payment|status:\s*z\.enum/);
});

test("admin directory is read-only for memorial personal data; role grants are global-scope",()=>{
  const memorials=read("src/app/api/admin/memorials/route.ts");
  const access=read("src/app/api/admin/access/route.ts");
  const users=read("src/app/api/admin/users/route.ts");
  assert.match(memorials,/getAdminContext\(\)/);
  assert.doesNotMatch(memorials,/biography|grave_lat|grave_lng|access_pin|condolences|time_capsules/);
  assert.match(access,/scope !== "global"/);
  assert.match(access,/grant_platform_admin_access/);
  assert.match(access,/revoke_platform_admin_access/);
  assert.match(users,/scope !== "global"/);
});

test("admin console presents scoped context and live operational indicators",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  assert.match(ui,/Centro de Administración/);
  assert.match(ui,/inmemori-admin-section-context/);
  assert.match(ui,/Acceso global autorizado/);
  assert.match(ui,/Acceso operativo autorizado/);
  assert.match(ui,/inmemori-admin-overview-strip/);
  assert.match(ui,/metrics\?\.verifiedPaidOrders/);
  assert.match(ui,/metrics\?\.totalMemorials/);
  assert.match(ui,/aria-label="Indicadores operativos"/);
});

test("admin console keeps personal moderation and consent outside administrative capabilities",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  assert.match(ui,/InMemori · Centro de Administración/);
  assert.match(ui,/Pagos verificados/);
  assert.match(ui,/Órdenes y logística/);
  assert.match(ui,/OrderShipmentForm/);
  assert.match(ui,/Directorio de homenajes/);
  assert.match(ui,/Conceder acceso/);
  assert.match(ui,/Auditoría administrativa/);
  assert.match(ui,/currentLabel/);
  assert.doesNotMatch(ui,/Aprobar condolencia|Retirar consentimiento|Editar biografía/);
});


test("B2B commission settlement is durable, append-only, verified and audited",()=>{
  const sql=read("supabase/migrations/045_partner_commission_settlements.sql");
  const api=read("src/app/api/admin/commissions/route.ts");
  const ui=read("src/components/admin/PartnerCommissionSettlementPanel.tsx");
  const consoleUi=read("src/components/admin/AdminConsole.tsx");
  assert.match(sql,/create table public\.partner_commission_settlements/);
  assert.match(sql,/create table public\.partner_commission_settlement_items/);
  assert.match(sql,/unique\(order_id\)/);
  assert.match(sql,/mp_provider_status is distinct from 'approved'/);
  assert.match(sql,/order_row\.paid_at is null/);
  assert.match(sql,/partner\.commission\.settlement_recorded/);
  assert.match(sql,/reject_partner_commission_settlement_mutation/);
  assert.match(sql,/grant execute on function public\.admin_record_partner_commission_settlement/);
  assert.match(api,/getAdminContext\(\)/);
  assert.match(api,/admin_record_partner_commission_settlement/);
  assert.match(api,/readJsonBodyLimited/);
  assert.match(ui,/Registrar liquidación realizada/);
  assert.match(ui,/no transfiere dinero/);
  assert.match(consoleUi,/Comisiones B2B/);
});

test("platform admin console exposes real tools and a global-scope user directory",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  assert.match(ui,/Centro de herramientas/);
  assert.match(ui,/Directorio de usuarios/);
  assert.match(ui,/accessScope==="global"/);
  assert.match(ui,/No permite suplantar cuentas ni cambiar contraseñas/);
  assert.match(ui,/Los permisos se gestionan en la sección Permisos/);
  assert.match(ui,/no se exponen controles simulados/);
});




test("admin stale refreshes cannot change the default selected user",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  const loadStart=ui.indexOf("const load=useCallback(async()=>{");
  const loadEnd=ui.indexOf("},[accessScope,currentUserId]);",loadStart);
  assert.ok(loadStart>=0&&loadEnd>loadStart);
  const load=ui.slice(loadStart,loadEnd);
  const responseGuard=load.indexOf("if(requestId!==loadRequestId.current)return;");
  const selectedUserUpdate=load.indexOf("setSelectedUser(currentSelected=>");
  assert.ok(responseGuard>=0&&selectedUserUpdate>responseGuard,"only the latest refresh may initialize or preserve the selected user");
  assert.match(load,/currentSelected===currentUserId/);
  assert.match(load,/!nextUsers\.some\(item=>item\.id===currentSelected\)/);
  assert.match(load,/const eligible=nextUsers\.find\(item=>item\.id!==currentUserId\)/);
});

test("admin QR plate links are hidden and cleared when their signed URL expires",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  assert.match(ui,/expiresAt:number/);
  assert.match(ui,/const expiresAt=Date\.now\(\)\+60_000/);
  assert.match(ui,/expiresAt>Date\.now\(\)/);
  assert.match(ui,/},60_000\)/);
  assert.match(ui,/current\[memorialId\]\?\.expiresAt!==expiresAt/);
  assert.match(ui,/delete nextDownloads\[memorialId\]/);
});

test("admin refresh ignores stale concurrent responses and stale failures",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  assert.match(ui,/const loadRequestId=useRef\(0\)/);
  assert.match(ui,/\},\[accessScope,currentUserId\]\);/,"refresh identity is scoped to the current administrator and access scope");
  assert.match(ui,/const requestId=\+\+loadRequestId\.current/);
  const loadStart=ui.indexOf("const load=useCallback(async()=>{");
  const loadEnd=ui.indexOf("},[accessScope,currentUserId]);",loadStart);
  assert.ok(loadStart>=0&&loadEnd>loadStart);
  const load=ui.slice(loadStart,loadEnd);
  const successGuard=load.indexOf("if(requestId!==loadRequestId.current)return;");
  const commit=load.indexOf("setMetrics(overview.metrics)");
  const catchStart=load.indexOf("}catch(e){");
  const failureGuard=load.indexOf("if(requestId!==loadRequestId.current)return;",catchStart);
  assert.ok(successGuard>=0&&successGuard<commit,"only the newest refresh may publish a successful snapshot");
  assert.ok(failureGuard>catchStart,"an older failed refresh must not clear a newer successful snapshot");
});

test("admin refresh publishes one coherent snapshot and clears stale data on any endpoint failure",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  const loadStart=ui.indexOf("const load=useCallback(async()=>{");
  const loadEnd=ui.indexOf("},[accessScope,currentUserId]);",loadStart);
  assert.ok(loadStart>=0&&loadEnd>loadStart);
  const load=ui.slice(loadStart,loadEnd);
  const commit=load.indexOf("setMetrics(overview.metrics)");
  const globalCheck=load.indexOf("if(!usersRes.ok||!auditRes.ok)");
  assert.ok(commit>globalCheck,"metrics must not commit before the global-scope endpoints succeed");
  assert.match(load,/setOrders\(orderData\.orders\?\?\[\]\)/);
  assert.match(load,/setUsers\(nextUsers\)/);
  assert.match(load,/setAudit\(nextAudit\)/);
  const catchBlock=load.slice(load.indexOf("}catch(e){"));
  assert.match(catchBlock,/setMetrics\(null\)/);
  assert.match(catchBlock,/setOrders\(\[\]\)/);
  assert.match(catchBlock,/setMemorials\(\[\]\)/);
  assert.match(catchBlock,/setUsers\(\[\]\)/);
  assert.match(catchBlock,/setAudit\(\[\]\)/);
});

test("admin QR plate generation tracks concurrent memorial requests independently",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  assert.match(ui,/const \[plateBusyIds,setPlateBusyIds\]=useState<Record<string,boolean>>\(\{\}\)/);
  assert.match(ui,/setPlateBusyIds\(current=>\(\{\.\.\.current,\[memorialId\]:true\}\)\)/);
  assert.match(ui,/delete next\[memorialId\]/);
  assert.match(ui,/Boolean\(plateBusyIds\[m\.id\]\)/);
  assert.doesNotMatch(ui,/plateBusyId===m\.id/);
});

test("admin QR plate feedback is isolated per memorial during concurrent generation",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  assert.match(ui,/const \[plateFeedback,setPlateFeedback\]=useState<Record<string,\{kind:"success"\|"error";message:string\}\>>\(\{\}\)/);
  const start=ui.indexOf("async function generateQrPlate(memorialId:string)");
  const end=ui.indexOf("\n  const filteredOrders=",start);
  assert.ok(start>=0&&end>start);
  const generate=ui.slice(start,end);
  assert.match(generate,/setPlateFeedback\(current=>\(\{\.\.\.current,\[memorialId\]:\{kind:"success"/);
  assert.match(generate,/setPlateFeedback\(current=>\(\{\.\.\.current,\[memorialId\]:\{kind:"error"/);
  assert.doesNotMatch(generate,/setError\(|setNotice\(/);
  assert.match(ui,/plateFeedback\[m\.id\]&&<p role="status"/);
});


test("admin QR plate generation rejects duplicate in-flight requests for the same memorial",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  assert.match(ui,/const plateInFlightIds=useRef\(new Set<string>\(\)\)/);
  const start=ui.indexOf("async function generateQrPlate(memorialId:string)");
  const end=ui.indexOf("\n  const filteredOrders=",start);
  assert.ok(start>=0&&end>start);
  const generate=ui.slice(start,end);
  assert.ok(generate.indexOf("if(plateInFlightIds.current.has(memorialId))return;")<generate.indexOf("plateInFlightIds.current.add(memorialId);"));
  assert.match(generate,/finally\s*\{\s*plateInFlightIds\.current\.delete\(memorialId\)/);
});


test("admin refresh never leaves the current administrator selected as the grant target",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  const loadStart=ui.indexOf("const load=useCallback(async()=>{");
  const loadEnd=ui.indexOf("},[accessScope,currentUserId]);",loadStart);
  assert.ok(loadStart>=0&&loadEnd>loadStart);
  const load=ui.slice(loadStart,loadEnd);
  assert.match(load,/currentSelected===currentUserId/);
  assert.match(load,/!nextUsers\.some\(item=>item\.id===currentSelected\)/);
  assert.match(load,/const eligible=nextUsers\.find\(item=>item\.id!==currentUserId\)/);
  assert.match(load,/setSelectedUser\(currentSelected=>/);
  assert.ok(load.includes(String.raw`?eligible?.id??""`) && load.includes(":currentSelected"),"preserve a still-valid non-actor selection and fall back to an eligible user");
});


test("global-scope user directory paginates beyond the first 200 users with stable ordering",()=>{
  const api=read("src/app/api/admin/users/route.ts");
  const ui=read("src/components/admin/AdminConsole.tsx");
  assert.match(api,/const PAGE_SIZE = 200/);
  assert.match(api,/searchParams\.get\("offset"\)/);
  assert.match(api,/Number\.isSafeInteger\(offset\)/);
  assert.match(api,/\.order\("created_at", \{ ascending: false \}\)/);
  assert.match(api,/\.order\("id", \{ ascending: false \}\)/);
  assert.match(api,/\.range\(offset, offset \+ PAGE_SIZE\)/);
  assert.match(api,/hasMore: rows\.length > PAGE_SIZE/);
  assert.match(api,/nextOffset: offset \+ page\.length/);
  assert.match(api,/\.in\("user_id", userIds\)/);
  assert.match(ui,/usersHasMore/);
  assert.match(ui,/loadMoreUsers/);
  assert.match(ui,/\/api\/admin\/users\?offset=/);
  assert.match(ui,/Cargar más usuarios/);
  assert.match(ui,/usersLoadingMore/);
});


test("global user directory searches by name, email or exact UUID on the server and preserves pagination",()=>{
  const api=read("src/app/api/admin/users/route.ts");
  const ui=read("src/components/admin/AdminConsole.tsx");
  assert.match(api,/searchParams\.get\("q"\)/);
  assert.match(api,/searchQuery\.length > 120/);
  assert.match(api,/criterio de búsqueda no es válido/);
  assert.match(api,/full_name\.ilike\.%\$\{searchQuery\}%/);
  assert.match(api,/email\.ilike\.%\$\{searchQuery\}%/);
  assert.match(api,/id\.eq\.\$\{searchQuery\}/);
  assert.match(api,/usersQuery\.or\(filters\)/);
  assert.match(api,/\.range\(offset, offset \+ PAGE_SIZE\)/);
  assert.match(ui,/async function searchUsers\(search=usersQuery\)/);
  assert.match(ui,/params\.set\("q",normalized\)/);
  assert.match(ui,/usersAppliedQuery\)params\.set\("q",usersAppliedQuery\)/);
  assert.match(ui,/Buscar nombre, correo o UUID/);
  assert.match(ui,/La búsqueda se aplica en el servidor/);
  assert.doesNotMatch(ui,/users\.filter\(u=>!query/);
});

test("a newer user search invalidates an older user-page response",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  assert.match(ui,/const usersRequestId=useRef\(0\)/);
  const searchStart=ui.indexOf("async function searchUsers");
  const searchEnd=ui.indexOf("async function loadMoreUsers",searchStart);
  const moreStart=searchEnd;
  const moreEnd=ui.indexOf("async function searchDirectory",moreStart);
  assert.ok(searchStart>=0&&searchEnd>searchStart&&moreEnd>moreStart);
  const search=ui.slice(searchStart,searchEnd);
  const more=ui.slice(moreStart,moreEnd);
  assert.match(search,/const requestId=\+\+usersRequestId\.current/);
  assert.match(search,/if\(requestId!==usersRequestId\.current\)return/);
  assert.match(more,/const requestId=usersRequestId\.current/);
  assert.match(more,/if\(requestId!==usersRequestId\.current\)return/);
  assert.match(ui,/currentUsersRequest===usersRequestId\.current/);
});

test("admin user pagination discards responses from an older directory refresh",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  const start=ui.indexOf("async function loadMoreUsers()");
  const end=ui.indexOf("\n  async function searchDirectory",start);
  assert.ok(start>=0&&end>start);
  const loadMore=ui.slice(start,end);
  assert.match(loadMore,/const requestId=usersRequestId\.current/);
  assert.match(loadMore,/if\(requestId!==usersRequestId\.current\)return/);
  assert.ok(loadMore.indexOf("if(requestId!==usersRequestId.current)return;")<loadMore.indexOf("setUsers(current=>"));
});


test("global-scope grant and revoke require an explicit validated reason and audit that exact reason",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  const api=read("src/app/api/admin/access/route.ts");
  assert.match(ui,/role="dialog" aria-modal="true"/);
  assert.match(ui,/aria-labelledby="access-reason-title"/);
  assert.match(ui,/aria-describedby="access-reason-help"/);
  assert.match(ui,/pattern="\[a-z\]\[a-z0-9_\]\{2,39\}"/);
  assert.match(ui,/openAccessRequest\("grant",selectedUser\)/);
  assert.match(ui,/openAccessRequest\("revoke",u\.id\)/);
  assert.match(ui,/async function submitAccessRequest\(\)/);
  assert.match(ui,/accessRequest\.action==="grant"\?"POST":"DELETE"/);
  assert.match(ui,/accessRequest\.action==="grant"\?\{scope:grantScope\}:\{\}/);
  assert.doesNotMatch(ui,/window\.prompt|window\.alert/);
  assert.doesNotMatch(ui,/admin_console_grant|admin_console_revocation/);
  assert.match(api,/reasonCode: z\.string\(\)\.trim\(\)\.regex/);
  assert.match(api,/p_reason_code: parsed\.data\.reasonCode/);
});

test("global plan pricing is authorized, transactional and audited without changing existing orders",()=>{
  const sql=read("supabase/migrations/055_admin_plan_price_management.sql");
  const api=read("src/app/api/admin/plans/route.ts");
  const panel=read("src/components/admin/PlanPricingPanel.tsx");
  const consoleUi=read("src/components/admin/AdminConsole.tsx");
  assert.match(sql,/admin_update_plan_price/);
  assert.match(sql,/scope = 'global'/);
  assert.match(sql,/for update/);
  assert.match(sql,/platform\.plan_price\.updated/);
  assert.match(sql,/previous_price_ars/);
  assert.match(sql,/new_price_ars/);
  assert.match(sql,/future_orders_only/);
  assert.match(sql,/grant execute on function public\.admin_update_plan_price/);
  assert.match(api,/context\.access\.scope !== "global"/);
  assert.match(api,/admin_update_plan_price/);
  assert.match(api,/readJsonBodyLimited/);
  assert.match(api,/priceSchema/);
  assert.match(panel,/El cambio solo afectará nuevas órdenes/);
  assert.match(panel,/Actualizar precio/);
  assert.match(consoleUi,/PlanPricingPanel/);
  assert.match(consoleUi,/accessScope==="global"/);
});


test("admin console exposes a collapsible lateral menu",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  const nav=read("src/components/admin/AdminNavigation.tsx");
  assert.match(ui,/<AdminNavigation groups=\{tabGroups\} active=\{tab\}/);
  assert.match(nav,/<aside className="inmemori-admin-sidebar">/);
  assert.match(nav,/<dialog ref=\{dialogRef\}/);
  assert.match(nav,/aria-expanded=\{open\} aria-controls=\{panelId\}/);
  assert.match(nav,/group\.items\.map\(\(\[id, label\]\)/);
  assert.match(nav,/aria-current=\{active === id \? "page" : undefined\}/);
  assert.doesNotMatch(nav,/<select|<optgroup/);
});


test("admin console distinguishes loading from empty or unavailable data and exposes refresh state",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  assert.match(ui,/const \[loading,setLoading\]=useState\(true\)/);
  assert.match(ui,/aria-busy=\{loading\}/);
  assert.match(ui,/loading\?"Actualizando…":"↻ Actualizar"/);
  assert.match(ui,/loading\?"Cargando usuarios…":"No hay usuarios para este criterio\."/);
  assert.match(ui,/loading\|\|ordersSearching\?"Buscando órdenes…":"No hay órdenes que coincidan\."/);
  assert.match(ui,/loading\|\|memorialsSearching\?"Buscando homenajes…":"No hay homenajes que coincidan\."/);
});

test("admin refresh does not refetch the entire console when the access target changes",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  assert.match(ui,/setSelectedUser\(currentSelected=>/);
  assert.match(ui,/\},\[accessScope,currentUserId\]\);/);
  assert.doesNotMatch(ui,/\},\[accessScope,currentUserId,selectedUser\]\);/);
});

test("admin memorial directory explicitly flags contradictory public-draft state",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  assert.match(ui,/m\.is_public&&m\.is_preview_draft\?"Estado inconsistente"/);
  assert.match(ui,/m\.is_public&&m\.published_at\?"Publicado":m\.is_preview_draft\?"Borrador privado":"Privado"/);
});


test("admin grant selector excludes the acting administrator and labels only the two account types",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  assert.match(ui,/users\.filter\(u=>u\.id!==currentUserId\)\.map/);
  assert.match(ui,/u\.role==="admin"\?"Administrador":"Usuario"/);
  assert.match(ui,/No hay accesos administrativos activos en los usuarios cargados/);
});


test("admin overview counts private drafts separately from public-draft anomalies",()=>{
  const api=read("src/app/api/admin/overview/route.ts");
  const ui=read("src/components/admin/AdminConsole.tsx");
  assert.match(api,/\.eq\("is_preview_draft", true\)\.eq\("is_public", false\)/);
  assert.match(api,/inconsistentMemorials/);
  assert.match(api,/\.eq\("is_preview_draft", true\)\.eq\("is_public", true\)/);
  assert.match(api,/inconsistentMemorialStates: inconsistentMemorials\.count \?\? 0/);
  assert.match(ui,/inconsistentMemorialStates:number/);
  assert.match(ui,/\["Borradores privados",metrics\?\.previewDrafts\]/);
  assert.match(ui,/\["Estados públicos inconsistentes",metrics\?\.inconsistentMemorialStates\]/);
});

test("admin order list provides human-readable states and server-side status filters",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  const api=read("src/app/api/admin/orders/route.ts");
  assert.match(ui,/const orderStatusLabel=/);
  assert.match(ui,/pending_payment:"Pago pendiente"/);
  assert.match(ui,/queued_render:"En cola de producción"/);
  assert.match(ui,/ready_to_print:"Lista para imprimir"/);
  assert.match(ui,/orderStatusFilter/);
  assert.match(ui,/Todos los estados/);
  assert.match(ui,/const paymentStatusLabel=/);
  assert.match(ui,/paymentStatusLabel\(order\)/);
  assert.match(api,/const allowedStatuses = \["all","draft","pending_payment","paid","queued_render","ready_to_print","printed","shipped","payment_rejected","payment_cancelled","payment_exception"\]/);
  assert.match(api,/\.eq\("mp_provider_status", "rejected"\)/);
  assert.match(api,/\.in\("mp_provider_status", \["refunded", "partially_refunded", "charged_back"\]\)/);
});

test("admin orders and memorials directories search and paginate on the server without fixed recent-record caps",()=>{
  const orders=read("src/app/api/admin/orders/route.ts");
  const memorials=read("src/app/api/admin/memorials/route.ts");
  const ui=read("src/components/admin/AdminConsole.tsx");
  for(const api of [orders,memorials]){
    assert.match(api,/const PAGE_SIZE = 50/);
    assert.match(api,/params\.get\("offset"\)/);
    assert.match(api,/Number\.isSafeInteger\(Number\(rawOffset\)\)/);
    assert.match(api,/\.range\(offset, offset \+ PAGE_SIZE\)/);
    assert.match(api,/hasMore:/);
    assert.match(api,/nextOffset:/);
    assert.match(api,/Cache-Control.*no-store/);
  }
  assert.match(orders,/profiles[\s\S]*?select\("id"\)/);
  assert.match(orders,/tracking_code\.ilike/);
  assert.match(memorials,/slug\.ilike/);
  assert.match(memorials,/full_name\.ilike/);
  assert.match(ui,/searchDirectory/);
  assert.match(ui,/loadMoreOrders/);
  assert.match(ui,/loadMoreMemorials/);
  assert.match(ui,/Cargar más órdenes/);
  assert.match(ui,/Cargar más homenajes/);
  assert.match(ui,/Búsqueda y filtros aplicados en servidor/);
});

test("global audit history is paginated and filtered on the server with stable ordering",()=>{
  const api=read("src/app/api/admin/audit/route.ts");
  const ui=read("src/components/admin/AdminConsole.tsx");
  assert.match(api,/context\.access\.scope !== "global"/);
  assert.match(api,/const PAGE_SIZE = 50/);
  assert.match(api,/params\.get\("offset"\)/);
  assert.match(api,/params\.get\("action"\)/);
  assert.match(api,/params\.get\("targetType"\)/);
  assert.match(api,/params\.get\("targetId"\)/);
  assert.match(api,/const TARGET_TYPES = new Set/);
  for(const type of ["all","order","user_access","platform"])assert.match(api,new RegExp(`"${type}"`));
  assert.match(api,/\.order\("created_at", \{ ascending: false \}\)/);
  assert.match(api,/\.order\("id", \{ ascending: false \}\)/);
  assert.match(api,/\.range\(offset, offset \+ PAGE_SIZE\)/);
  assert.match(api,/hasMore:/);
  assert.match(api,/nextOffset:/);
  assert.match(api,/Cache-Control.*no-store/);
  assert.doesNotMatch(api,/\.limit\(100\)/);
  assert.match(ui,/searchAudit/);
  assert.match(ui,/loadMoreAudit/);
  assert.match(ui,/Aplicar filtros/);
  assert.match(ui,/Cargar más eventos/);
  assert.match(ui,/auditAppliedFilters/);
  assert.match(ui,/Los filtros se aplican en el servidor/);
});


test("global access management can page through all users before granting or revoking access",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  const start=ui.indexOf('{tab==="access"&&accessScope==="global"');
  const end=ui.indexOf('{tab==="render-review"',start);
  assert.ok(start>=0&&end>start);
  const accessPanel=ui.slice(start,end);
  assert.match(accessPanel,/\{users\.length\} usuarios cargados/);
  assert.match(accessPanel,/usersHasMore\?/);
  assert.match(accessPanel,/loadMoreUsers\(\)/);
  assert.match(accessPanel,/Cargar más usuarios para gestionar permisos/);
  assert.match(accessPanel,/usersLoadingMore\|\|loading/);
  assert.match(accessPanel,/usuarios cargados/);
  assert.match(accessPanel,/users\.filter\(u=>u\.adminAccess/);
});



test("admin order and memorial directory searches discard stale responses and isolate pagination generations",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  assert.match(ui,/const ordersRequestId=useRef\(0\)/);
  assert.match(ui,/const memorialsRequestId=useRef\(0\)/);
  const loadStart=ui.indexOf("const load=useCallback(async()=>{");
  const loadEnd=ui.indexOf("},[accessScope,currentUserId]);",loadStart);
  assert.ok(loadStart>=0&&loadEnd>loadStart);
  const refresh=ui.slice(loadStart,loadEnd);
  assert.match(refresh,/const currentOrdersRequest=\+\+ordersRequestId\.current/);
  assert.match(refresh,/const currentMemorialsRequest=\+\+memorialsRequestId\.current/);
  assert.match(refresh,/if\(currentOrdersRequest===ordersRequestId\.current\)/);
  assert.match(refresh,/if\(currentMemorialsRequest===memorialsRequestId\.current\)/);

  const searchStart=ui.indexOf("async function searchDirectory");
  const ordersStart=ui.indexOf("async function loadMoreOrders",searchStart);
  const memorialsStart=ui.indexOf("async function loadMoreMemorials",ordersStart);
  const actionStart=ui.indexOf("async function runAction",memorialsStart);
  assert.ok(searchStart>=0&&ordersStart>searchStart&&memorialsStart>ordersStart&&actionStart>memorialsStart);
  const search=ui.slice(searchStart,ordersStart);
  const orders=ui.slice(ordersStart,memorialsStart);
  const memorials=ui.slice(memorialsStart,actionStart);
  assert.match(search,/target==="orders"\?\+\+ordersRequestId\.current:\+\+memorialsRequestId\.current/);
  assert.match(search,/if\(!isCurrent\(\)\)return/);
  assert.match(search,/if\(isCurrent\(\)\)setError/);
  assert.match(search,/if\(isCurrent\(\)\)/);
  assert.match(orders,/const requestId=ordersRequestId\.current/);
  assert.match(orders,/if\(requestId!==ordersRequestId\.current\)return/);
  assert.match(orders,/if\(requestId===ordersRequestId\.current\)setError/);
  assert.match(orders,/if\(requestId===ordersRequestId\.current\)setOrdersLoadingMore\(false\)/);
  assert.match(memorials,/const requestId=memorialsRequestId\.current/);
  assert.match(memorials,/if\(requestId!==memorialsRequestId\.current\)return/);
  assert.match(memorials,/if\(requestId===memorialsRequestId\.current\)setError/);
  assert.match(memorials,/if\(requestId===memorialsRequestId\.current\)setMemorialsLoadingMore\(false\)/);
  assert.match(ui,/ordersSearching/);
  assert.match(ui,/memorialsSearching/);
});

test("admin tools center exposes every operational section and gates platform-wide tools",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  const start=ui.indexOf('{tab==="tools"&&<section');
  const end=ui.indexOf('{tab==="users"',start);
  assert.ok(start>=0&&end>start,"the tools center must be a distinct navigable section");
  const panel=ui.slice(start,end);
  for(const [label,tab] of [
    ["Pedidos y producción","orders"],
    ["Homenajes y perfiles","memorials"],
    ["Centro de soporte","support"],
    ["Videos y procesamiento","videos"],
    ["Aliados y comisiones","commissions"],
    ["Moderación de condolencias","moderation"],
    ["Resumen de plataforma","overview"],
    ["Directorio de usuarios","users"],
    ["Permisos administrativos","access"],
    ["Auditoría global","audit"],
    ["Revisión de archivos MP4","render-review"],
    ["Planes y precios","plans"],
    ["Solicitudes de privacidad","privacy"]
  ] as const){
    assert.ok(panel.includes(label),`the tools center must expose ${label}`);
    assert.ok(panel.includes(`selectTab("${tab}")`),`the ${label} action must open its matching section`);
  }
  assert.match(panel,/accessScope==="global"&&<article/);
  assert.match(panel,/no se exponen controles simulados/i);
});


test("admin tools expose authenticated per-worker runtime health without leaking infrastructure internals",()=>{
  const api=read("src/app/api/admin/runtime/route.ts");
  const panel=read("src/components/admin/RuntimeHealthPanel.tsx");
  const consoleUi=read("src/components/admin/AdminConsole.tsx");
  assert.match(api,/getAdminContext\(\)/);
  assert.match(api,/runtime = "nodejs"/);
  assert.match(api,/127\.0\.0\.1/);
  assert.match(api,/healthz/);
  assert.match(api,/inmemori-worker-supervisor/);
  assert.match(api,/AbortSignal\.timeout/);
  assert.match(api,/Cache-Control.*no-store/);
  assert.match(api,/workers/);
  assert.doesNotMatch(api,/SUPABASE_SERVICE_ROLE_KEY|YOUTUBE_REFRESH_TOKEN|process\.env/);
  assert.match(panel,/\/api\/admin\/runtime/);
  assert.match(panel,/render/);
  assert.match(panel,/youtube/);
  assert.match(panel,/account-deletion/);
  assert.match(panel,/memorial-audio-cleanup/);
  assert.match(panel,/heartbeatAgeSeconds/);
  assert.match(panel,/restartCount/);
  assert.match(panel,/disabled/);
  assert.match(consoleUi,/<RuntimeHealthPanel\s*\/>/);
});

test("admin runtime endpoint is registered in the route security matrix",()=>{
  const matrix=read("docs/API_SECURITY_MATRIX_HITO_036.md");
  assert.ok(matrix.includes("72 rutas src/app/api"));
  assert.match(matrix,/\| \/api\/admin\/runtime \| GET \|/);
});

test("admin visual navigation retains scoped groups and the dark sidebar",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  const styles=read("src/app/globals.css");
  assert.match(ui,/accessScope==="global"/);
  assert.match(ui,/RuntimeHealthPanel/);
  assert.match(styles,/\.inmemori-admin-sidebar\s*\{[\s\S]*?linear-gradient/);
  assert.match(styles,/\.inmemori-admin-item\[aria-current="page"\]/);
});


test("Administrative groups expand in the mobile drawer and desktop sidebar",()=>{
  const nav=read("src/components/admin/AdminNavigation.tsx");
  assert.match(nav,/navigation\("desktop"\)/);
  assert.match(nav,/navigation\("drawer"\)/);
  assert.match(nav,/dialog\.showModal\(\)/);
  assert.match(nav,/setExpanded\(open \? null : group\.label\)/);
});


test("Hito 234 renders operational order cards on mobile and keeps the desktop table", () => {
  const ui = read("src/components/admin/AdminConsole.tsx");
  assert.match(ui, /grid gap-3 lg:hidden/);
  assert.match(ui, /hidden overflow-x-auto lg:block/);
  assert.match(ui, /Seguimiento: \{order\.tracking_code\}/);
  assert.match(ui, /Marcar impreso/);
});


test("admin overview exposes responsive shortcuts to operational work areas",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  assert.match(ui,/Accesos operativos/);
  assert.match(ui,/grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4/);
  for(const target of ["orders","memorials","moderation","support","commissions","videos","tools"]){
    assert.ok(ui.includes(`["${target}",`),`overview shortcut should open ${target}`);
  }
  assert.match(ui,/onClick=\{\(\)=>selectTab\(target\)\}/);
});

test("admin overview politely announces when its server data is refreshing",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  assert.match(ui,/<span role="status" aria-live="polite" aria-atomic="true" className="rounded-full border border-\[#4A5D4E\]\/15 bg-white\/70 px-3 py-1\.5 text-xs font-semibold text-slate\/60">\{loading\?"Actualizando datos":"Datos del servidor"\}<\/span>/);
});

test("admin access grants and revocations use an accessible in-app reason dialog",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  assert.match(ui,/role="dialog" aria-modal="true"/);
  assert.match(ui,/aria-labelledby="access-reason-title"/);
  assert.match(ui,/aria-describedby="access-reason-help"/);
  assert.match(ui,/id="admin-access-reason"/);
  assert.match(ui,/pattern="\[a-z\]\[a-z0-9_\]\{2,39\}"/);
  assert.match(ui,/openAccessRequest\("grant",selectedUser\)/);
  assert.match(ui,/openAccessRequest\("revoke",u\.id\)/);
  assert.match(ui,/async function submitAccessRequest\(\)/);
  assert.match(ui,/event\.key==="Escape"&&!busy/);
  assert.ok(ui.includes("const accessDialogRef=useRef<HTMLElement|null>(null);"));
  assert.ok(ui.includes("const accessReturnFocusRef=useRef<HTMLElement|null>(null);"));
  assert.match(ui,/event\.key==="Tab"/);
  assert.match(ui,/event\.shiftKey&&document\.activeElement===first/);
  assert.match(ui,/document\.activeElement instanceof HTMLElement/);
  assert.match(ui,/accessReturnFocusRef\.current\?\.focus\(\)/);
  assert.match(ui,/role="alert" className="mt-2 text-xs text-red-700"/);
  assert.doesNotMatch(ui,/window\.prompt|window\.alert/);
});


test("Hito 252 admin sections are deep-linkable, browser-history aware and permission scoped", () => {
  const page = read("src/app/admin/page.tsx");
  const ui = read("src/components/admin/AdminConsole.tsx");
  assert.ok(page.includes("searchParams: Promise<{ section?: string }>"));
  assert.ok(page.includes('availableSections.includes(params.section ?? "")'));
  assert.ok(page.includes("initialTab={initialTab as"));
  assert.ok(ui.includes("useRouter, useSearchParams"));
  assert.ok(ui.includes("useState<AdminTab>(initialTab)"));
  assert.ok(ui.includes('searchParams.get("section")'));
  assert.ok(ui.includes('router.push("/admin?section="+next,{scroll:false})'));
  assert.ok(ui.includes('router.replace("/admin?section=overview",{scroll:false})'));
  assert.ok(ui.includes("allowedTabs.includes(next)"));
  assert.ok(ui.includes("onSelect={next=>"));
  assert.ok(ui.includes("const GLOBAL_TABS: AdminTab[]"));
  assert.ok(ui.includes("const OPERATIONS_TABS: AdminTab[]"));
});

test("admin directory and audit timestamps fail safely and expose semantic time elements",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  assert.match(ui,/const date=\(value:string\|null\|undefined\)=>\{if\(!value\)return "Fecha no disponible";const timestamp=Date\.parse\(value\);if\(!Number\.isFinite\(timestamp\)\)return "Fecha no disponible"/);
  assert.match(ui,/<time dateTime=\{u\.created_at\}>\{date\(u\.created_at\)\}<\/time>/);
  assert.match(ui,/<time dateTime=\{m\.created_at\}>\{date\(m\.created_at\)\}<\/time>/);
  assert.match(ui,/<time dateTime=\{event\.created_at\}>\{date\(event\.created_at\)\}<\/time>/);
});


test("Hito 302 displays the active administrative section position in desktop and mobile navigation", () => {
  const adminConsole = readFileSync(join(process.cwd(), "src/components/admin/AdminConsole.tsx"), "utf8");
  assert.match(adminConsole, /Sección \{tabGroups\.flatMap\(group=>group\.items\)\.findIndex/);
  const navigation = readFileSync(join(process.cwd(), "src/components/admin/AdminNavigation.tsx"), "utf8");
  assert.match(navigation, /Sección \{groups\.flatMap\(group=>group\.items\)\.findIndex/);
  assert.match(navigation, /aria-live="polite"/);
});


test("admin current section position is derived from the visible authorized tab groups",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  const nav=read("src/components/admin/AdminNavigation.tsx");
  assert.match(ui,/Sección \{tabGroups\.flatMap\(group=>group\.items\)\.findIndex/);
  assert.match(ui,/tabGroups\.reduce\(\(total,group\)=>total\+group\.items\.length,0\)/);
  assert.match(nav,/Sección \{groups\.flatMap\(group=>group\.items\)\.findIndex/);
  assert.match(nav,/aria-live="polite"/);
});

test("global user directory lets administrators recover from an empty or narrow search without losing the directory",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  assert.ok(ui.includes('usersAppliedQuery&&<button type="button" onClick={()=>{setUsersQuery("");void searchUsers("");}}'));
  assert.ok(ui.includes(">Ver todos los usuarios</button>"));
  assert.ok(ui.includes("disabled={usersSearching||usersLoadingMore}"));
  assert.ok(ui.includes('aria-live="polite" aria-atomic="true" className="mt-1 text-xs text-slate/50"'));
  assert.ok(ui.includes("focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4A5D4E]"));
  const searchStart=ui.indexOf("async function searchUsers(search=usersQuery)");
  const searchEnd=ui.indexOf("async function loadMoreUsers()",searchStart);
  assert.ok(searchStart>=0&&searchEnd>searchStart);
  const search=ui.slice(searchStart,searchEnd);
  assert.ok(search.includes("const normalized=search.trim()"));
  assert.ok(search.includes('if(normalized)params.set("q",normalized)'));
  assert.ok(search.includes("setUsersAppliedQuery(normalized)"));
});

test("global admin overview exposes direct, permission-scoped governance shortcuts",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  const start=ui.indexOf('{accessScope==="global"&&<div className="rounded-2xl border border-[#B88655]/25 bg-gradient-to-br');
  const end=ui.indexOf("Más indicadores",start);
  assert.ok(start>=0&&end>start,"governance shortcuts must be gated by global access");
  const section=ui.slice(start,end);
  for(const target of ['["users","Usuarios"','["access","Permisos"','["audit","Auditoría"','["privacy","Privacidad"','["plans","Planes"','["render-review","Archivos MP4"']) assert.ok(section.includes(target),"missing global shortcut: "+target);
  assert.match(section,/onClick=\{\(\)=>selectTab\(target\)\}/);
  assert.match(section,/aria-label=\{"Abrir "\+label\+": "\+description\}/);
  assert.match(section,/focus-visible:outline/);
});


test("admin overview surfaces actionable priority reviews from server indicators",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  const start=ui.indexOf('{tab==="overview"');
  const end=ui.indexOf('{tab==="orders"',start);
  assert.ok(start>=0&&end>start,"priority review belongs to the overview section");
  const overview=ui.slice(start,end);
  assert.match(overview,/aria-label="Revisión prioritaria"/);
  assert.match(overview,/metrics===null/);
  assert.match(overview,/No se detectan excepciones de pago, estados públicos inconsistentes ni renders fallidos/);
  for(const label of ["Pagos con excepción","Estados públicos inconsistentes","Renders con error"]) assert.ok(overview.includes(label),`missing priority signal: ${label}`);
  const signals=ui.slice(ui.indexOf("const priorityItems=["),start);
  assert.match(signals,/target:"orders" as AdminTab/);
  assert.match(signals,/target:"memorials" as AdminTab/);
  assert.match(signals,/target:"tools" as AdminTab/);
  assert.match(overview,/onClick=\{\(\)=>selectTab\(item\.target\)\}/);
  assert.match(overview,/aria-label=\{"Revisar "\+item\.label\}/);
  assert.match(overview,/focus-visible:outline/);
});


test("admin overview metric cards are keyboard-accessible shortcuts to their real sections",()=>{
  const ui=read("src/components/admin/AdminConsole.tsx");
  assert.match(ui,/\["Órdenes",metrics\?\.totalOrders,"#17232B","orders","Abrir órdenes registradas"\]/);
  assert.match(ui,/\["Pagos verificados",metrics\?\.verifiedPaidOrders,"#4A5D4E","orders","Abrir órdenes y pagos verificados"\]/);
  assert.match(ui,/\["Homenajes",metrics\?\.totalMemorials,"#8B6845","memorials","Abrir directorio de homenajes"\]/);
  assert.match(ui,/accessScope==="global"\?"users":"overview"/);
  assert.match(ui,/onClick=\{\(\)=>selectTab\(target\)\}/);
  assert.match(ui,/aria-label=\{description\}/);
  assert.match(ui,/focus-visible:outline-2/);
  assert.match(ui,/<button type="button" key=\{label\}/);
});
