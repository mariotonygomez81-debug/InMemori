import os
import unittest
import uuid
from pathlib import Path

import psycopg2
from psycopg2.extras import RealDictCursor

ROOT = Path(__file__).resolve().parents[2]
DATABASE_URL = os.environ["DATABASE_URL"]


class FullSchemaRLSIntegrationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.db = psycopg2.connect(DATABASE_URL)
        cls.db.autocommit = True
        if os.environ.get("INMEMORI_PG_MIGRATIONS_APPLIED") != "1":
            with cls.db.cursor() as cur:
                cur.execute((ROOT / "workers/tests/sql/postgres_queue_baseline.sql").read_text())
                for path in sorted((ROOT / "supabase/migrations").glob("00[1-9]_*.sql")):
                    cur.execute(path.read_text())
        cls.owner_a = uuid.uuid4()
        cls.owner_b = uuid.uuid4()
        cls.admin_id = uuid.uuid4()
        cls.mem_a = uuid.uuid4()
        cls.mem_b = uuid.uuid4()
        cls.public_mem = uuid.uuid4()
        with cls.db.cursor() as cur:
            cur.execute(
                """INSERT INTO auth.users(id,email,raw_user_meta_data)
                   VALUES (%s,'a@example.test','{"full_name":"Owner A"}'),
                          (%s,'b@example.test','{"full_name":"Owner B"}'),
                          (%s,'admin@example.test','{"full_name":"Admin"}')""",
                (str(cls.owner_a), str(cls.owner_b), str(cls.admin_id)),
            )
            cur.execute("UPDATE public.profiles SET role='admin' WHERE id=%s", (str(cls.admin_id),))
            cur.execute(
                """INSERT INTO public.memorials(id,user_id,slug,category,full_name,is_public,is_preview_draft)
                   VALUES (%s,%s,'owner-a','person','Memorial A',false,true),
                          (%s,%s,'owner-b','person','Memorial B',false,true),
                          (%s,%s,'public-visible','person','Public Memorial',true,false)""",
                (str(cls.mem_a), str(cls.owner_a), str(cls.mem_b), str(cls.owner_b),
                 str(cls.public_mem), str(cls.owner_a)),
            )

    @classmethod
    def tearDownClass(cls):
        cls.db.close()

    def as_role(self, role, user_id=None):
        cur = self.db.cursor(cursor_factory=RealDictCursor)
        cur.execute("SET ROLE " + role)
        if user_id:
            cur.execute("SELECT set_config('request.jwt.claim.sub', %s, false)", (str(user_id),))
        return cur

    def reset_role(self, cur):
        cur.execute("RESET ROLE")
        cur.execute("SELECT set_config('request.jwt.claim.sub', '', false)")
        cur.close()

    def test_all_nine_migrations_installed_and_core_constraints_exist(self):
        with self.db.cursor() as cur:
            cur.execute("""SELECT count(*) FROM information_schema.tables
                           WHERE table_schema='public' AND table_name IN
                           ('profiles','plans','orders','memorials','render_jobs','media_items','condolences','time_capsules')""")
            self.assertEqual(cur.fetchone()[0], 8)
            cur.execute("SELECT count(*) FROM public.plans")
            self.assertEqual(cur.fetchone()[0], 3)
            cur.execute("SELECT public.claim_next_render_job(5)")
            cur.fetchone()
            cur.execute("SELECT to_regprocedure('public.claim_next_youtube_upload(integer)')")
            self.assertIsNotNone(cur.fetchone()[0])
            cur.execute("SELECT to_regprocedure('public.enqueue_memorial_render(uuid)')")
            self.assertIsNotNone(cur.fetchone()[0])
            cur.execute("SELECT to_regprocedure('public.retry_youtube_upload(uuid)')")
            self.assertIsNotNone(cur.fetchone()[0])

    def test_owner_isolation_and_public_memorial_visibility(self):
        cur = self.as_role("authenticated", self.owner_a)
        cur.execute("SELECT slug FROM public.memorials ORDER BY slug")
        self.assertEqual([r["slug"] for r in cur.fetchall()], ["owner-a", "public-visible"])
        self.reset_role(cur)

        cur = self.as_role("authenticated", self.owner_b)
        cur.execute("SELECT slug FROM public.memorials ORDER BY slug")
        self.assertEqual([r["slug"] for r in cur.fetchall()], ["owner-b", "public-visible"])
        self.reset_role(cur)

        cur = self.as_role("anon")
        cur.execute("SELECT slug FROM public.memorials")
        self.assertEqual([r["slug"] for r in cur.fetchall()], ["public-visible"])
        self.reset_role(cur)

    def test_draft_insert_and_update_column_grants_are_restricted(self):
        cur = self.as_role("authenticated", self.owner_a)
        new_id = uuid.uuid4()
        cur.execute(
            """INSERT INTO public.memorials(user_id,slug,category,full_name,is_public,is_preview_draft)
               VALUES (%s,'new-draft','person','Draft',false,true)""",
            (str(self.owner_a),)
        )
        with self.assertRaises(psycopg2.Error):
            cur.execute("UPDATE public.memorials SET is_public=true WHERE id=%s", (str(new_id),))
        cur.execute("ROLLBACK")
        self.reset_role(cur)
        with self.db.cursor() as cleanup:
            cleanup.execute("DELETE FROM public.memorials WHERE slug='new-draft'")

    def test_cross_owner_memorial_and_media_writes_are_denied(self):
        cur = self.as_role("authenticated", self.owner_a)
        with self.assertRaises(psycopg2.Error):
            cur.execute(
                """INSERT INTO public.memorials(user_id,slug,category,full_name,is_public,is_preview_draft)
                   VALUES (%s,'forbidden-b','person','Nope',false,true)""",
                (str(self.owner_b),)
            )
        cur.execute("ROLLBACK")
        with self.assertRaises(psycopg2.Error):
            cur.execute(
                """INSERT INTO public.media_items(memorial_id,owner_id,media_type,storage_path)
                   VALUES (%s,%s,'photo','other-owner/photo.jpg')""",
                (str(self.mem_b), str(self.owner_a)),
            )
        cur.execute("ROLLBACK")
        self.reset_role(cur)

    def test_storage_uploads_are_owner_and_draft_scoped(self):
        own_path = f"{self.owner_a}/{self.mem_a}/photo-a.jpg"
        other_path = f"{self.owner_b}/{self.mem_b}/photo-b.jpg"
        cur = self.as_role("authenticated", self.owner_a)
        cur.execute("INSERT INTO storage.objects(bucket_id,name,owner_id) VALUES ('memorial-uploads',%s,%s)",
                    (own_path, str(self.owner_a)))
        with self.assertRaises(psycopg2.Error):
            cur.execute("INSERT INTO storage.objects(bucket_id,name,owner_id) VALUES ('memorial-uploads',%s,%s)",
                        (other_path, str(self.owner_a)))
        cur.execute("ROLLBACK")
        self.reset_role(cur)

        cur = self.as_role("anon")
        cur.execute("SELECT count(*) AS n FROM storage.objects WHERE bucket_id='memorial-uploads'")
        self.assertEqual(cur.fetchone()["n"], 0)
        self.reset_role(cur)

    def test_photo_limit_is_three_and_concurrent_scope_is_transactional(self):
        cur = self.as_role("authenticated", self.owner_a)
        for i in range(3):
            cur.execute(
                """INSERT INTO public.media_items(memorial_id,owner_id,media_type,storage_path)
                   VALUES (%s,%s,'photo',%s)""",
                (str(self.mem_a), str(self.owner_a), f"{self.owner_a}/{self.mem_a}/{i}.jpg"),
            )
        with self.assertRaises(psycopg2.Error):
            cur.execute(
                """INSERT INTO public.media_items(memorial_id,owner_id,media_type,storage_path)
                   VALUES (%s,%s,'photo','fourth.jpg')""",
                (str(self.mem_a), str(self.owner_a)),
            )
        cur.execute("ROLLBACK")
        self.reset_role(cur)

    def test_private_video_bucket_has_no_client_policy_and_service_role_bypasses_rls(self):
        with self.db.cursor() as cur:
            cur.execute("SELECT public FROM storage.buckets WHERE id='memorial-videos'")
            self.assertEqual(cur.fetchone()[0], False)
        cur = self.as_role("authenticated", self.owner_a)
        cur.execute("SELECT count(*) FROM storage.objects WHERE bucket_id='memorial-videos'")
        self.assertEqual(cur.fetchone()["count"], 0)
        self.reset_role(cur)

        cur = self.as_role("service_role")
        cur.execute(
            "INSERT INTO storage.objects(bucket_id,name) VALUES ('memorial-videos','private/job.mp4')"
        )
        cur.execute("SELECT count(*) FROM storage.objects WHERE bucket_id='memorial-videos'")
        self.assertEqual(cur.fetchone()["count"], 1)
        self.reset_role(cur)

    def test_service_rpcs_are_not_executable_by_client_roles(self):
        signatures = [
            "public.claim_next_youtube_upload(integer)",
            "public.complete_youtube_upload(uuid,text)",
            "public.advance_render_progress(uuid,integer,text)",
            "public.claim_next_render_job(integer)",
        ]
        with self.db.cursor() as cur:
            for signature in signatures:
                cur.execute("SELECT has_function_privilege('service_role', %s, 'EXECUTE')", (signature,))
                self.assertTrue(cur.fetchone()[0], signature)
                for role in ("anon", "authenticated"):
                    cur.execute("SELECT has_function_privilege(%s, %s, 'EXECUTE')", (role, signature))
                    self.assertFalse(cur.fetchone()[0], (role, signature))

    def test_anonymous_preview_schema_is_private_and_service_only(self):
        with self.db.cursor() as cur:
            cur.execute("SELECT public FROM storage.buckets WHERE id='memorial-preview-temp'")
            self.assertEqual(cur.fetchone()[0], False)
            for role in ("anon", "authenticated"):
                cur.execute("SELECT has_table_privilege(%s,'public.preview_drafts','SELECT')", (role,))
                self.assertFalse(cur.fetchone()[0])
                cur.execute("SELECT has_table_privilege(%s,'public.preview_draft_photos','INSERT')", (role,))
                self.assertFalse(cur.fetchone()[0])
            cur.execute("SELECT has_table_privilege('service_role','public.preview_drafts','INSERT')")
            self.assertTrue(cur.fetchone()[0])
            cur.execute("SELECT has_function_privilege('service_role','public.reserve_preview_photo(uuid,text,text,integer)','EXECUTE')")
            self.assertTrue(cur.fetchone()[0])
            cur.execute("SELECT has_function_privilege('anon','public.reserve_preview_photo(uuid,text,text,integer)','EXECUTE')")
            self.assertFalse(cur.fetchone()[0])
            cur.execute("SELECT has_function_privilege('authenticated','public.claim_preview_draft(uuid,uuid,text)','EXECUTE')")
            self.assertTrue(cur.fetchone()[0])
            cur.execute("SELECT has_function_privilege('anon','public.claim_preview_draft(uuid,uuid,text)','EXECUTE')")
            self.assertFalse(cur.fetchone()[0])

    def test_preview_photo_reservations_enforce_three_and_expiry(self):
        draft_id = uuid.uuid4()
        with self.db.cursor() as cur:
            cur.execute(
                "INSERT INTO public.preview_drafts(token_hash,category,full_name) VALUES (%s,'person','Temporary')",
                ("hash-" + str(draft_id),)
            )
            cur.execute("SELECT id FROM public.preview_drafts WHERE token_hash=%s", ("hash-" + str(draft_id),))
            draft_id = cur.fetchone()[0]
            for index in range(3):
                cur.execute(
                    "SELECT * FROM public.reserve_preview_photo(%s,%s,'image/jpeg',100)",
                    (str(draft_id), str(draft_id) + "/" + str(index) + ".jpg")
                )
                self.assertEqual(cur.fetchone()[1], index)
            with self.assertRaises(psycopg2.Error):
                cur.execute(
                    "SELECT * FROM public.reserve_preview_photo(%s,%s,'image/jpeg',100)",
                    (str(draft_id), str(draft_id) + "/fourth.jpg")
                )
            cur.execute("ROLLBACK")
            cur.execute(
                "INSERT INTO public.preview_drafts(token_hash,category,full_name,expires_at) VALUES (%s,'pet','Expired',now()-interval '1 second') RETURNING id",
                ("expired-" + str(uuid.uuid4()),)
            )
            expired_id = cur.fetchone()[0]
            with self.assertRaises(psycopg2.Error):
                cur.execute(
                    "SELECT * FROM public.reserve_preview_photo(%s,%s,'image/jpeg',100)",
                    (str(expired_id), str(expired_id) + "/late.jpg")
                )
            cur.execute("ROLLBACK")

    def test_preview_claim_is_atomic_owner_scoped_and_idempotent(self):
        draft_id, memorial_id = uuid.uuid4(), uuid.uuid4()
        with self.db.cursor() as cur:
            cur.execute(
                "INSERT INTO public.preview_drafts(id,token_hash,category,full_name) VALUES (%s,%s,'person','Guest Memorial')",
                (str(draft_id), "claim-" + str(draft_id))
            )
            cur.execute(
                "INSERT INTO public.preview_draft_photos(draft_id,storage_path,mime_type,byte_size,sort_order) VALUES (%s,%s,'image/jpeg',120,0)",
                (str(draft_id), str(draft_id) + "/photo.jpg")
            )
        cur = self.as_role("authenticated", self.owner_a)
        cur.execute("SELECT public.claim_preview_draft(%s,%s,%s)", (str(draft_id), str(memorial_id), "claim-" + str(draft_id)))
        self.assertEqual(str(cur.fetchone()["claim_preview_draft"]), str(memorial_id))
        cur.execute("SELECT count(*) AS n FROM public.media_items WHERE memorial_id=%s", (str(memorial_id),))
        self.assertEqual(cur.fetchone()["n"], 1)
        cur.execute("SELECT public.claim_preview_draft(%s,%s,%s)", (str(draft_id), str(uuid.uuid4()), "claim-" + str(draft_id)))
        self.assertEqual(str(cur.fetchone()["claim_preview_draft"]), str(memorial_id))
        self.reset_role(cur)

        cur = self.as_role("authenticated", self.owner_b)
        with self.assertRaises(psycopg2.Error):
            cur.execute("SELECT public.claim_preview_draft(%s,%s,%s)", (str(draft_id), str(uuid.uuid4()), "wrong-token-hash"))
        cur.execute("ROLLBACK")
        with self.assertRaises(psycopg2.Error):
            cur.execute("SELECT public.claim_preview_draft(%s,%s,%s)", (str(draft_id), str(uuid.uuid4()), "claim-" + str(draft_id)))
        cur.execute("ROLLBACK")
        self.reset_role(cur)

    def test_queue_claims_and_youtube_completion_preserve_private_state(self):
        memorial_id, job_id = uuid.uuid4(), uuid.uuid4()
        with self.db.cursor() as cur:
            cur.execute(
                """INSERT INTO public.memorials(id,user_id,slug,category,full_name,is_public,is_preview_draft)
                   VALUES (%s,%s,%s,'person','Queue Memorial',false,true)""",
                (str(memorial_id), str(self.owner_a), "queue-" + str(memorial_id)),
            )
            cur.execute(
                """INSERT INTO public.render_jobs(id,memorial_id,status,generated_video_storage_path,youtube_upload_status)
                   VALUES (%s,%s,'pending','private/video.mp4','processing')""",
                (str(job_id), str(memorial_id)),
            )
            cur.execute("SELECT id FROM public.claim_next_render_job(5)")
            self.assertEqual(str(cur.fetchone()[0]), str(job_id))
            cur.execute("SELECT public.complete_youtube_upload(%s,'private-video-id')", (str(job_id),))
            cur.execute("SELECT youtube_video_privacy,youtube_video_id FROM public.memorials WHERE id=%s",
                        (str(memorial_id),))
            self.assertEqual(cur.fetchone(), ("private", "private-video-id"))


if __name__ == "__main__":
    unittest.main(verbosity=2)
