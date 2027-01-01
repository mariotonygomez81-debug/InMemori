-- Hito 335: harden the execution environment of owner-scoped SECURITY DEFINER RPCs.
-- All application objects referenced by these functions are schema-qualified.
-- An empty search_path prevents object shadowing through writable schemas while
-- preserving the existing authenticated owner-scoped API contracts.

ALTER FUNCTION public.finalize_free_memorial_photo(uuid, uuid) SET search_path = '';
ALTER FUNCTION public.finalize_preview_claim_transfer(uuid, text, uuid, bigint) SET search_path = '';
ALTER FUNCTION public.get_current_admin_access() SET search_path = '';
ALTER FUNCTION public.is_admin() SET search_path = '';
ALTER FUNCTION public.release_free_memorial_photo(uuid, uuid) SET search_path = '';
ALTER FUNCTION public.reserve_free_memorial_photo(uuid, uuid, text, text, bigint) SET search_path = '';
ALTER FUNCTION public.retry_youtube_upload(uuid) SET search_path = '';

DO $hito335$
DECLARE
  missing_functions text;
BEGIN
  SELECT string_agg(expected.signature, ', ' ORDER BY expected.signature)
    INTO missing_functions
  FROM (VALUES
    ('public.finalize_free_memorial_photo(uuid,uuid)'),
    ('public.finalize_preview_claim_transfer(uuid,text,uuid,bigint)'),
    ('public.get_current_admin_access()'),
    ('public.is_admin()'),
    ('public.release_free_memorial_photo(uuid,uuid)'),
    ('public.reserve_free_memorial_photo(uuid,uuid,text,text,bigint)'),
    ('public.retry_youtube_upload(uuid)')
  ) AS expected(signature)
  WHERE NOT EXISTS (
    SELECT 1
    FROM pg_proc p
    CROSS JOIN LATERAL pg_options_to_table(p.proconfig) option
    WHERE p.oid = to_regprocedure(expected.signature)
      AND option.option_name = 'search_path'
      AND option.option_value = '""'
  );

  IF missing_functions IS NOT NULL THEN
    RAISE EXCEPTION 'HITO_335_SECURITY_DEFINER_SEARCH_PATH_ASSERTION_FAILED: %', missing_functions;
  END IF;
END
$hito335$;
