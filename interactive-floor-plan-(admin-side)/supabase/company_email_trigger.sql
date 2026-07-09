-- ============================================================================
-- Automatic company email notifications (pending, approved, rejected)
-- Run AFTER company_auth_migration.sql and after deploying notify-company-status
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

CREATE OR REPLACE FUNCTION public.trigger_company_email_notification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  payload jsonb;
  request_id bigint;
BEGIN
  payload := jsonb_build_object(
    'type', TG_OP,
    'table', 'companies',
    'schema', 'public',
    'record', to_jsonb(NEW),
    'old_record', CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) ELSE NULL END
  );

  SELECT net.http_post(
    url := 'https://ecddxmoakjqfjlxpmkzn.supabase.co/functions/v1/notify-company-status',
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body := payload
  ) INTO request_id;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS companies_email_notification ON public.companies;
CREATE TRIGGER companies_email_notification
  AFTER INSERT OR UPDATE ON public.companies
  FOR EACH ROW
  EXECUTE FUNCTION public.trigger_company_email_notification();
