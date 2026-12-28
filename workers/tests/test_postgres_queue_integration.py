import os
import unittest
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import psycopg2
from psycopg2.extras import RealDictCursor


ROOT = Path(__file__).resolve().parents[2]
DATABASE_URL = os.environ["DATABASE_URL"]


class PostgreSQLQueueContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.admin = psycopg2.connect(DATABASE_URL)
        cls.admin.autocommit = True
        if os.environ.get("INMEMORI_PG_MIGRATIONS_APPLIED") != "1":
            with cls.admin.cursor() as cur:
                cur.execute((ROOT / "workers/tests/sql/postgres_queue_baseline.sql").read_text())
                migrations = ROOT / "supabase/migrations"
                prefixes = [*(f"{number:03d}_" for number in range(1, 23)),
                            *(f"{number:03d}_" for number in range(43, 49)),
                            *(f"{number:03d}_" for number in range(50, 55)),
                            "064_", "073_", "074_", "075_", "076_", "077_", "078_", "079_"]
                for prefix in prefixes:
                    for path in sorted(migrations.glob(f"{prefix}*.sql")):
                        cur.execute(path.read_text())

    @classmethod
    def tearDownClass(cls):
        cls.admin.close()

    def setUp(self):
        with self.admin.cursor() as cur:
            cur.execute("TRUNCATE public.render_jobs, public.memorials CASCADE")


    def prepare_verified_upload(self, job_id, token, memorial_id, *, digest=None, size=2048):
        digest = digest or ("a" * 64)
        with self.admin.cursor() as cur:
            cur.execute(
                "SELECT public.prepare_render_storage_upload(%s,%s,%s,%s,%s)",
                (job_id, token, f"{memorial_id}/{job_id}/{token}.mp4", digest, size),
            )
            cur.execute(
                "SELECT public.confirm_render_storage_upload(%s,%s,%s,%s,%s)",
                (job_id, token, f"{memorial_id}/{job_id}/{token}.mp4", digest, size),
            )
        return f"{memorial_id}/{job_id}/{token}.mp4"

    def add_job(self, *, render_status="pending", youtube_status="pending",
                render_attempts=0, youtube_attempts=0, progress=0,
                render_due="now", youtube_due="now", storage_path="memorial/job.mp4"):
        memorial_id, job_id, owner_id, order_id = uuid.uuid4(), uuid.uuid4(), uuid.uuid4(), uuid.uuid4()
        with self.admin.cursor() as cur:
            cur.execute("INSERT INTO auth.users(id,email) VALUES (%s,%s)", (str(owner_id), f"{owner_id}@queue.test"))
            cur.execute(
                """INSERT INTO public.orders
                   (id,user_id,plan_id,status,amount_ars,mp_payment_id,mp_provider_status,paid_at)
                   SELECT %s,%s,id,'queued_render',price_ars,%s,'approved',now()
                   FROM public.plans WHERE slug='homenaje'""",
                (str(order_id), str(owner_id), "payment-" + str(order_id)),
            )
            cur.execute(
                """INSERT INTO public.memorials(id,user_id,order_id,slug,category,full_name,is_public,is_preview_draft)
                   VALUES (%s,%s,%s,%s,'person','Queue fixture',false,true)""",
                (str(memorial_id), str(owner_id), str(order_id), "queue-" + str(memorial_id)),
            )
            cur.execute(
                """INSERT INTO public.render_jobs
                   (id, memorial_id, status, progress, render_attempts,
                    render_next_attempt_at, generated_video_storage_path,
                    youtube_upload_status, youtube_upload_attempts,
                    youtube_next_attempt_at)
                   VALUES (%s,%s,%s,%s,%s,
                     CASE WHEN %s='future' THEN now()+interval '1 hour'
                          WHEN %s='past' THEN now()-interval '1 hour' ELSE NULL END,
                     %s,%s,%s,
                     CASE WHEN %s='future' THEN now()+interval '1 hour'
                          WHEN %s='past' THEN now()-interval '1 hour' ELSE NULL END)""",
                (str(job_id), str(memorial_id), render_status, progress,
                 render_attempts, render_due, render_due, storage_path,
                 youtube_status, youtube_attempts, youtube_due, youtube_due),
            )
        return str(memorial_id), str(job_id)

    def call_one(self, sql, args=()):
        with self.admin.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(sql, args)
            return cur.fetchone()

    def age_job(self, job_id, minutes):
        with self.admin.cursor() as cur:
            cur.execute("ALTER TABLE public.render_jobs DISABLE TRIGGER render_jobs_set_updated_at")
            cur.execute(
                "UPDATE public.render_jobs SET updated_at=now()-(%s * interval '1 minute') WHERE id=%s",
                (minutes, job_id),
            )
            cur.execute("ALTER TABLE public.render_jobs ENABLE TRIGGER render_jobs_set_updated_at")

    def age_youtube_lease(self, job_id, seconds=1):
        with self.admin.cursor() as cur:
            cur.execute("ALTER TABLE public.render_jobs DISABLE TRIGGER render_jobs_guard_youtube_upload_writes")
            try:
                cur.execute("UPDATE public.render_jobs SET youtube_upload_lease_expires_at=now()-(%s * interval '1 second') WHERE id=%s", (seconds, job_id))
            finally:
                cur.execute("ALTER TABLE public.render_jobs ENABLE TRIGGER render_jobs_guard_youtube_upload_writes")

    def set_youtube_due_for_fixture(self, job_id):
        with self.admin.cursor() as cur:
            cur.execute("ALTER TABLE public.render_jobs DISABLE TRIGGER render_jobs_guard_youtube_upload_writes")
            try:
                cur.execute("UPDATE public.render_jobs SET youtube_next_attempt_at=now()-interval '1 second' WHERE id=%s", (job_id,))
            finally:
                cur.execute("ALTER TABLE public.render_jobs ENABLE TRIGGER render_jobs_guard_youtube_upload_writes")

    def set_render_due_for_fixture(self, job_id):
        with self.admin.cursor() as cur:
            cur.execute("ALTER TABLE public.render_jobs DISABLE TRIGGER render_jobs_guard_execution_writes")
            try:
                cur.execute("UPDATE public.render_jobs SET render_next_attempt_at=now()-interval '1 second' WHERE id=%s", (job_id,))
            finally:
                cur.execute("ALTER TABLE public.render_jobs ENABLE TRIGGER render_jobs_guard_execution_writes")

    def test_real_migrations_install_expected_service_role_only_functions(self):
        checks = [
            ("public.claim_next_youtube_upload(integer)",),
            ("public.render_job_has_verified_payment(uuid)",),
            ("public.renew_youtube_upload_lease(uuid,uuid)",),
            ("public.complete_youtube_upload(uuid,text,uuid)",),
            ("public.fail_youtube_upload(uuid,uuid,text,text,timestamp with time zone)",),
            ("public.advance_render_progress(uuid,uuid,integer,text)",),
            ("public.complete_render_job(uuid,uuid,text)",),
            ("public.fail_render_job(uuid,uuid,integer,text)",),
            ("public.claim_next_render_job(integer)",),
            ("public.prepare_render_storage_upload(uuid,uuid,text,text,bigint)",),
            ("public.list_pending_render_storage_uploads(uuid,uuid)",),
            ("public.confirm_render_storage_upload(uuid,uuid,text,text,bigint)",),
            ("public.claim_completed_render_storage_upload_intents(integer,uuid,integer,timestamp with time zone,uuid,text)",),
            ("public.record_completed_render_storage_reconciliation(uuid,text,uuid,text,text,bigint,text)",),
            ("public.list_render_storage_upload_reviews(uuid,text,integer,timestamp with time zone,uuid)",),
            ("public.resolve_render_storage_upload_review(uuid,uuid,integer,uuid,text,text)",),
        ]
        with self.admin.cursor() as cur:
            for (signature,) in checks:
                cur.execute("SELECT has_function_privilege('service_role', %s, 'EXECUTE')", (signature,))
                self.assertTrue(cur.fetchone()[0], signature)
                for role in ("anon", "authenticated"):
                    cur.execute("SELECT has_function_privilege(%s, %s, 'EXECUTE')", (role, signature))
                    self.assertFalse(cur.fetchone()[0], (role, signature))

    def test_admin_youtube_retry_rejects_refunded_order_without_requeue_or_audit(self):
        memorial_id, job_id = self.add_job(
            render_status="completed", youtube_status="error",
            storage_path="memorial/private/retry-review.mp4",
        )
        actor = self.add_review_actor("operations")
        with self.admin.cursor() as cur:
            cur.execute(
                """UPDATE public.orders SET mp_provider_status='refunded'
                   WHERE id=(SELECT order_id FROM public.memorials WHERE id=%s)""",
                (memorial_id,),
            )
            with self.assertRaises(psycopg2.Error) as raised:
                cur.execute(
                    "SELECT public.admin_retry_youtube_upload(%s,%s)",
                    (actor, job_id),
                )
            self.assertIn("YOUTUBE_ADMIN_RETRY_PAYMENT_NOT_VERIFIED", str(raised.exception))
            cur.execute("ROLLBACK")
            cur.execute(
                """SELECT youtube_upload_status,youtube_upload_attempts,
                          youtube_upload_error,youtube_next_attempt_at
                   FROM public.render_jobs WHERE id=%s""",
                (job_id,),
            )
            self.assertEqual(cur.fetchone(), ("error", 0, None, None))
            cur.execute(
                """SELECT count(*) FROM public.admin_audit_events
                   WHERE target_id=%s AND action='youtube.upload.retry_requested'""",
                (job_id,),
            )
            self.assertEqual(cur.fetchone()[0], 0)

    def test_admin_youtube_retry_accepts_verified_payment_and_audits(self):
        _memorial_id, job_id = self.add_job(
            render_status="completed", youtube_status="error",
            storage_path="memorial/private/retry-verified.mp4",
        )
        actor = self.add_review_actor("operations")
        with self.admin.cursor() as cur:
            cur.execute(
                "SELECT public.admin_retry_youtube_upload(%s,%s)",
                (actor, job_id),
            )
            result = cur.fetchone()[0]
            self.assertEqual(result["youtube_upload_status"], "retry")
            cur.execute(
                """SELECT youtube_upload_status FROM public.render_jobs WHERE id=%s""",
                (job_id,),
            )
            self.assertEqual(cur.fetchone()[0], "retry")
            cur.execute(
                """SELECT count(*) FROM public.admin_audit_events
                   WHERE target_id=%s AND action='youtube.upload.retry_requested'""",
                (job_id,),
            )
            self.assertEqual(cur.fetchone()[0], 1)

    def test_render_claim_is_exclusive_under_real_row_lock_and_skip_locked(self):
        _, job_id = self.add_job()
        first = psycopg2.connect(DATABASE_URL)
        second = psycopg2.connect(DATABASE_URL)
        try:
            first.autocommit = False
            second.autocommit = False
            with first.cursor() as cur:
                cur.execute("SELECT id FROM public.claim_next_render_job(5)")
                self.assertEqual(str(cur.fetchone()[0]), job_id)
            with second.cursor() as cur:
                cur.execute("SELECT id FROM public.claim_next_render_job(5)")
                self.assertIsNone(cur.fetchone())
            first.commit()
            second.commit()
        finally:
            first.close()
            second.close()

    def test_youtube_claim_is_exclusive_under_real_row_lock_and_skip_locked(self):
        _, job_id = self.add_job()
        first = psycopg2.connect(DATABASE_URL)
        second = psycopg2.connect(DATABASE_URL)
        try:
            first.autocommit = False
            second.autocommit = False
            with first.cursor() as cur:
                cur.execute("SELECT id FROM public.claim_next_youtube_upload(5)")
                self.assertEqual(str(cur.fetchone()[0]), job_id)
            with second.cursor() as cur:
                cur.execute("SELECT id FROM public.claim_next_youtube_upload(5)")
                self.assertIsNone(cur.fetchone())
            first.commit()
            second.commit()
        finally:
            first.close()
            second.close()

    def test_render_backoff_due_filter_and_stale_recovery_and_ceiling(self):
        _, future_id = self.add_job(render_due="future")
        self.assertIsNone(self.call_one("SELECT id FROM public.claim_next_render_job(3)"))
        with self.admin.cursor() as cur:
            self.set_render_due_for_fixture(future_id)
        self.assertEqual(str(self.call_one("SELECT id FROM public.claim_next_render_job(3)")["id"]), future_id)

        _, stale_id = self.add_job(render_status="processing", render_attempts=1, progress=72)
        self.age_job(stale_id, 21)
        claimed = self.call_one("SELECT id, render_attempts, progress FROM public.claim_next_render_job(3)")
        self.assertEqual(str(claimed["id"]), stale_id)
        self.assertEqual(claimed["render_attempts"], 2)
        self.assertEqual(claimed["progress"], 72)

        with self.admin.cursor() as cur:
            cur.execute("TRUNCATE public.render_jobs, public.memorials CASCADE")
        _, exhausted_id = self.add_job(render_status="processing", render_attempts=3)
        self.age_job(exhausted_id, 21)
        with self.admin.cursor() as cur:
            cur.execute("SELECT id FROM public.claim_next_render_job(3)")
            cur.fetchone()
            cur.execute("SELECT status FROM public.render_jobs WHERE id=%s", (exhausted_id,))
            self.assertEqual(cur.fetchone()[0], "failed")

    def test_youtube_backoff_due_filter_stale_recovery_and_attempt_ceiling(self):
        _, future_id = self.add_job(youtube_due="future")
        self.assertIsNone(self.call_one("SELECT id FROM public.claim_next_youtube_upload(2)"))
        self.set_youtube_due_for_fixture(future_id)
        first = self.call_one("SELECT id,youtube_upload_attempts,youtube_upload_claim_token FROM public.claim_next_youtube_upload(2)")
        self.assertEqual(str(first["id"]), future_id)
        self.assertEqual(first["youtube_upload_attempts"], 1)
        first_token = str(first["youtube_upload_claim_token"])
        self.age_youtube_lease(future_id)
        second = self.call_one("SELECT id,youtube_upload_attempts,youtube_upload_claim_token FROM public.claim_next_youtube_upload(2)")
        self.assertEqual(str(second["id"]), future_id)
        self.assertEqual(second["youtube_upload_attempts"], 2)
        self.assertNotEqual(str(second["youtube_upload_claim_token"]), first_token)
        self.age_youtube_lease(future_id)
        with self.admin.cursor() as cur:
            cur.execute("SELECT id FROM public.claim_next_youtube_upload(2)")
            self.assertIsNone(cur.fetchone())
            cur.execute("SELECT youtube_upload_status,youtube_next_attempt_at,youtube_upload_lease_expires_at FROM public.render_jobs WHERE id=%s", (future_id,))
            status,next_attempt,lease=cur.fetchone()
            self.assertEqual(status,"error")
            self.assertIsNone(next_attempt)
            self.assertIsNone(lease)

    def test_payment_exceptions_block_new_render_and_youtube_claims(self):
        memorial_id, job_id = self.add_job()
        with self.admin.cursor() as cur:
            cur.execute(
                """UPDATE public.orders SET mp_provider_status='charged_back'
                   WHERE id=(SELECT order_id FROM public.memorials WHERE id=%s)""",
                (memorial_id,),
            )
            cur.execute("SELECT id FROM public.claim_next_render_job(5)")
            self.assertIsNone(cur.fetchone())
            cur.execute("SELECT id FROM public.claim_next_youtube_upload(5)")
            self.assertIsNone(cur.fetchone())
            cur.execute("SELECT status,youtube_upload_status FROM public.render_jobs WHERE id=%s", (job_id,))
            self.assertEqual(cur.fetchone(), ("pending", "pending"))

    def test_inflight_render_is_terminally_stopped_when_payment_becomes_exceptional(self):
        memorial_id, job_id = self.add_job()
        claim = self.call_one("SELECT id,render_claim_token FROM public.claim_next_render_job(5)")
        token = str(claim["render_claim_token"])
        with self.admin.cursor() as cur:
            cur.execute(
                """UPDATE public.orders SET mp_provider_status='refunded'
                   WHERE id=(SELECT order_id FROM public.memorials WHERE id=%s)""",
                (memorial_id,),
            )
            with self.assertRaises(psycopg2.Error):
                cur.execute("SELECT public.advance_render_progress(%s,%s,40,'Renderizando')", (job_id, token))
            cur.execute("ROLLBACK")
            cur.execute("SELECT public.fail_render_job(%s,%s,5,'payment exception')", (job_id, token))
            cur.execute("SELECT status,current_step,error_log,generated_video_storage_path FROM public.render_jobs WHERE id=%s", (job_id,))
            status,step,error,path=cur.fetchone()
            self.assertEqual(status,"failed")
            self.assertEqual(step,"Render detenido: pago requiere revisión manual")
            self.assertEqual(error,"PAYMENT_REQUIRES_MANUAL_REVIEW")
            self.assertEqual(path,"memorial/job.mp4")

    def test_inflight_youtube_upload_lease_stops_on_payment_exception(self):
        memorial_id, job_id = self.add_job(render_status="completed", youtube_status="pending")
        claim = self.call_one("SELECT id,youtube_upload_claim_token FROM public.claim_next_youtube_upload(5)")
        token = str(claim["youtube_upload_claim_token"])
        with self.admin.cursor() as cur:
            cur.execute(
                """UPDATE public.orders SET mp_provider_status='partially_refunded'
                   WHERE id=(SELECT order_id FROM public.memorials WHERE id=%s)""",
                (memorial_id,),
            )
            with self.assertRaises(psycopg2.Error):
                cur.execute("SELECT public.renew_youtube_upload_lease(%s,%s)", (job_id, token))
            cur.execute("ROLLBACK")
            cur.execute(
                """SELECT public.fail_youtube_upload(%s,%s,'retry','temporary network error',now()+interval '1 minute')""",
                (job_id, token),
            )
            cur.execute(
                """SELECT youtube_upload_status,youtube_upload_error,youtube_next_attempt_at,
                          youtube_upload_lease_expires_at
                   FROM public.render_jobs WHERE id=%s""",
                (job_id,),
            )
            status,error,next_attempt,lease=cur.fetchone()
            self.assertEqual(status,"error")
            self.assertEqual(error,"PAYMENT_REQUIRES_MANUAL_REVIEW")
            self.assertIsNone(next_attempt)
            self.assertIsNone(lease)

    def test_progress_is_monotonic_and_rejects_non_processing_jobs(self):
        memorial_id, job_id = self.add_job()
        claim = self.call_one("SELECT id, render_claim_token FROM public.claim_next_render_job(5)")
        token = str(claim["render_claim_token"])
        with self.admin.cursor() as cur:
            cur.execute("SELECT public.advance_render_progress(%s, %s, 70, 'FFmpeg')", (job_id, token))
            cur.execute("SELECT public.advance_render_progress(%s, %s, 35, 'late event')", (job_id, token))
            cur.execute("SELECT progress, current_step FROM public.render_jobs WHERE id=%s", (job_id,))
            self.assertEqual(cur.fetchone(), (70, "FFmpeg"))
            with self.assertRaises(psycopg2.Error):
                cur.execute("SELECT public.advance_render_progress(%s, %s, 101, 'invalid')", (job_id, token))
            cur.execute("ROLLBACK")
            self.prepare_verified_upload(job_id, token, memorial_id)
            cur.execute("SELECT public.complete_render_job(%s, %s, %s)",
                        (job_id, token, f"{memorial_id}/{job_id}/{token}.mp4"))
            with self.assertRaises(psycopg2.Error):
                cur.execute("SELECT public.advance_render_progress(%s, %s, 80, 'late')", (job_id, token))
            cur.execute("ROLLBACK")

    def test_recovered_execution_fences_old_worker_progress_failure_and_completion(self):
        memorial_id, job_id = self.add_job()
        first = self.call_one("SELECT id, render_claim_token FROM public.claim_next_render_job(5)")
        old_token = str(first["render_claim_token"])
        self.age_job(job_id, 21)
        second = self.call_one("SELECT id, render_claim_token FROM public.claim_next_render_job(5)")
        new_token = str(second["render_claim_token"])
        self.assertNotEqual(old_token, new_token)

        with self.admin.cursor() as cur:
            with self.assertRaises(psycopg2.Error):
                cur.execute("SELECT public.advance_render_progress(%s, %s, 90, 'stale')", (job_id, old_token))
            cur.execute("ROLLBACK")
            with self.assertRaises(psycopg2.Error):
                cur.execute("SELECT public.fail_render_job(%s, %s, 5, 'stale failure')", (job_id, old_token))
            cur.execute("ROLLBACK")
            with self.assertRaises(psycopg2.Error):
                cur.execute("SELECT public.complete_render_job(%s, %s, %s)", (job_id, old_token, f"{memorial_id}/{job_id}/{old_token}.mp4"))
            cur.execute("ROLLBACK")

            cur.execute("SELECT public.advance_render_progress(%s, %s, 75, 'vigente')", (job_id, new_token))
            self.prepare_verified_upload(job_id, new_token, memorial_id)
            cur.execute("SELECT public.complete_render_job(%s, %s, %s)", (job_id, new_token, f"{memorial_id}/{job_id}/{new_token}.mp4"))
            cur.execute("SELECT status, progress, render_claim_token, youtube_upload_status FROM public.render_jobs WHERE id=%s", (job_id,))
            self.assertEqual(cur.fetchone(), ("completed", 85, new_token, "pending"))

    def test_stale_worker_cannot_write_after_new_attempt_requeues_job(self):
        _, job_id = self.add_job()
        first = self.call_one("SELECT render_claim_token FROM public.claim_next_render_job(5)")
        old_token = str(first["render_claim_token"])
        self.age_job(job_id, 21)
        second = self.call_one("SELECT render_claim_token FROM public.claim_next_render_job(5)")
        new_token = str(second["render_claim_token"])
        self.assertNotEqual(old_token, new_token)
        self.call_one("SELECT public.fail_render_job(%s, %s, 5, 'retryable')", (job_id, new_token))

        with self.admin.cursor() as cur:
            with self.assertRaises(psycopg2.Error):
                cur.execute(
                    "UPDATE public.render_jobs SET status='completed', generated_video_storage_path='stale.mp4' WHERE id=%s",
                    (job_id,),
                )
            cur.execute("ROLLBACK")
            cur.execute("SELECT status, render_claim_token FROM public.render_jobs WHERE id=%s", (job_id,))
            status, stored_token = cur.fetchone()
            self.assertEqual(status, "pending")
            self.assertEqual(str(stored_token), new_token)

    def test_legacy_direct_update_cannot_bypass_render_claim_fencing(self):
        _, job_id = self.add_job()
        claim = self.call_one("SELECT id, render_claim_token FROM public.claim_next_render_job(5)")
        token = str(claim["render_claim_token"])
        with self.admin.cursor() as cur:
            with self.assertRaises(psycopg2.Error):
                cur.execute(
                    "UPDATE public.render_jobs SET status='completed', generated_video_storage_path='legacy.mp4' WHERE id=%s",
                    (job_id,),
                )
            cur.execute("ROLLBACK")
            cur.execute("SELECT status, render_claim_token FROM public.render_jobs WHERE id=%s", (job_id,))
            status, stored_token = cur.fetchone()
            self.assertEqual(status, "processing")
            self.assertEqual(str(stored_token), token)


    def test_render_completion_requires_verified_upload_intent(self):
        memorial_id, job_id = self.add_job()
        claim = self.call_one("SELECT render_claim_token FROM public.claim_next_render_job(5)")
        token = str(claim["render_claim_token"])
        with self.admin.cursor() as cur:
            with self.assertRaises(psycopg2.Error):
                cur.execute(
                    "SELECT public.complete_render_job(%s,%s,%s)",
                    (job_id, token, f"{memorial_id}/{job_id}/{token}.mp4"),
                )
            cur.execute("ROLLBACK")


    def test_render_upload_intent_path_and_digest_are_immutable_per_claim(self):
        memorial_id, job_id = self.add_job()
        claim = self.call_one("SELECT render_claim_token FROM public.claim_next_render_job(5)")
        token = str(claim["render_claim_token"])
        path = f"{memorial_id}/{job_id}/{token}.mp4"
        with self.admin.cursor() as cur:
            cur.execute(
                "SELECT public.prepare_render_storage_upload(%s,%s,%s,%s,%s)",
                (job_id, token, path, "a" * 64, 2048),
            )
            with self.assertRaises(psycopg2.Error):
                cur.execute(
                    "SELECT public.prepare_render_storage_upload(%s,%s,%s,%s,%s)",
                    (job_id, token, path, "b" * 64, 2048),
                )
            cur.execute("ROLLBACK")
            cur.execute("SELECT sha256 FROM public.render_storage_upload_intents WHERE job_id=%s", (job_id,))
            self.assertEqual(cur.fetchone()[0], "a" * 64)

    def test_old_upload_intent_survives_lease_expiry_and_is_adopted_by_new_token(self):
        memorial_id, job_id = self.add_job()
        first = self.call_one("SELECT render_claim_token FROM public.claim_next_render_job(5)")
        old_token = str(first["render_claim_token"])
        old_path = self.prepare_verified_upload(job_id, old_token, memorial_id)
        # Simulate Storage upload was prepared but no completion was committed:
        with self.admin.cursor() as cur:
            cur.execute(
                "UPDATE public.render_storage_upload_intents SET status='pending', verified_by_claim_token=NULL WHERE job_id=%s",
                (job_id,),
            )
        self.age_job(job_id, 21)
        second = self.call_one("SELECT render_claim_token FROM public.claim_next_render_job(5)")
        new_token = str(second["render_claim_token"])
        self.assertNotEqual(old_token, new_token)
        with self.admin.cursor() as cur:
            cur.execute(
                "SELECT storage_path, sha256, byte_size FROM public.list_pending_render_storage_uploads(%s,%s)",
                (job_id, new_token),
            )
            self.assertEqual(cur.fetchone(), (old_path, "a" * 64, 2048))
            cur.execute(
                "SELECT public.confirm_render_storage_upload(%s,%s,%s,%s,%s)",
                (job_id, new_token, old_path, "a" * 64, 2048),
            )
            cur.execute("SELECT public.complete_render_job(%s,%s,%s)", (job_id, new_token, old_path))
            cur.execute("SELECT status, generated_video_storage_path FROM public.render_jobs WHERE id=%s", (job_id,))
            self.assertEqual(cur.fetchone(), ("completed", old_path))

    def test_stale_claim_cannot_list_or_confirm_an_upload_intent(self):
        memorial_id, job_id = self.add_job()
        first = self.call_one("SELECT render_claim_token FROM public.claim_next_render_job(5)")
        old_token = str(first["render_claim_token"])
        old_path = self.prepare_verified_upload(job_id, old_token, memorial_id)
        self.age_job(job_id, 21)
        second = self.call_one("SELECT render_claim_token FROM public.claim_next_render_job(5)")
        new_token = str(second["render_claim_token"])
        with self.admin.cursor() as cur:
            with self.assertRaises(psycopg2.Error):
                cur.execute("SELECT * FROM public.list_pending_render_storage_uploads(%s,%s)", (job_id, old_token))
            cur.execute("ROLLBACK")
            with self.assertRaises(psycopg2.Error):
                cur.execute(
                    "SELECT public.confirm_render_storage_upload(%s,%s,%s,%s,%s)",
                    (job_id, old_token, old_path, "a" * 64, 2048),
                )
            cur.execute("ROLLBACK")
            cur.execute("SELECT storage_path FROM public.list_pending_render_storage_uploads(%s,%s)", (job_id, new_token))
            self.assertEqual(cur.fetchone()[0], old_path)

    def test_youtube_claim_token_fences_stale_completion_failure_and_renewal(self):
        memorial_id, job_id = self.add_job()
        first = self.call_one("SELECT youtube_upload_claim_token FROM public.claim_next_youtube_upload(5)")
        old_token = str(first["youtube_upload_claim_token"])
        self.age_youtube_lease(job_id)
        second = self.call_one("SELECT youtube_upload_claim_token FROM public.claim_next_youtube_upload(5)")
        new_token = str(second["youtube_upload_claim_token"])
        self.assertNotEqual(old_token,new_token)
        with self.admin.cursor() as cur:
            with self.assertRaises(psycopg2.Error):
                cur.execute("SELECT public.renew_youtube_upload_lease(%s,%s)",(job_id,old_token))
            cur.execute("ROLLBACK")
            with self.assertRaises(psycopg2.Error):
                cur.execute("SELECT public.complete_youtube_upload(%s,%s,%s)",(job_id,"stale-video",old_token))
            cur.execute("ROLLBACK")
            with self.assertRaises(psycopg2.Error):
                cur.execute("SELECT public.fail_youtube_upload(%s,%s,'error','stale failure',NULL)",(job_id,old_token))
            cur.execute("ROLLBACK")
            cur.execute("SELECT public.renew_youtube_upload_lease(%s,%s)",(job_id,new_token))
            cur.execute("SELECT public.complete_youtube_upload(%s,%s,%s)",(job_id,"yt-private-123",new_token))
            cur.execute("SELECT youtube_upload_status,youtube_video_id,youtube_upload_claim_token,youtube_upload_lease_expires_at FROM public.render_jobs WHERE id=%s",(job_id,))
            status,video_id,token,lease=cur.fetchone()
            self.assertEqual((status,video_id,str(token),lease),("uploaded","yt-private-123",new_token,None))
            cur.execute("SELECT youtube_video_id,youtube_video_privacy FROM public.memorials WHERE id=%s",(memorial_id,))
            self.assertEqual(cur.fetchone(),("yt-private-123","private"))

    def test_youtube_lease_renewal_prevents_reclaim_until_expiry(self):
        _, job_id = self.add_job()
        first = self.call_one("SELECT youtube_upload_claim_token FROM public.claim_next_youtube_upload(5)")
        token = str(first["youtube_upload_claim_token"])
        with self.admin.cursor() as cur:
            cur.execute("SELECT public.renew_youtube_upload_lease(%s,%s)",(job_id,token))
            cur.execute("SELECT id FROM public.claim_next_youtube_upload(5)")
            self.assertIsNone(cur.fetchone())
        self.age_youtube_lease(job_id)
        second = self.call_one("SELECT youtube_upload_claim_token FROM public.claim_next_youtube_upload(5)")
        self.assertNotEqual(token,str(second["youtube_upload_claim_token"]))

    def test_direct_youtube_status_write_is_rejected(self):
        _, job_id = self.add_job()
        self.call_one("SELECT youtube_upload_claim_token FROM public.claim_next_youtube_upload(5)")
        with self.admin.cursor() as cur:
            with self.assertRaises(psycopg2.Error):
                cur.execute("UPDATE public.render_jobs SET youtube_upload_status='retry' WHERE id=%s",(job_id,))
            cur.execute("ROLLBACK")
            cur.execute("SELECT youtube_upload_status FROM public.render_jobs WHERE id=%s",(job_id,))
            self.assertEqual(cur.fetchone()[0],"processing")

    def test_youtube_completion_rechecks_payment_and_stops_exceptional_upload(self):
        memorial_id, job_id = self.add_job()
        claim = self.call_one("SELECT youtube_upload_claim_token FROM public.claim_next_youtube_upload(5)")
        token = str(claim["youtube_upload_claim_token"])
        with self.admin.cursor() as cur:
            cur.execute(
                """UPDATE public.orders
                   SET mp_provider_status='refunded'
                   WHERE id=(SELECT order_id FROM public.memorials WHERE id=%s)""",
                (memorial_id,),
            )
            with self.assertRaises(psycopg2.Error):
                cur.execute(
                    "SELECT public.complete_youtube_upload(%s,'must-not-publish',%s)",
                    (job_id, token),
                )
            cur.execute("ROLLBACK")
            cur.execute(
                "SELECT public.fail_youtube_upload(%s,%s,'retry','payment changed',now()+interval '1 minute')",
                (job_id, token),
            )
            cur.execute(
                """SELECT youtube_upload_status,youtube_video_id,youtube_next_attempt_at,
                          youtube_upload_lease_expires_at,youtube_upload_error
                   FROM public.render_jobs WHERE id=%s""",
                (job_id,),
            )
            self.assertEqual(cur.fetchone(),("error",None,None,None,"PAYMENT_REQUIRES_MANUAL_REVIEW"))
            cur.execute(
                "SELECT youtube_video_id,youtube_video_privacy FROM public.memorials WHERE id=%s",
                (memorial_id,),
            )
            self.assertEqual(cur.fetchone(),(None,None))

    def test_youtube_completion_persists_job_and_memorial_in_one_transaction(self):
        memorial_id, job_id = self.add_job()
        claim = self.call_one("SELECT id,render_claim_token FROM public.claim_next_render_job(5)")
        token = str(claim["render_claim_token"])
        with self.admin.cursor() as cur:
            self.prepare_verified_upload(job_id,token,memorial_id)
            cur.execute("SELECT public.complete_render_job(%s,%s,%s)",(job_id,token,f"{memorial_id}/{job_id}/{token}.mp4"))
        youtube_claim = self.call_one("SELECT id,youtube_upload_claim_token FROM public.claim_next_youtube_upload(5)")
        self.assertEqual(str(youtube_claim["id"]),job_id)
        with self.admin.cursor() as cur:
            cur.execute("SELECT public.complete_youtube_upload(%s,'yt-private-123',%s)",(job_id,str(youtube_claim["youtube_upload_claim_token"])))
            cur.execute("SELECT youtube_upload_status,youtube_video_id,youtube_video_url FROM public.render_jobs WHERE id=%s",(job_id,))
            self.assertEqual(cur.fetchone(),("uploaded","yt-private-123","https://www.youtube.com/watch?v=yt-private-123"))
            cur.execute("SELECT youtube_video_id, youtube_video_url, youtube_video_privacy FROM public.memorials WHERE id=%s", (memorial_id,))
            self.assertEqual(cur.fetchone(), ("yt-private-123", "https://www.youtube.com/watch?v=yt-private-123", "private"))


    def create_completed_job_with_prior_pending_intent(self):
        memorial_id, job_id = self.add_job()
        first = self.call_one("SELECT render_claim_token FROM public.claim_next_render_job(5)")
        old_token = str(first["render_claim_token"])
        old_path = f"{memorial_id}/{job_id}/{old_token}.mp4"
        with self.admin.cursor() as cur:
            cur.execute("SELECT public.prepare_render_storage_upload(%s,%s,%s,%s,%s)",
                        (job_id, old_token, old_path, "a" * 64, 2048))
        self.age_job(job_id, 21)
        second = self.call_one("SELECT render_claim_token FROM public.claim_next_render_job(5)")
        new_token = str(second["render_claim_token"])
        new_path = self.prepare_verified_upload(job_id, new_token, memorial_id, digest="b" * 64)
        with self.admin.cursor() as cur:
            cur.execute("SELECT public.complete_render_job(%s,%s,%s)", (job_id, new_token, new_path))
        return job_id, old_path, old_token, new_path

    def claim_completed_intents(self, limit=10, cursor=None):
        lease = str(uuid.uuid4())
        cursor = cursor or (None, None, None)
        row = self.call_one(
            "SELECT * FROM public.claim_completed_render_storage_upload_intents(%s,%s,300,%s,%s,%s)",
            (limit, lease, *cursor),
        )
        return row, lease

    def test_completed_job_exposes_prior_pending_intent_for_reconciliation(self):
        job_id, old_path, old_token, current_path = self.create_completed_job_with_prior_pending_intent()
        row, _lease = self.claim_completed_intents()
        self.assertEqual(str(row["job_id"]), job_id)
        self.assertEqual(row["storage_path"], old_path)
        self.assertNotEqual(row["storage_path"], current_path)
        self.assertEqual(str(row["origin_claim_token"]), old_token)

    def test_completed_output_reference_is_excluded_and_preserved(self):
        job_id, _old_path, _old_token, current_path = self.create_completed_job_with_prior_pending_intent()
        row, _lease = self.claim_completed_intents(limit=10)
        self.assertNotEqual(row["storage_path"], current_path)
        with self.admin.cursor() as cur:
            cur.execute("SELECT status FROM public.render_storage_upload_intents WHERE job_id=%s AND storage_path=%s",
                        (job_id, current_path))
            self.assertEqual(cur.fetchone()[0], "completed")

    def test_expired_reconciliation_lease_cannot_record_result(self):
        job_id, old_path, _old_token, _current_path = self.create_completed_job_with_prior_pending_intent()
        _row, lease = self.claim_completed_intents()
        with self.admin.cursor() as cur:
            cur.execute("UPDATE public.render_storage_upload_intents SET reconciliation_lease_expires_at=now()-interval '1 second' WHERE job_id=%s AND storage_path=%s",
                        (job_id, old_path))
            with self.assertRaises(psycopg2.Error):
                cur.execute("SELECT public.record_completed_render_storage_reconciliation(%s,%s,%s,'absent')",
                            (job_id, old_path, lease))

    def test_absent_reconciliation_retries_with_backoff_and_records_evidence(self):
        job_id, old_path, _old_token, _current_path = self.create_completed_job_with_prior_pending_intent()
        _row, lease = self.claim_completed_intents()
        with self.admin.cursor() as cur:
            cur.execute("SELECT public.record_completed_render_storage_reconciliation(%s,%s,%s,'absent')",
                        (job_id, old_path, lease))
            self.assertEqual(cur.fetchone()[0], "absent")
            cur.execute("SELECT reconciliation_attempts FROM public.render_storage_upload_intents WHERE job_id=%s AND storage_path=%s",
                        (job_id, old_path))
            self.assertEqual(cur.fetchone()[0], 1)
            cur.execute("SELECT count(*) FROM public.claim_completed_render_storage_upload_intents(10,%s,300,NULL,NULL,NULL)",
                        (str(uuid.uuid4()),))
            self.assertEqual(cur.fetchone()[0], 0)
            cur.execute("UPDATE public.render_storage_upload_intents SET reconciliation_next_attempt_at=now()-interval '1 second' WHERE job_id=%s AND storage_path=%s",
                        (job_id, old_path))
        _row2, lease2 = self.claim_completed_intents()
        with self.admin.cursor() as cur:
            cur.execute("SELECT public.record_completed_render_storage_reconciliation(%s,%s,%s,'uncertain',NULL,NULL,'storage_read_failed')",
                        (job_id, old_path, lease2))
            self.assertEqual(cur.fetchone()[0], "read_uncertain")
            cur.execute("SELECT reconciliation_attempts,reconciliation_error_code FROM public.render_storage_upload_intents WHERE job_id=%s AND storage_path=%s",
                        (job_id, old_path))
            self.assertEqual(cur.fetchone(), (2, "storage_read_failed"))

    def test_completed_intent_claim_is_exclusive_under_concurrent_workers(self):
        _job_id, old_path, _old_token, _current_path = self.create_completed_job_with_prior_pending_intent()
        first = psycopg2.connect(DATABASE_URL)
        second = psycopg2.connect(DATABASE_URL)
        try:
            first.autocommit = False
            second.autocommit = False
            with first.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute("SELECT * FROM public.claim_completed_render_storage_upload_intents(1,%s,300,NULL,NULL,NULL)",
                            (str(uuid.uuid4()),))
                self.assertEqual(cur.fetchone()["storage_path"], old_path)
            with second.cursor() as cur:
                cur.execute("SELECT count(*) FROM public.claim_completed_render_storage_upload_intents(1,%s,300,NULL,NULL,NULL)",
                            (str(uuid.uuid4()),))
                self.assertEqual(cur.fetchone()[0], 0)
            first.commit()
            second.commit()
        finally:
            first.close()
            second.close()

    def test_completed_intent_claim_uses_keyset_pagination(self):
        first = self.create_completed_job_with_prior_pending_intent()
        second = self.create_completed_job_with_prior_pending_intent()
        row1, _lease1 = self.claim_completed_intents(limit=1)
        cursor = (row1["created_at"], row1["job_id"], row1["storage_path"])
        row2, _lease2 = self.claim_completed_intents(limit=1, cursor=cursor)
        self.assertNotEqual(str(row1["job_id"]), str(row2["job_id"]))
        self.assertEqual({str(row1["job_id"]), str(row2["job_id"])}, {first[0], second[0]})


    def test_original_render_claim_cannot_confirm_an_old_upload_after_job_completion(self):
        job_id, old_path, old_token, _current_path = self.create_completed_job_with_prior_pending_intent()
        with self.admin.cursor() as cur:
            with self.assertRaises(psycopg2.Error):
                cur.execute("SELECT public.confirm_render_storage_upload(%s,%s,%s,%s,%s)",
                            (job_id, old_token, old_path, "a" * 64, 2048))

    def test_absent_intent_moves_to_manual_review_after_five_bounded_attempts(self):
        job_id, old_path, _old_token, _current_path = self.create_completed_job_with_prior_pending_intent()
        final_state = None
        for attempt in range(5):
            _row, lease = self.claim_completed_intents()
            with self.admin.cursor() as cur:
                cur.execute("SELECT public.record_completed_render_storage_reconciliation(%s,%s,%s,'absent')",
                            (job_id, old_path, lease))
                final_state = cur.fetchone()[0]
                if attempt < 4:
                    cur.execute("UPDATE public.render_storage_upload_intents SET reconciliation_next_attempt_at=now()-interval '1 second' WHERE job_id=%s AND storage_path=%s",
                                (job_id, old_path))
        self.assertEqual(final_state, "manual_review")
        with self.admin.cursor() as cur:
            cur.execute("SELECT reconciliation_attempts FROM public.render_storage_upload_intents WHERE job_id=%s AND storage_path=%s",
                        (job_id, old_path))
            self.assertEqual(cur.fetchone()[0], 5)


    def add_review_actor(self, scope="global", revoked=False):
        actor_id = str(uuid.uuid4())
        with self.admin.cursor() as cur:
            cur.execute("INSERT INTO auth.users(id,email) VALUES (%s,%s)", (actor_id, f"{actor_id}@review.test"))
            cur.execute(
                """INSERT INTO public.admin_access_grants(user_id,access_level,scope,reason_code,revoked_at)
                   VALUES (%s,%s,%s,'test_review_access',CASE WHEN %s THEN now() ELSE NULL END)""",
                (actor_id, "admin", scope, revoked),
            )
            if not revoked:
                cur.execute("UPDATE public.profiles SET role='admin' WHERE id=%s", (actor_id,))
        return actor_id

    def create_manual_review(self, outcome="identical"):
        job_id, old_path, _old_token, _current_path = self.create_completed_job_with_prior_pending_intent()
        if outcome in ("identical", "different"):
            _row, lease = self.claim_completed_intents()
            digest = "a" * 64 if outcome == "identical" else "b" * 64
            with self.admin.cursor() as cur:
                cur.execute(
                    "SELECT public.record_completed_render_storage_reconciliation(%s,%s,%s,%s,%s,2048,NULL)",
                    (job_id, old_path, lease, outcome, digest),
                )
                state = cur.fetchone()[0]
            self.assertEqual(state, "identical_manual_review" if outcome == "identical" else "different_manual_review")
        elif outcome == "absent":
            state = None
            for attempt in range(5):
                _row, lease = self.claim_completed_intents()
                with self.admin.cursor() as cur:
                    cur.execute("SELECT public.record_completed_render_storage_reconciliation(%s,%s,%s,'absent')",
                                (job_id, old_path, lease))
                    state = cur.fetchone()[0]
                    if attempt < 4:
                        cur.execute("UPDATE public.render_storage_upload_intents SET reconciliation_next_attempt_at=now()-interval '1 second' WHERE job_id=%s AND storage_path=%s",
                                    (job_id, old_path))
            self.assertEqual(state, "manual_review")
        else:
            raise AssertionError(outcome)
        return job_id, old_path

    def resolve_review(self, actor_id, review_id, *, request_id=None, decision="acknowledge_preserve_evidence",
                       reason="preserve_evidence", expected_version=0):
        request_id = request_id or str(uuid.uuid4())
        return self.call_one(
            "SELECT public.resolve_render_storage_upload_review(%s,%s,%s,%s,%s,%s) AS result",
            (actor_id, review_id, expected_version, request_id, decision, reason),
        )["result"]

    def test_render_review_queue_is_global_admin_only_and_hides_storage_paths_and_tokens(self):
        job_id, old_path = self.create_manual_review("identical")
        admin_actor = self.add_review_actor("operations")
        global_actor = self.add_review_actor("global")
        with self.admin.cursor() as cur:
            with self.assertRaises(psycopg2.Error):
                cur.execute("SELECT * FROM public.list_render_storage_upload_reviews(%s,'open',10,NULL,NULL)", (admin_actor,))
            cur.execute("ROLLBACK")
            cur.execute("SELECT * FROM public.list_render_storage_upload_reviews(%s,'open',10,NULL,NULL)", (global_actor,))
            row = cur.fetchone()
            columns = [item.name for item in cur.description]
            self.assertEqual(row[1], job_id)
            self.assertNotIn("storage_path", columns)
            self.assertNotIn("origin_claim_token", columns)
            self.assertNotIn(old_path, repr(row))

    def test_render_review_queue_keyset_pagination_has_no_duplicate_items(self):
        self.create_manual_review("identical")
        self.create_manual_review("different")
        actor = self.add_review_actor()
        first = self.call_one(
            "SELECT * FROM public.list_render_storage_upload_reviews(%s,'open',1,NULL,NULL)",
            (actor,),
        )
        second = self.call_one(
            "SELECT * FROM public.list_render_storage_upload_reviews(%s,'open',1,%s,%s)",
            (actor, first["created_at"], first["review_id"]),
        )
        self.assertNotEqual(str(first["review_id"]), str(second["review_id"]))

    def test_render_review_resolution_is_idempotent_and_preserves_evidence(self):
        job_id, old_path = self.create_manual_review("identical")
        actor = self.add_review_actor()
        review = self.call_one("SELECT review_id,sha256,byte_size,observed_sha256,observed_byte_size FROM public.render_storage_upload_intents WHERE job_id=%s AND storage_path=%s",
                               (job_id, old_path))
        request_id = str(uuid.uuid4())
        first = self.resolve_review(actor, str(review["review_id"]), request_id=request_id)
        retry = self.resolve_review(actor, str(review["review_id"]), request_id=request_id)
        self.assertFalse(first["idempotent"])
        self.assertTrue(retry["idempotent"])
        self.assertEqual(first["review_version"], 1)
        with self.admin.cursor() as cur:
            cur.execute("SELECT review_status,review_version,sha256,byte_size,observed_sha256,observed_byte_size FROM public.render_storage_upload_intents WHERE review_id=%s",
                        (str(review["review_id"]),))
            self.assertEqual(cur.fetchone(), ("resolved", 1, review["sha256"], review["byte_size"], review["observed_sha256"], review["observed_byte_size"]))
            cur.execute("SELECT count(*) FROM public.render_storage_upload_review_events WHERE review_id=%s",
                        (str(review["review_id"]),))
            self.assertEqual(cur.fetchone()[0], 1)

    def test_render_review_confirm_absent_requires_five_absent_observations(self):
        job_id, old_path = self.create_manual_review("absent")
        actor = self.add_review_actor()
        review = self.call_one("SELECT review_id FROM public.render_storage_upload_intents WHERE job_id=%s AND storage_path=%s",
                               (job_id, old_path))
        result = self.resolve_review(actor, str(review["review_id"]), decision="confirm_absent", reason="absence_confirmed")
        self.assertEqual(result["review_status"], "resolved")
        job_id2, old_path2 = self.create_manual_review("identical")
        review2 = self.call_one("SELECT review_id FROM public.render_storage_upload_intents WHERE job_id=%s AND storage_path=%s",
                                (job_id2, old_path2))
        with self.admin.cursor() as cur:
            with self.assertRaises(psycopg2.Error):
                cur.execute("SELECT public.resolve_render_storage_upload_review(%s,%s,0,%s,'confirm_absent','absence_confirmed')",
                            (actor, str(review2["review_id"]), str(uuid.uuid4())))
            cur.execute("ROLLBACK")

    def test_two_reviewers_cannot_resolve_the_same_version_concurrently(self):
        job_id, old_path = self.create_manual_review("different")
        actors = [self.add_review_actor(), self.add_review_actor()]
        review = self.call_one("SELECT review_id FROM public.render_storage_upload_intents WHERE job_id=%s AND storage_path=%s",
                               (job_id, old_path))
        review_id = str(review["review_id"])
        def attempt(actor):
            connection = psycopg2.connect(DATABASE_URL)
            try:
                with connection.cursor() as cur:
                    cur.execute("SELECT public.resolve_render_storage_upload_review(%s,%s,0,%s,'acknowledge_preserve_evidence','preserve_evidence')",
                                (actor, review_id, str(uuid.uuid4())))
                    result = cur.fetchone()[0]
                connection.commit()
                return result
            except psycopg2.Error:
                connection.rollback()
                return None
            finally:
                connection.close()
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(attempt, actors))
        self.assertEqual(sum(result is not None for result in results), 1)
        with self.admin.cursor() as cur:
            cur.execute("SELECT count(*) FROM public.render_storage_upload_review_events WHERE review_id=%s", (review_id,))
            self.assertEqual(cur.fetchone()[0], 1)

    def test_render_review_events_are_append_only(self):
        job_id, old_path = self.create_manual_review("identical")
        actor = self.add_review_actor()
        review = self.call_one("SELECT review_id FROM public.render_storage_upload_intents WHERE job_id=%s AND storage_path=%s",
                               (job_id, old_path))
        self.resolve_review(actor, str(review["review_id"]))
        with self.admin.cursor() as cur:
            cur.execute("SELECT id FROM public.render_storage_upload_review_events WHERE review_id=%s", (str(review["review_id"]),))
            event_id = cur.fetchone()[0]
            with self.assertRaises(psycopg2.Error):
                cur.execute("UPDATE public.render_storage_upload_review_events SET reason_code='needs_second_review' WHERE id=%s", (event_id,))
            cur.execute("ROLLBACK")
            with self.assertRaises(psycopg2.Error):
                cur.execute("DELETE FROM public.render_storage_upload_review_events WHERE id=%s", (event_id,))

    def test_render_review_resolution_rejects_revoked_global_admin(self):
        job_id, old_path = self.create_manual_review("identical")
        actor = self.add_review_actor(revoked=True)
        review = self.call_one("SELECT review_id FROM public.render_storage_upload_intents WHERE job_id=%s AND storage_path=%s",
                               (job_id, old_path))
        with self.admin.cursor() as cur:
            with self.assertRaises(psycopg2.Error):
                cur.execute("SELECT public.resolve_render_storage_upload_review(%s,%s,0,%s,'acknowledge_preserve_evidence','preserve_evidence')",
                            (actor, str(review["review_id"]), str(uuid.uuid4())))


    def test_render_review_lease_fencing_and_optimistic_version_reject_stale_reviewer(self):
        job_id, old_path = self.create_manual_review("different")
        actor = self.add_review_actor()
        review = self.call_one("SELECT review_id FROM public.render_storage_upload_intents WHERE job_id=%s AND storage_path=%s",
                               (job_id, old_path))
        review_id = str(review["review_id"])
        with self.admin.cursor() as cur:
            cur.execute("UPDATE public.render_storage_upload_intents SET reconciliation_lease_token=%s,reconciliation_lease_expires_at=now()+interval '5 minutes' WHERE review_id=%s",
                        (str(uuid.uuid4()), review_id))
            with self.assertRaises(psycopg2.Error):
                cur.execute("SELECT public.resolve_render_storage_upload_review(%s,%s,0,%s,'acknowledge_preserve_evidence','preserve_evidence')",
                            (actor, review_id, str(uuid.uuid4())))
            cur.execute("ROLLBACK")
            cur.execute("UPDATE public.render_storage_upload_intents SET reconciliation_lease_expires_at=now()-interval '1 second' WHERE review_id=%s",
                        (review_id,))
        escalated = self.resolve_review(actor, review_id, decision="escalate", reason="needs_second_review")
        self.assertEqual(escalated["review_version"], 1)
        with self.admin.cursor() as cur:
            with self.assertRaises(psycopg2.Error):
                cur.execute("SELECT public.resolve_render_storage_upload_review(%s,%s,0,%s,'acknowledge_preserve_evidence','preserve_evidence')",
                            (actor, review_id, str(uuid.uuid4())))
            cur.execute("ROLLBACK")
        resolved = self.resolve_review(actor, review_id, expected_version=1)
        self.assertEqual(resolved["review_status"], "resolved")

    def test_render_review_never_lists_or_resolves_a_now_referenced_output_path(self):
        job_id, old_path = self.create_manual_review("identical")
        actor = self.add_review_actor()
        review = self.call_one("SELECT review_id FROM public.render_storage_upload_intents WHERE job_id=%s AND storage_path=%s",
                               (job_id, old_path))
        with self.admin.cursor() as cur:
            cur.execute("ALTER TABLE public.render_jobs DISABLE TRIGGER render_jobs_guard_execution_writes")
            cur.execute("UPDATE public.render_jobs SET generated_video_storage_path=%s WHERE id=%s", (old_path, job_id))
            cur.execute("ALTER TABLE public.render_jobs ENABLE TRIGGER render_jobs_guard_execution_writes")
            cur.execute("SELECT count(*) FROM public.list_render_storage_upload_reviews(%s,'open',10,NULL,NULL)", (actor,))
            self.assertEqual(cur.fetchone()[0], 0)
            with self.assertRaises(psycopg2.Error):
                cur.execute("SELECT public.resolve_render_storage_upload_review(%s,%s,0,%s,'acknowledge_preserve_evidence','preserve_evidence')",
                            (actor, str(review["review_id"]), str(uuid.uuid4())))
            cur.execute("ROLLBACK")


if __name__ == "__main__":
    unittest.main(verbosity=2)
