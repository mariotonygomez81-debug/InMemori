import os
import unittest
import uuid

import psycopg2

DATABASE_URL = os.environ["DATABASE_URL"]


class TimeCapsuleAtomicMutationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.db = psycopg2.connect(DATABASE_URL)
        cls.db.autocommit = True

    @classmethod
    def tearDownClass(cls):
        cls.db.close()

    def create_capsule(self):
        owner_id, memorial_id, capsule_id = (str(uuid.uuid4()) for _ in range(3))
        with self.db.cursor() as cur:
            cur.execute(
                "insert into auth.users(id,email,raw_user_meta_data) values (%s,%s,'{}')",
                (owner_id, f"{owner_id}@capsule-atomic.test"),
            )
            cur.execute(
                """insert into public.memorials(id,user_id,slug,category,full_name)
                   values (%s,%s,%s,'person','Atomic capsule test')""",
                (memorial_id, owner_id, "capsule-" + memorial_id[:12]),
            )
            cur.execute("set role service_role")
            cur.execute("select set_config('request.jwt.claim.role','service_role',false)")
            cur.execute(
                """insert into public.time_capsules
                   (id,memorial_id,owner_id,title,message,unlock_date)
                   values (%s,%s,%s,'Original','Original message',now()+interval '2 days')""",
                (capsule_id, memorial_id, owner_id),
            )
            cur.execute("reset role")
            cur.execute("select set_config('request.jwt.claim.role','',false)")
        return owner_id, memorial_id, capsule_id

    def as_service(self, cursor):
        cursor.execute("set role service_role")
        cursor.execute("select set_config('request.jwt.claim.role','service_role',false)")

    def test_update_and_audit_commit_together_and_rollback_together(self):
        owner, memorial, capsule = self.create_capsule()
        with self.db.cursor() as cur:
            self.as_service(cur)
            cur.execute(
                """select public.update_time_capsule_secure(%s,%s,%s,%s,%s,%s)""",
                (capsule, memorial, owner, "Updated", "Updated message", None),
            )
            self.assertEqual(cur.fetchone()[0]["title"], "Updated")
            cur.execute(
                "select count(*) from public.time_capsule_events where capsule_id=%s and event_type='updated'",
                (capsule,),
            )
            self.assertEqual(cur.fetchone()[0], 1)
            cur.execute("reset role")
            cur.execute("select set_config('request.jwt.claim.role','',false)")
            cur.execute("""create or replace function public.fail_capsule_update_audit()
                           returns trigger language plpgsql as $$
                           begin if new.event_type='updated' then raise exception 'TEST_AUDIT_FAILURE'; end if;
                           return new; end $$""")
            cur.execute("""create trigger fail_capsule_update_audit before insert on public.time_capsule_events
                           for each row execute function public.fail_capsule_update_audit()""")
            self.as_service(cur)
            with self.assertRaises(psycopg2.Error):
                cur.execute(
                    "select public.update_time_capsule_secure(%s,%s,%s,%s,null,null)",
                    (capsule, memorial, owner, "Must roll back"),
                )
            cur.execute("reset role")
            cur.execute("select set_config('request.jwt.claim.role','',false)")
            cur.execute("drop trigger fail_capsule_update_audit on public.time_capsule_events")
            cur.execute("drop function public.fail_capsule_update_audit()")
            cur.execute("select title from public.time_capsules where id=%s", (capsule,))
            self.assertEqual(cur.fetchone()[0], "Updated")
            cur.execute(
                "select count(*) from public.time_capsule_events where capsule_id=%s and event_type='updated'",
                (capsule,),
            )
            self.assertEqual(cur.fetchone()[0], 1)

    def test_delete_and_audit_commit_together_and_rollback_together(self):
        owner, memorial, capsule = self.create_capsule()
        with self.db.cursor() as cur:
            cur.execute("""create or replace function public.fail_capsule_delete_audit()
                           returns trigger language plpgsql as $$
                           begin if new.event_type='deleted' then raise exception 'TEST_AUDIT_FAILURE'; end if;
                           return new; end $$""")
            cur.execute("""create trigger fail_capsule_delete_audit before insert on public.time_capsule_events
                           for each row execute function public.fail_capsule_delete_audit()""")
            self.as_service(cur)
            with self.assertRaises(psycopg2.Error):
                cur.execute("select public.delete_time_capsule_secure(%s,%s,%s)", (capsule, memorial, owner))
            cur.execute("reset role")
            cur.execute("select set_config('request.jwt.claim.role','',false)")
            cur.execute("drop trigger fail_capsule_delete_audit on public.time_capsule_events")
            cur.execute("drop function public.fail_capsule_delete_audit()")
            cur.execute("select count(*) from public.time_capsules where id=%s", (capsule,))
            self.assertEqual(cur.fetchone()[0], 1)
            self.as_service(cur)
            cur.execute("select public.delete_time_capsule_secure(%s,%s,%s)", (capsule, memorial, owner))
            self.assertTrue(cur.fetchone()[0]["deleted"])
            cur.execute("reset role")
            cur.execute("select set_config('request.jwt.claim.role','',false)")
            cur.execute("select count(*) from public.time_capsules where id=%s", (capsule,))
            self.assertEqual(cur.fetchone()[0], 0)
            cur.execute(
                """select count(*) from public.time_capsule_events
                   where memorial_id=%s and event_type='deleted' and capsule_id is null""",
                (memorial,),
            )
            self.assertEqual(cur.fetchone()[0], 1)


if __name__ == "__main__":
    unittest.main(verbosity=2)
