"""Static route-to-RLS authorization contracts; no Supabase or containers are contacted."""
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def source(path: str) -> str:
    return (ROOT / path).read_text(encoding="utf-8")


class ApiAuthorizationContractTests(unittest.TestCase):
    def test_inventory_and_matrix_cover_every_api_route_handler(self):
        routes = sorted((ROOT / "src/app/api").rglob("route.ts"))
        matrix = source("docs/API_SECURITY_MATRIX_HITO_036.md")
        self.assertEqual(matrix.count("| /api/"), len(routes))
        for route in routes:
            relative = "/api/" + str(route.relative_to(ROOT / "src/app/api")).replace("/route.ts", "").replace("route.ts", "")
            with self.subTest(route=relative):
                self.assertIn("| " + relative + " |", matrix)


    def test_dashboard_story_library_is_authenticated_owner_scoped_and_private(self):
        route = source("src/app/api/dashboard/stories/route.ts")
        self.assertIn("auth.getUser()", route)
        self.assertIn('.eq("user_id", user.id)', route)
        self.assertIn(".range(offset, offset + PAGE_SIZE)", route)
        self.assertIn('"Cache-Control": "private, no-store', route)
        self.assertIn('"Vary": "Cookie"', route)

    def test_life_status_publication_consent_is_owner_scoped_and_versioned(self):
        route = source("src/app/api/memorials/[id]/life-status-publication/route.ts")
        migration = source("supabase/migrations/058_explicit_life_status_publication_consent.sql")
        self.assertIn('session.auth.getUser()', route)
        self.assertIn('.eq("user_id",user.id)', route)
        self.assertIn("readJsonBodyLimited", route)
        self.assertIn("inmemori-life-status-v1", route)
        self.assertIn("set_memorial_life_status_publication_consent", route)
        self.assertIn("revoke_memorial_life_status_publication_consent", route)
        self.assertIn("life_status_consent_revoked", migration)
        self.assertIn("show_life_status", migration)
        self.assertIn("service_role", migration)

    def test_photo_restoration_requires_owner_paid_order_and_explicit_consent(self):
        route = source("src/app/api/ai/restore-photo/route.ts")
        self.assertIn("photoRestorationRequestSchema.safeParse(raw)", route)
        self.assertIn("consent: z.literal(true", source("src/lib/photo-restoration.ts"))
        self.assertIn('session.auth.getUser()', route)
        self.assertIn('.eq("user_id", auth.user.id)', route)
        self.assertIn('isPaidOrder(order.status', route)
        self.assertIn('.eq("owner_id", auth.user.id)', route)
        self.assertIn('photo.upload_status !== "ready"', route)
        self.assertIn("parseHuggingFaceRestorationEndpoint", route)
        self.assertIn("!endpoint || !model || !token", route)
        self.assertIn("Cache-Control", route)
        self.assertNotIn("storage.from(PRIVATE_BUCKET).upload", route)


    def test_photo_restoration_has_durable_auditable_consent_and_user_quota(self):
        migration = source("supabase/migrations/035_photo_restoration_consent_quota.sql")
        route = source("src/app/api/ai/restore-photo/route.ts")
        for marker in ("photo_restoration_requests", "enable row level security",
                       "pg_advisory_xact_lock", "interval '1 hour'", "v_count < 5",
                       "rejected_quota", "consent_version", "consented_at",
                       "begin_photo_restoration_request", "finish_photo_restoration_request",
                       "revoke all on function public.begin_photo_restoration_request",
                       "grant execute on function public.begin_photo_restoration_request"):
            self.assertIn(marker, migration)
        self.assertIn("revoke all on public.photo_restoration_requests from public, anon, authenticated, service_role", migration)
        self.assertIn("p_consent is distinct from true", migration)
        self.assertIn("m.user_id=p_user_id", migration)
        self.assertIn("mi.owner_id=p_user_id", migration)
        self.assertIn("mi.upload_status='ready'", migration)
        self.assertIn("PHOTO_RESTORATION_CONSENT_VERSION", route)
        self.assertIn('"begin_photo_restoration_request"', route)
        self.assertIn('"finish_photo_restoration_request"', route)
        self.assertIn('finishAudit("completed", null)', route)
        self.assertLess(route.index('"begin_photo_restoration_request"'), route.index('fetch(endpoint.toString()'))

    def test_admin_access_levels_are_enforced_per_route(self):
        admin = source("src/lib/admin/server.ts")
        self.assertIn('session.auth.getUser()', admin)
        self.assertIn('session.rpc("get_current_admin_access")', admin)
        self.assertIn('access.access_level !== "admin" || !["operations", "global"].includes(String(access.scope))', admin)
        for path in ("src/app/api/admin/access/route.ts", "src/app/api/admin/audit/route.ts", "src/app/api/admin/users/route.ts"):
            self.assertIn('context.access.scope !== "global"', source(path))
        for path in ("src/app/api/admin/orders/route.ts", "src/app/api/admin/orders/[id]/route.ts",
                     "src/app/api/admin/memorials/route.ts", "src/app/api/admin/overview/route.ts",
                     "src/app/api/admin/memorials/[memorialId]/qr-plate/route.ts",
                     "src/app/api/admin/plans/route.ts"):
            self.assertIn("getAdminContext()", source(path))

    def test_admin_sql_rpc_checks_actor_and_audits_sensitive_changes(self):
        legacy = source("supabase/migrations/021_secure_admin_console.sql")
        unified = source("supabase/migrations/054_unified_account_types_and_partner_relationships.sql")
        for marker in ("public.get_current_admin_access()", "public.grant_platform_admin_access(",
                       "public.revoke_platform_admin_access(", "public.admin_advance_order_fulfillment(",
                       "admin_audit_events"):
            self.assertIn(marker, legacy)
        self.assertIn("ADMIN_GLOBAL_SCOPE_REQUIRED", unified)
        plan_price = source("supabase/migrations/055_admin_plan_price_management.sql")
        for marker in ("admin_update_plan_price", "scope = 'global'", "for update",
                       "platform.plan_price.updated", "previous_price_ars", "new_price_ars",
                       "future_orders_only", "grant execute on function public.admin_update_plan_price"):
            self.assertIn(marker, plan_price)
        self.assertIn("pg_get_functiondef", unified)
        self.assertIn("revoke all on public.admin_audit_events from public,anon,authenticated", legacy)
        self.assertIn("grant select,insert on public.admin_audit_events to service_role", legacy)

    def test_partner_queries_are_scoped_to_authenticated_partner_and_claim_token(self):
        overview = source("src/app/api/partner/overview/route.ts")
        counter = source("src/app/api/partner/counter-orders/route.ts")
        claim = source("src/app/api/partner/claim-intake/route.ts")
        link = source("src/app/api/partner/counter-orders/[id]/claim-link/route.ts")
        self.assertIn('from("partner_accounts")', overview)
        self.assertIn('.eq("user_id", user.id)', overview)
        self.assertIn('from("partner_accounts")', counter)
        self.assertIn("partner_id: user.id", counter)
        self.assertIn("hashPartnerClaimToken(token)", claim)
        self.assertIn('userClient.auth.getUser()', claim)
        self.assertIn('"claim_partner_counter_intake"', claim)
        self.assertIn('"issue_partner_counter_intake_claim"', link)
        sql = source("supabase/migrations/012_partner_counter_intake_claim.sql")
        unified = source("supabase/migrations/054_unified_account_types_and_partner_relationships.sql")
        for marker in ("for update", "claim_token_expires_at <= now()", "claimed_by is distinct from p_user_id",
                       "grant execute on function public.claim_partner_counter_intake"):
            self.assertIn(marker, sql)
        self.assertIn("public.is_active_partner", unified)

    def test_preview_claim_tokens_and_storage_paths_are_private_and_owner_bound(self):
        helper = source("src/lib/preview-drafts.ts")
        preview = source("src/app/api/preview-drafts/[id]/route.ts")
        photos = source("src/app/api/preview-drafts/[id]/photos/route.ts")
        claim = source("src/app/api/preview-drafts/[id]/claim/route.ts")
        self.assertIn("hashPreviewToken", helper)
        self.assertIn("previewCookieName", helper)
        self.assertIn("getOwnedPreviewDraft", preview)
        self.assertIn("getOwnedPreviewDraft", photos)
        self.assertIn('"memorial-preview-temp"', helper)
        self.assertIn('"memorial-uploads"', claim)
        sql = source("supabase/migrations/009_anonymous_preview_drafts.sql")
        self.assertIn("token_hash", sql)
        self.assertIn("claim_preview_draft", sql)

    def test_memorial_and_order_mutations_bind_every_resource_to_session_owner(self):
        route_expectations = {
            "src/app/api/memorials/route.ts": "user_id: user.id",
            "src/app/api/memorials/[id]/route.ts": '.eq("user_id", user.id)',
            "src/app/api/memorials/[id]/wizard/route.ts": '.eq("id", id).eq("user_id", user.id)',
            "src/app/api/memorials/[id]/qr-plate/route.ts": '.eq("id", id).eq("user_id", user.id)',
            "src/app/api/orders/[orderId]/memorial/route.ts": '.eq("id", orderId).eq("user_id", user.id)',
            "src/app/api/orders/[orderId]/status/route.ts": '.eq("id", orderId).eq("user_id", user.id)',
            "src/app/api/memorials/[id]/render/route.ts": '.eq("id", id).eq("user_id", user.id)',
            "src/app/api/memorials/[id]/publication/route.ts": '.eq("id", memorialId).eq("user_id", user.id)',
        }
        for path, marker in route_expectations.items():
            with self.subTest(path=path):
                self.assertIn(marker, source(path))

    def test_private_content_tables_are_not_directly_granted_to_browser_roles(self):
        condolences = source("supabase/migrations/020_moderated_condolence_book.sql")
        capsules = source("supabase/migrations/019_secure_time_capsules.sql")
        admin = source("supabase/migrations/021_secure_admin_console.sql")
        self.assertIn("revoke all on public.condolences from public,anon,authenticated", condolences)
        self.assertIn("grant select,insert,update,delete on public.condolences to service_role", condolences)
        self.assertIn("revoke all on public.time_capsules from public,anon,authenticated", capsules)
        self.assertIn("grant select,insert,update,delete on public.time_capsules to service_role", capsules)
        self.assertIn("create policy orders_read_owner_only", admin)
        self.assertIn("create policy memorials_read_public_owner_only", admin)

    def test_payment_webhook_requires_signature_and_provider_reconciliation(self):
        route = source("src/app/api/webhooks/mercadopago/route.ts")
        self.assertIn("verifyMercadoPagoWebhookSignature", route)
        self.assertIn("getMercadoPagoPayment(paymentId, accessToken)", route)
        self.assertIn("validateMercadoPagoPayment(payment, order)", route)
        self.assertIn('"apply_verified_mercadopago_payment"', route)
        self.assertIn("Never trust the webhook body", route)

    def test_public_storage_cleanup_uses_atomic_leases_and_never_logs_paths(self):
        worker = source("workers/public_storage_cleanup.py")
        queue = source("workers/queue_worker.py")
        migration = source("supabase/migrations/024_leased_public_storage_cleanup.sql")
        self.assertIn('BUCKET = "memorial-public"', worker)
        self.assertIn('claim_pending_public_storage_cleanup', worker)
        self.assertIn('complete_public_storage_cleanup', worker)
        self.assertIn('release_public_storage_cleanup', worker)
        self.assertNotIn('db.table("media_items")', worker)
        self.assertIn("PUBLIC_STORAGE_CLEANUP_INTERVAL_SECONDS", queue)
        publication = source("src/app/api/memorials/[id]/publication/route.ts")
        self.assertIn("hasPendingPublicObjects", publication)
        self.assertNotIn("storage.from(PUBLIC_BUCKET).remove", publication)
        self.assertNotIn("update({ public_storage_path: null })", publication)
        self.assertIn("randomUUID()", publication)
        helper = source("src/lib/memorial-publication.ts")
        self.assertIn("publicationAttemptId: string", helper)
        self.assertIn("new.public_storage_path is distinct from old.public_storage_path", migration)
        self.assertIn("current_setting('inmemori.public_storage_cleanup_completion', true)", migration)
        self.assertIn("[0-9a-f]{12}[.](jpg|png|webp)$", migration)
        for marker in ("for update skip locked", "PUBLIC_STORAGE_CLEANUP_IN_PROGRESS",
                       "public_storage_cleanup_lease_token", "interval '15 minutes'",
                       "public_storage_cleanup_lease_expires_at <= now()",
                       "public_storage_cleanup_lease_token = p_lease_token",
                       "grant execute on function public.claim_pending_public_storage_cleanup"):
            self.assertIn(marker, migration)

    def test_csrf_guard_and_bounded_body_readers_cover_all_api_mutations(self):
        middleware = source("middleware.ts")
        csrf = source("src/lib/security/csrf.ts")
        body = source("src/lib/security/request-body-limit.ts")
        self.assertIn("isCrossSiteMutation(request)", middleware)
        self.assertIn('pathname.startsWith("/api/") && isCrossSiteMutation(request)', middleware)
        self.assertIn('fetchSite === "cross-site"', csrf)
        self.assertIn('origin === "null"', csrf)
        self.assertIn("!origin && !referer && !hasBearerCredential && !hasSignedWebhookMetadata", csrf)
        self.assertIn("readRequestBytesLimited", body)
        self.assertIn('new TextDecoder("utf-8", { fatal: true })', body)
        self.assertIn("RequestBodyTooLargeError", body)
        routes = sorted((ROOT / "src/app/api").rglob("route.ts"))
        for route in routes:
            route_text = route.read_text(encoding="utf-8")
            with self.subTest(route=str(route.relative_to(ROOT))):
                self.assertNotIn("request.json()", route_text)
                self.assertNotIn("request.formData()", route_text)

    def test_api_error_payloads_do_not_echo_internal_exceptions_or_stacks(self):
        routes = sorted((ROOT / "src/app/api").rglob("route.ts"))
        unsafe_markers = (
            "error: error.message,", "error: error.message}", "error: error.stack", "stack: error.stack",
            "JSON.stringify(error)", "details: error",
        )
        for route in routes:
            text_value = route.read_text(encoding="utf-8")
            for marker in unsafe_markers:
                with self.subTest(route=str(route.relative_to(ROOT)), marker=marker):
                    self.assertNotIn(marker, text_value)

    def test_migrations_023_024_and_025_stay_out_of_automatic_migration_chain_and_autodeploy_is_off(self):
        workflow = source(".github/workflows/render-queue-tests.yml")
        render = source("render.yaml")
        self.assertIn("supabase/migrations/02[0-2]_*.sql", workflow)
        self.assertNotIn("02[0-3]", workflow)
        self.assertNotIn("supabase/migrations/024_", workflow)
        self.assertNotIn("supabase/migrations/025_", workflow)
        self.assertNotIn("supabase/migrations/026_", workflow)
        self.assertNotIn("supabase/migrations/027_", workflow)
        self.assertNotIn("02[0-5]", workflow)
        self.assertIn('autoDeployTrigger: "off"', render)

    def test_migration_023_stays_out_of_automatic_migration_chain_and_autodeploy_is_off(self):
        workflow = source(".github/workflows/render-queue-tests.yml")
        render = source("render.yaml")
        self.assertIn("supabase/migrations/02[0-2]_*.sql", workflow)
        self.assertNotIn("02[0-3]", workflow)
        self.assertIn('autoDeployTrigger: "off"', render)


    def test_owner_scoped_routes_bind_sensitive_resources_to_authenticated_user(self):
        expectations = {
            "src/app/api/memorials/[id]/condolences/route.ts": '.eq("id", id).eq("user_id", user.id)',
            "src/app/api/memorials/[id]/family/route.ts": '.eq("id", memorialId).eq("user_id", user.id)',
            "src/app/api/memorials/[id]/time-capsules/route.ts": '.eq("id",memorialId).eq("user_id",user.id)',
            "src/app/api/memorials/[id]/photos/route.ts": '.eq("id", memorialId).eq("user_id", user.id)',
            "src/app/api/memorials/[id]/publication/route.ts": '.eq("id", memorialId).eq("user_id", user.id)',
            "src/app/api/memorials/[id]/render/route.ts": '.eq("id", id).eq("user_id", user.id)',
            "src/app/api/memorials/[id]/wizard/route.ts": '.eq("id", id).eq("user_id", user.id)',
            "src/app/api/orders/[orderId]/memorial/route.ts": '.eq("id", orderId).eq("user_id", user.id)',
        }
        for path, marker in expectations.items():
            with self.subTest(path=path):
                self.assertIn(marker, source(path))

        photos = source("src/app/api/memorials/[id]/photos/route.ts")
        self.assertIn('.eq("memorial_id", id).eq("owner_id", ctx.user.id)', photos)
        self.assertIn('p_owner_id: ctx.user.id', photos)
        capsules = source("src/app/api/memorials/[id]/time-capsules/route.ts")
        self.assertIn('.eq("memorial_id",ctx.memorial.id).eq("owner_id",ctx.user.id)', capsules)
        self.assertIn('p_owner_id:ctx.user.id', capsules)

    def test_preview_draft_cookie_is_http_only_secure_same_site_and_path_scoped(self):
        route = source("src/app/api/preview-drafts/route.ts")
        helper = source("src/lib/preview-drafts.ts")
        claim = source("src/app/api/preview-drafts/[id]/claim/route.ts")
        self.assertIn("httpOnly: true", route)
        self.assertIn('secure: process.env.NODE_ENV === "production"', route)
        self.assertIn('sameSite: "lax"', route)
        self.assertIn("path: `/api/preview-drafts/${data.id}`", route)
        self.assertIn("maxAge: PREVIEW_TTL_SECONDS", route)
        self.assertIn("token_hash: hashPreviewToken(token)", route)
        self.assertIn('.eq("token_hash", hashPreviewToken(token))', helper)
        self.assertIn('.gt("expires_at", new Date().toISOString())', helper)
        self.assertIn("const activeClaimLease = isPreviewClaimLeaseActive(data?.claim_lease_token ?? null, data?.claim_lease_expires_at ?? null)", helper)
        self.assertIn("(activeClaimLease && !options.allowClaimLease)", helper)
        self.assertIn('maxAge: 0', claim)
        self.assertIn("path: `/api/preview-drafts/${id}`", claim)

    def test_public_endpoints_return_minimal_public_data_and_use_secure_condolence_rpc(self):
        status = source("src/app/api/public/memorials/[slug]/status/route.ts")
        condolences = source("src/app/api/public/memorials/[slug]/condolences/route.ts")
        self.assertIn('.select("slug,published_at,category,story_purpose,life_status,full_name,birth_date,death_date,epitaph,biography,cemetery_name,grave_lat,grave_lng,grave_sector_notes,photos,family_links")', status)
        self.assertIn('.select("title,message,unlock_date,released_at")', status)
        self.assertIn('.select("revision")', status)
        self.assertNotIn('select("*")', status)
        self.assertIn('"submit_public_condolence_secure"', condolences)
        self.assertIn("CONDOLENCE_RATE_LIMITED", condolences)
        self.assertIn("CONDOLENCE_PENDING_LIMIT", condolences)
        self.assertNotIn("from(\"condolences\").insert", condolences)

    def test_partner_claim_link_is_bound_to_authenticated_partner_in_server_rpc(self):
        route = source("src/app/api/partner/counter-orders/[id]/claim-link/route.ts")
        migration = source("supabase/migrations/012_partner_counter_intake_claim.sql")
        self.assertIn('from("partner_accounts")', route)
        self.assertIn("p_partner_id: user.id", route)
        self.assertIn("public.is_active_partner", source("supabase/migrations/054_unified_account_types_and_partner_relationships.sql"))
        self.assertIn("issue_partner_counter_intake_claim", migration)
        self.assertIn("p_partner_id", migration)
        self.assertIn("intake_row.partner_id <> p_partner_id", migration)


    def test_preview_cleanup_endpoint_and_worker_require_atomic_lease_rpcs(self):
        route = source("src/app/api/preview-drafts/cleanup/route.ts")
        worker = source("workers/preview_cleanup.py")
        helper = source("src/lib/preview-drafts.ts")
        migration = source("supabase/migrations/026_leased_preview_draft_cleanup.sql")
        for name in ("claim_expired_preview_drafts", "complete_expired_preview_draft_cleanup",
                     "release_expired_preview_draft_cleanup"):
            self.assertIn(name, route)
            self.assertIn(name, worker)
            self.assertIn(name, migration)
        self.assertNotIn('.from("preview_drafts").delete()', route)
        self.assertNotIn('.from("preview_drafts").select("id")', route)
        self.assertNotIn('.from("preview_drafts").select("id")', worker)
        self.assertIn("data.cleanup_lease_token", helper)
        self.assertIn("PREVIEW_DRAFT_CLEANUP_IN_PROGRESS", migration)
        self.assertIn("export const maxDuration = 300", route)
        self.assertIn("for update skip locked", migration.lower())
        claim = source("src/app/api/preview-drafts/[id]/claim/route.ts")
        self.assertIn("reserve_preview_draft_claim", claim)
        self.assertIn("p_claim_token: claimToken", claim)
        self.assertIn("release_preview_draft_claim", claim)
        self.assertLess(claim.index("reserve_preview_draft_claim"), claim.index(".download(photo.storage_path)"))
        self.assertIn("export const maxDuration = 300", claim)
        self.assertIn("claim_lease_token is null", migration)
        self.assertIn("p_claim_token is null", migration)
        self.assertIn("cleanup_lease_token = p_lease_token", migration)


    def test_paid_gallery_delete_and_replace_use_private_storage_cleanup_queue(self):
        route = source("src/app/api/memorials/[id]/photos/route.ts")
        migration = source("supabase/migrations/027_paid_photo_storage_cleanup_queue.sql")
        worker = source("workers/paid_photo_cleanup.py")
        render_worker = source("workers/queue_worker.py")
        delete = route.split("export async function DELETE", 1)[1]
        post = route.split("export async function POST", 1)[1].split("export async function PATCH", 1)[0]
        self.assertIn('rpc("request_delete_paid_memorial_photo"', delete)
        self.assertNotIn('admin.storage.from(BUCKET).remove', delete)
        self.assertNotIn('rpc("delete_paid_memorial_photo"', delete)
        self.assertIn('rpc("release_paid_memorial_photo"', post)
        self.assertNotIn("replacedStoragePath", post)
        self.assertNotIn('admin.storage.from(BUCKET).remove', post)
        for name in ("claim_paid_photo_storage_cleanup", "complete_paid_photo_storage_cleanup",
                     "release_paid_photo_storage_cleanup"):
            self.assertIn(name, migration)
            self.assertIn(name, worker)
        self.assertIn("cleanup_paid_photo_storage", render_worker)
        self.assertIn("paid_photo_cleanup_scheduler", render_worker)
        self.assertIn("export const maxDuration = 300", route)
        self.assertIn("upload_status='deleting'", migration)
        self.assertIn("create table if not exists public.paid_photo_storage_cleanup", migration)
        self.assertIn("enable row level security", migration.lower())
        self.assertIn("on conflict(media_id)", migration)
        self.assertIn("for update skip locked", migration.lower())
        self.assertIn("next_attempt_at", migration)
        self.assertIn("lease_token=p_lease_token", migration)


    def test_account_export_is_owner_scoped_bounded_and_does_not_expose_storage_paths(self):
        route = source("src/app/api/account/export/route.ts")
        self.assertIn("session.auth.getUser()", route)
        self.assertIn('.eq("id", user.id)', route)
        self.assertIn('.eq("user_id", user.id)', route)
        self.assertIn('.eq("owner_id", user.id)', route)
        self.assertIn('.in("memorial_id", memorialIds)', route)
        self.assertIn('.in("order_id", orderIds)', route)
        self.assertIn('.in("ticket_id", ticketIds)', route)
        self.assertIn("MAX_ROWS = 5000", route)
        self.assertIn("Content-Disposition", route)
        self.assertIn("private, no-store", route)
        # Storage paths may be read server-side only to mint short-lived signed
        # download URLs. Raw paths and bucket names must be stripped from JSON metadata.
        self.assertIn("storage_path", route)
        self.assertIn("createSignedUrl", route)
        self.assertIn("safeMediaMetadata = media.map", route)
        self.assertIn("safeRenderJobs = renderJobs.map", route)
        self.assertIn("safeQrPlates = qrPlates.map", route)
        self.assertIn("mediaDownloads", route)
        self.assertIn("mediaMetadata: safeMediaMetadata", route)
        self.assertIn("renderJobs: safeRenderJobs", route)
        self.assertIn("qrPlateArtifacts: safeQrPlates", route)
        self.assertNotIn("access_pin", route)
        self.assertNotIn("SUPABASE_SERVICE_ROLE_KEY", route)

if __name__ == "__main__":
    unittest.main(verbosity=2)

    def test_admin_runtime_health_is_authenticated_read_only_and_sanitized(self):
        route = source("src/app/api/admin/runtime/route.ts")
        self.assertIn("getAdminContext()", route)
        self.assertIn("127.0.0.1", route)
        self.assertIn("/healthz", route)
        self.assertIn("AbortSignal.timeout(1500)", route)
        self.assertIn("Cache-Control", route)
        self.assertIn('"render", "youtube", "account-deletion", "memorial-audio-cleanup"', route)
        self.assertNotIn("process.env", route)
        self.assertNotIn("SUPABASE_SERVICE_ROLE_KEY", route)
        self.assertNotIn("YOUTUBE_REFRESH_TOKEN", route)

    def test_admin_runtime_health_rejects_unexpected_local_supervisor_identity(self):
        route = source("src/app/api/admin/runtime/route.ts")
        self.assertIn('source.service !== "inmemori-worker-supervisor"', route)
        self.assertIn("La respuesta no corresponde al supervisor esperado.", route)
