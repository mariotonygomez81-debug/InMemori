import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

test("account deletion requests require an authenticated owner, explicit consent and email confirmation", () => {
  const route = read("src/app/api/account/deletion/route.ts");
  assert.match(route, /session\.auth\.getUser\(\)/);
  assert.match(route, /isCrossSiteMutation\(request\)/);
  assert.match(route, /consent: z\.literal\(true\)/);
  assert.match(route, /confirmEmail/);
  assert.match(route, /create_account_deletion_request/);
  assert.match(route, /p_user_id: user\.id/);
  assert.match(route, /createHash\("sha256"\)/);
  assert.match(route, /withdraw_account_deletion_request/);
  assert.doesNotMatch(route, /auth\.admin\.deleteUser|\.storage\.from\(.*\)\.remove/);
});

test("admin deletion review is restricted to global scope and never exposes a direct completion action", () => {
  const route = read("src/app/api/admin/account-deletions/route.ts");
  const details = read("src/app/api/admin/account-deletions/route.ts");
  const ui = read("src/components/admin/AccountDeletionInbox.tsx");
  assert.match(route, /context\.access\.scope !== "global"/);
  assert.match(route, /admin_review_account_deletion_request/);
  assert.match(details, /account_deletion_processing_runs/);
  assert.match(route, /release_account_deletion_retention_hold/);
  assert.match(ui, /Aprobar tratamiento \(no borra\)/);
  assert.match(ui, /ocho verificaciones recientes/);
  assert.doesNotMatch(route, /complete_account_deletion_request|status:\s*"completed"/);
  assert.doesNotMatch(ui, /Marcar como eliminada|Eliminar ahora/);
});

test("database completion is server-only, append-only and blocked by holds or missing evidence", () => {
  const migration = read("supabase/migrations/065_account_deletion_requests_retention_and_verification.sql");
  assert.match(migration, /user_id uuid not null,[\s\S]*?requester_email_sha256/);
  assert.doesNotMatch(migration, /references auth\.users/i);
  assert.match(migration, /account_deletion_events_immutable/);
  assert.match(migration, /account_deletion_verifications_immutable/);
  assert.match(migration, /ACCOUNT_DELETION_RETENTION_HOLD_ACTIVE/);
  assert.match(migration, /ACCOUNT_DELETION_VERIFICATION_INCOMPLETE/);
  assert.match(migration, /ACCOUNT_AUTH_IDENTITY_REMAINS/);
  assert.match(migration, /ACCOUNT_PROFILE_PII_REMAINS/);
  assert.match(migration, /ACCOUNT_MEMORIAL_DATA_REMAINS/);
  for (const check of ["auth_identity_absent","profile_pii_removed","memorial_content_removed_or_anonymized","order_data_retained_or_redacted","support_data_retained_or_redacted","storage_objects_absent","preview_claim_journal_preserved","audit_trail_preserved"]) {
    assert.ok(migration.includes(check), check);
  }
  assert.match(migration, /checked_at>clock_timestamp\(\)-interval '24 hours'/);
  assert.match(migration, /public\.complete_account_deletion_request\(uuid\) to service_role/);
  assert.match(migration, /start_account_deletion_processing/);
  assert.match(migration, /grant select,insert on public/);
  assert.match(migration, /from public,anon,authenticated,service_role/);
  assert.doesNotMatch(migration, /grant[^;]*complete_account_deletion_request[^;]*authenticated/i);
});

test("privacy UI clearly distinguishes request, approval and verified completion", () => {
  const account = read("src/components/auth/AccountDeletionRequest.tsx");
  const admin = read("src/components/admin/AccountDeletionInbox.tsx");
  const dashboard = read("src/app/dashboard/page.tsx");
  const consoleFile = read("src/components/admin/AdminConsole.tsx");
  assert.match(dashboard, /AccountDeletionRequest/);
  assert.match(account, /esto no significa que tu cuenta o tus datos ya hayan sido eliminados/i);
  assert.match(account, /Solicito expresamente/);
  assert.match(account, /Cancelar solicitud/);
  assert.match(admin, /Sin fecha de vencimiento automática/);
  assert.match(admin, /Trazabilidad/);
  assert.match(admin, /Verificaciones del procesador/);
  assert.match(admin, /Procesador:/);
  assert.match(admin, /processing.*verification_failed/);
  assert.match(admin, /reviewAt:""/);
  assert.doesNotMatch(admin, /30.*86400000/);
  assert.match(account, /Historial de la solicitud/);
  assert.match(consoleFile, /AccountDeletionInbox/);
  assert.match(consoleFile, /accessScope==="global"/);
});


test("Hito 163 erasure processor inventories six buckets and cannot complete without real treatment", () => {
  const migration = read("supabase/migrations/066_account_deletion_processor_manifest_and_treatment.sql");
  const worker = read("workers/account_deletion_processor.py");
  const admin = read("src/components/admin/AccountDeletionInbox.tsx");
  const runtime = read("workers/account_deletion_worker.py");
  const supervisor = read("workers/worker_supervisor.py");
  for (const bucket of ["memorial-uploads","memorial-public","memorial-preview-temp","memorial-videos","memorial-plates","memorial-audio"]) {
    assert.ok(worker.includes(bucket), bucket);
  }
  assert.match(worker, /owner_scoped_orphan/);
  assert.match(worker, /MIN_ORPHAN_AGE/);
  assert.match(worker, /_remove_and_confirm/);
  assert.match(worker, /record_account_deletion_verification/);
  assert.match(worker, /verify_account_deletion_run/);
  assert.match(worker, /complete_account_deletion_request/);
  assert.match(worker, /ACCOUNT_DELETION_PROCESSOR_RELEASED/);
  assert.match(runtime, /if not release_latch_open\(\)/);
  assert.match(runtime, /release_latch_closed/);
  assert.match(supervisor, /workers\.account_deletion_worker/);
  assert.match(migration, /account_deletion_manifest_items/);
  assert.match(migration, /account_deletion_redactions/);
  assert.match(migration, /account_deletion_financial_snapshots/);
  assert.match(migration, /verify_account_deletion_financial_records/);
  assert.match(worker, /verify_account_deletion_financial_records/);
  assert.match(migration, /ACCOUNT_DELETION_STORAGE_NOT_CLEAN/);
  assert.match(migration, /ACCOUNT_DELETION_RENDER_UPLOAD_IN_FLIGHT/);
  assert.match(migration, /ACCOUNT_DELETION_PREVIEW_TRANSFER_AMBIGUOUS/);
  assert.match(migration, /ACCOUNT_DELETION_PROCESSOR_NOT_VERIFIED/);
  assert.match(migration, /preview_claim_transfers/);
  assert.match(worker, /memorial_audio_storage_cleanup/);
  assert.match(worker, /remaining_paid_cleanup/);
  assert.match(worker, /remaining_render_upload_intents/);
  assert.match(worker, /ACCOUNT_DELETION_RENDER_INTENT_INVENTORY_UNKNOWN/);
  assert.match(migration, /register_account_deletion_late_storage_item/);
  assert.match(migration, /account_deletion_render_upload_intents_available/);
  assert.match(migration, /account_deletion_partner_accounts_available/);
  assert.match(migration, /manual_review_required/);
  assert.match(migration, /lock_account_deletion_run_for_processing/);
  assert.match(migration, /ACCOUNT_DELETION_REQUEST_NOT_PROCESSING/);
  assert.match(migration, /record_account_deletion_verification/);
  assert.match(migration, /status='blocked',lease_expires_at=clock_timestamp\(\)/);
  for (const reason of ["qr_plate_fulfillment_requires_manual_review","publication_reservation_active","photo_restoration_in_flight"]) {
    assert.ok(migration.includes(reason), reason);
  }
  assert.match(admin, /reason_code/);
  assert.match(migration, /photo_restoration_requests/);
  assert.match(migration, /memorial_publication_events/);
  assert.match(migration, /time_capsule_events/);
  assert.match(migration, /condolence_events/);
  assert.match(migration, /partner_commission_settlements/);
  assert.match(worker, /late_objects = _storage_manifest/);
  assert.doesNotMatch(migration, /delete from public\.preview_claim_transfers/i);
  assert.doesNotMatch(migration, /delete from public\.preview_claim_transfer_items/i);
});

test("admin privacy inbox exposes only sanitized deletion worker readiness", () => {
  const route = read("src/app/api/admin/account-deletions/route.ts");
  const ui = read("src/components/admin/AccountDeletionInbox.tsx");
  assert.match(route, /getDeletionWorkerStatus/);
  assert.match(route, /127\.0\.0\.1:\$\{port\}\/healthz/);
  assert.match(route, /\["account-deletion"\]/);
  assert.match(route, /heartbeatAgeSeconds/);
  assert.match(route, /restartCount/);
  assert.match(route, /status: "ready" \| "processing" \| "disabled" \| "degraded" \| "unknown"/);
  assert.doesNotMatch(route, /pid: item\.pid|lastError: item\.lastError|SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(ui, /Trabajador de privacidad/);
  assert.match(ui, /Tratamiento deshabilitado/);
  assert.match(ui, /No se ejecutan eliminaciones/);
  assert.match(ui, /Estado desconocido/);
});


test("admin account deletion inbox is paginated without weakening global authorization or exposing treatment controls",()=>{
  const route=read("src/app/api/admin/account-deletions/route.ts");
  const ui=read("src/components/admin/AccountDeletionInbox.tsx");
  assert.match(route,/context\.access\.scope !== "global"/);
  assert.match(route,/PAGE_SIZE = 50/);
  assert.match(route,/MAX_OFFSET = 100_000/);
  assert.match(route,/Number\.isSafeInteger/);
  assert.match(route,/\.order\("requested_at", \{ ascending: false \}\)/);
  assert.match(route,/\.order\("id", \{ ascending: false \}\)/);
  assert.match(route,/\.range\(offset, offset \+ PAGE_SIZE\)/);
  assert.match(route,/hasMore:/);
  assert.match(route,/nextOffset:/);
  assert.match(route,/private, no-store/);
  assert.match(ui,/account-deletions\?offset=0/);
  assert.match(ui,/Cargar más solicitudes/);
  assert.match(ui,/loadedCount/);
  assert.match(ui,/requestId=useRef\(0\)/);
  assert.match(ui,/incoming\.filter\(item=>!known\.has\(item\.id\)\)/);
  assert.match(ui,/No hay solicitudes registradas/);
  assert.match(ui,/Tratamiento deshabilitado/);
  assert.match(ui,/No se ejecutan eliminaciones/);
  assert.doesNotMatch(ui,/Eliminar ahora|Marcar como eliminada/);
});


test("account deletion consent remains revocable until a durable processor run exists", () => {
  const migration = read("supabase/migrations/070_revoke_deletion_consent_before_processing.sql");
  const route = read("src/app/api/account/deletion/route.ts");
  const ui = read("src/components/auth/AccountDeletionRequest.tsx");
  assert.match(migration, /for update/i);
  assert.match(migration, /account_deletion_processing_runs/);
  assert.match(migration, /ACCOUNT_DELETION_PROCESSING_ALREADY_STARTED/);
  assert.match(migration, /withdrawal_stage/);
  assert.match(migration, /to service_role/);
  assert.match(route, /account_deletion_processing_runs/);
  assert.match(route, /canWithdraw/);
  assert.match(route, /private, no-store/);
  assert.match(ui, /canWithdraw/);
  assert.match(ui, /retirar tu consentimiento hasta que el worker inicie el procesamiento/);
  assert.doesNotMatch(ui, /active\.has\(request\.status\)/);
});


test("privacy inbox fetches request history only when a global administrator opens one request", () => {
  const listRoute = read("src/app/api/admin/account-deletions/route.ts");
  const detailRoute = read("src/app/api/admin/account-deletions/route.ts");
  const ui = read("src/components/admin/AccountDeletionInbox.tsx");
  assert.match(listRoute, /context\.access\.scope !== "global"/);
  assert.match(listRoute, /return NextResponse\.json\(\{ requests, hasMore:/);
  const listHandler = listRoute.slice(listRoute.indexOf("export async function GET"), listRoute.indexOf("export async function PATCH"));
  const listOnly = listHandler.slice(listHandler.indexOf('const rawOffset'));
  assert.doesNotMatch(listOnly, /from\("account_deletion_request_events"\)|from\("account_deletion_verifications"\)|from\("account_deletion_retention_holds"\)|from\("account_deletion_processing_runs"\)/);
  assert.match(detailRoute, /context\.access\.scope !== "global"/);
  assert.match(detailRoute, /\.eq\("id", requestId\)/);
  assert.match(detailRoute, /\.eq\("request_id", requestId\)/);
  assert.match(detailRoute, /private, no-store/);
  assert.match(ui, /Ver trazabilidad y retenciones/);
  assert.match(ui, /requestId=/);
  assert.match(ui, /refreshKey/);
  assert.match(ui, /Trazabilidad/);
  assert.match(ui, /Verificaciones del procesador/);
  assert.match(ui, /Retenciones/);
});


test("Hito 249 renders account deletion request history with safe localized machine-readable dates", () => {
  const account = read("src/components/auth/AccountDeletionRequest.tsx");
  assert.match(account, /const formatTimestamp = \(value: string \| null \| undefined\): string \| null =>/);
  assert.match(account, /Number\.isNaN\(parsed\.getTime\(\)\)/);
  assert.match(account, /new Intl\.DateTimeFormat\("es-AR", \{ dateStyle: "medium", timeStyle: "short" \}\)/);
  assert.match(account, /<time dateTime=\{request\.requested_at\}>\{requestedAt\}<\/time>/);
  assert.match(account, /<time dateTime=\{event\.created_at\}>\{eventAt\}<\/time>/);
  assert.match(account, /Fecha no disponible/);
  assert.doesNotMatch(account, /new Date\(request\.requested_at\)\.toLocaleString/);
  assert.doesNotMatch(account, /new Date\(event\.created_at\)\.toLocaleString/);
});
