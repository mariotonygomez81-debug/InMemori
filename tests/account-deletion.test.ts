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
  const ui = read("src/components/admin/AccountDeletionInbox.tsx");
  assert.match(route, /context\.access\.scope !== "global"/);
  assert.match(route, /admin_review_account_deletion_request/);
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
  assert.match(account, /Historial de la solicitud/);
  assert.match(consoleFile, /AccountDeletionInbox/);
  assert.match(consoleFile, /accessScope==="global"/);
});
