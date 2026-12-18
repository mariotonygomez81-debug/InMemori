import os
import unittest
import uuid
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

import psycopg2

DATABASE_URL = os.environ["DATABASE_URL"]


class AdminYoutubeRetryPostgresTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.db = psycopg2.connect(DATABASE_URL)
        cls.db.autocommit = True
        cls.admin_id = uuid.uuid4()
        cls.non_admin_id = uuid.uuid4()
        cls.owner_id = uuid.uuid4()
        with cls.db.cursor() as cur:
            cur.execute(
                """INSERT INTO auth.users(id,email,raw_user_meta_data)
                   VALUES (%s,'youtube-admin@example.test','{}'),
                          (%s,'youtube-user@example.test','{}'),
                          (%s,'youtube-owner@example.test','{}')""",
                tuple(map(str, (cls.admin_id, cls.non_admin_id, cls.owner_id))),
            )
            cur.execute(
                """INSERT INTO public.admin_access_grants(user_id,access_level,scope,reason_code)
                   VALUES (%s,'admin','operations','youtube_test')""",
                (str(cls.admin_id),),
            )

    @classmethod
    def tearDownClass(cls):
        cls.db.close()

    def create_job(self, youtube_video_id=None, youtube_status="error", storage_path="memorial/job/claim.mp4"):
        memorial_id = uuid.uuid4()
        job_id = uuid.uuid4()
        with self.db.cursor() as cur:
            cur.execute(
                """INSERT INTO public.memorials(id,user_id,slug,category,full_name,is_public,is_preview_draft)
                   VALUES (%s,%s,%s,'person','YouTube test memorial',false,true)""",
                (str(memorial_id), str(self.owner_id), "youtube-" + memorial_id.hex[:12]),
            )
            cur.execute(
                """INSERT INTO public.render_jobs(
                     id,memorial_id,status,progress,current_step,generated_video_storage_path,
                     youtube_upload_status,youtube_video_id,youtube_video_url,
                     youtube_upload_attempts,youtube_upload_error,youtube_next_attempt_at
                   ) VALUES (%s,%s,'completed',85,'MP4 privado guardado',%s,%s,%s,
                     CASE WHEN %s IS NULL THEN NULL ELSE 'https://www.youtube.com/watch?v='||%s END,
                     10,'OAuth authorization expired',now())""",
                (
                    str(job_id), str(memorial_id), storage_path, youtube_status,
                    youtube_video_id, youtube_video_id, youtube_video_id,
                ),
            )
        return job_id

    def retry(self, job_id, actor_id=None):
        with self.db.cursor() as cur:
            cur.execute(
                "SELECT public.admin_retry_youtube_upload(%s,%s)",
                (str(actor_id or self.admin_id), str(job_id)),
            )
            return cur.fetchone()[0]

    def test_admin_retry_preserves_mp4_and_existing_video_id_and_audits(self):
        job_id = self.create_job(youtube_video_id="already-uploaded-id")
        result = self.retry(job_id)
        self.assertEqual(result["youtube_upload_status"], "retry")
        self.assertTrue(result["existing_video_id_preserved"])
        with self.db.cursor() as cur:
            cur.execute(
                """SELECT status,generated_video_storage_path,youtube_upload_status,
                          youtube_video_id,youtube_video_url,youtube_upload_attempts,
                          youtube_upload_error,youtube_next_attempt_at
                   FROM public.render_jobs WHERE id=%s""",
                (str(job_id),),
            )
            row = cur.fetchone()
            self.assertEqual(row[:5], (
                "completed", "memorial/job/claim.mp4", "retry",
                "already-uploaded-id", "https://www.youtube.com/watch?v=already-uploaded-id"
            ))
            self.assertEqual(row[5:], (0, None, None))
            cur.execute(
                """SELECT action,target_type,target_id,details->>'existing_video_id_preserved'
                   FROM public.admin_audit_events WHERE target_id=%s""",
                (str(job_id),),
            )
            audit = cur.fetchone()
            self.assertEqual(audit[:2], ("youtube.upload.retry_requested", "platform"))
            self.assertEqual(str(audit[2]), str(job_id))
            self.assertEqual(audit[3], "true")

    def test_rejects_non_admin_revoked_actor_and_non_error_or_missing_mp4(self):
        job_id = self.create_job()
        with self.assertRaises(psycopg2.Error):
            self.retry(job_id, self.non_admin_id)
        with self.db.cursor() as cur:
            cur.execute(
                "UPDATE public.admin_access_grants SET revoked_at=now() WHERE user_id=%s",
                (str(self.admin_id),),
            )
        with self.assertRaises(psycopg2.Error):
            self.retry(job_id)
        with self.db.cursor() as cur:
            cur.execute(
                """INSERT INTO public.admin_access_grants(user_id,access_level,scope,reason_code)
                   VALUES (%s,'admin','operations','youtube_test_restore')""",
                (str(self.admin_id),),
            )
        not_failed = self.create_job(youtube_status="processing")
        with self.assertRaises(psycopg2.Error):
            self.retry(not_failed)
        missing_mp4 = self.create_job(storage_path=None)
        with self.assertRaises(psycopg2.Error):
            self.retry(missing_mp4)

    def test_retry_requires_admin_rpc_and_cannot_be_called_by_authenticated_clients(self):
        with self.db.cursor() as cur:
            cur.execute(
                """SELECT has_function_privilege('authenticated',
                           'public.admin_retry_youtube_upload(uuid,uuid)','EXECUTE'),
                          has_function_privilege('anon',
                           'public.admin_retry_youtube_upload(uuid,uuid)','EXECUTE'),
                          has_function_privilege('service_role',
                           'public.admin_retry_youtube_upload(uuid,uuid)','EXECUTE')"""
            )
            self.assertEqual(cur.fetchone(), (False, False, True))

    def test_concurrent_admin_retries_only_requeue_once(self):
        job_id = self.create_job()
        barrier = Barrier(2)

        def attempt():
            connection = psycopg2.connect(DATABASE_URL)
            connection.autocommit = True
            try:
                barrier.wait(timeout=10)
                with connection.cursor() as cur:
                    cur.execute(
                        "SELECT public.admin_retry_youtube_upload(%s,%s)",
                        (str(self.admin_id), str(job_id)),
                    )
                    return "requeued"
            except psycopg2.Error:
                return "rejected"
            finally:
                connection.close()

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(lambda _: attempt(), range(2)))
        self.assertCountEqual(results, ["requeued", "rejected"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
