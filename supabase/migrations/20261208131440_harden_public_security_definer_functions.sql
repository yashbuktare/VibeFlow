-- Harden SECURITY DEFINER functions in the exposed public schema.
-- Keep the function search path explicit and prevent direct client execution.
ALTER FUNCTION public.check_rate_limit(text, integer, integer)
  SET search_path = pg_catalog, public, pg_temp;

ALTER FUNCTION public.handle_new_user()
  SET search_path = pg_catalog, public, pg_temp;

REVOKE ALL ON FUNCTION public.check_rate_limit(text, integer, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_rate_limit(text, integer, integer)
  TO service_role;

REVOKE ALL ON FUNCTION public.handle_new_user()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.handle_new_user()
  TO service_role;
