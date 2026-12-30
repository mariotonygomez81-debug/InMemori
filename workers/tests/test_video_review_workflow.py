"""Recorrido de revisión del MP4 sobre PostgreSQL desechable."""
import os
import unittest
import uuid

import psycopg2
from workers.tests import test_postgres_queue_integration as queue_tests


@unittest.skipUnless(os.environ.get("INMEMORI_PG_MIGRATIONS_APPLIED") == "1", "Requiere migraciones de prueba")
class VideoReviewWorkflowTests(unittest.TestCase):
    def test_completed_video_waits_until_owner_approves(self):
        connection = psycopg2.connect(os.environ["DATABASE_URL"])
        try:
            fixture = queue_tests.PostgreSQLQueueContractTests()
            fixture.admin = connection
            memorial_id, job_id = fixture.add_job(youtube_status="not_required", storage_path=None)
            with connection.cursor() as cursor:
                cursor.execute("SELECT id,render_claim_token FROM public.claim_next_render_job(5)")
                claimed_id, token = cursor.fetchone()
                self.assertEqual(str(claimed_id), job_id)
            path = fixture.prepare_verified_upload(job_id, token, memorial_id)
            with connection.cursor() as cursor:
                cursor.execute("SELECT public.complete_render_job(%s,%s,%s)", (job_id, token, path))
                cursor.execute("SELECT status,youtube_upload_status FROM public.render_jobs WHERE id=%s", (job_id,))
                self.assertEqual(cursor.fetchone(), ("completed", "not_required"))
                cursor.execute("SELECT user_id FROM public.memorials WHERE id=%s", (memorial_id,))
                owner = cursor.fetchone()[0]
                cursor.execute("SELECT set_config('request.jwt.claim.sub',%s,true)", (str(owner),))
                cursor.execute("SELECT (public.retry_youtube_upload(%s)).youtube_upload_status", (job_id,))
                self.assertEqual(cursor.fetchone()[0], "pending")
        finally:
            connection.rollback()
            connection.close()


if __name__ == "__main__":
    unittest.main()
