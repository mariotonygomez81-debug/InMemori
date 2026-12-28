import os
import unittest
import uuid

import psycopg2


class PublicCondolenceIdempotencyPostgresTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.db = psycopg2.connect(os.environ["DATABASE_URL"])
        cls.db.autocommit = True

    @classmethod
    def tearDownClass(cls):
        cls.db.close()

    def test_retry_returns_original_message_and_rejects_key_reuse(self):
        owner_id, memorial_id = str(uuid.uuid4()), str(uuid.uuid4())
        slug, key = "idempotency-" + uuid.uuid4().hex[:16], str(uuid.uuid4())
        with self.db.cursor() as cur:
            cur.execute("insert into auth.users(id,email,raw_user_meta_data) values (%s,%s,'{}')",
                        (owner_id, f"{owner_id}@idempotency.test"))
            cur.execute("""insert into public.memorials
              (id,user_id,slug,category,full_name,is_public,is_preview_draft,published_at)
              values (%s,%s,%s,'person','Idempotency test',true,false,now())""",
              (memorial_id, owner_id, slug))
            cur.execute("""insert into public.memorial_publications
              (memorial_id,owner_id,consent_version,show_condolences,condolences_consent_at)
              values (%s,%s,'inmemori-publication-v1',true,now())""", (memorial_id, owner_id))
            cur.execute("SET ROLE service_role")
            cur.execute("select set_config('request.jwt.claim.role','service_role',false)")
            args = (slug, "Familia", "Siempre te recordaremos.", True, key)
            cur.execute("select public.submit_public_condolence_secure(%s,%s,%s,%s,%s)", args)
            first = cur.fetchone()[0]
            cur.execute("select public.submit_public_condolence_secure(%s,%s,%s,%s,%s)", args)
            retry = cur.fetchone()[0]
            self.assertEqual(first["id"], retry["id"])
            self.assertFalse(first["duplicate"])
            self.assertTrue(retry["duplicate"])
            cur.execute("select count(*) from public.condolences where memorial_id=%s", (memorial_id,))
            self.assertEqual(cur.fetchone()[0], 1)
            cur.execute("""select count(*) from public.condolence_events
              where memorial_id=%s and event_type='submitted'""", (memorial_id,))
            self.assertEqual(cur.fetchone()[0], 1)
            with self.assertRaises(psycopg2.Error):
                cur.execute("select public.submit_public_condolence_secure(%s,%s,%s,%s,%s)",
                            (slug, "Familia", "Otro contenido.", True, key))
            cur.execute("RESET ROLE")
            cur.execute("select set_config('request.jwt.claim.role','',false)")
            cur.execute("delete from public.memorials where id=%s", (memorial_id,))
            cur.execute("delete from auth.users where id=%s", (owner_id,))


if __name__ == "__main__":
    unittest.main()
