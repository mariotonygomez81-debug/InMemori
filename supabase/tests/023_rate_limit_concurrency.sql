-- pgbench script for an explicitly disposable PostgreSQL database.
-- Run only after applying migration 023 to that disposable database.
BEGIN;
SET LOCAL ROLE service_role;
SELECT allowed
FROM public.consume_public_api_rate_limit(
  'inmemori-concurrency-test',
  'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
  600,
  25
);
COMMIT;
