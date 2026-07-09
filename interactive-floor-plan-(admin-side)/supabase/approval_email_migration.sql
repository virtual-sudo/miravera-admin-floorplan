-- ============================================================================
-- Approval email notifications — run AFTER company_auth_migration.sql
-- ============================================================================

-- Auto-set approved_at when status changes to approved
CREATE OR REPLACE FUNCTION public.set_company_approved_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status = 'approved' AND (OLD.status IS DISTINCT FROM 'approved') THEN
    NEW.approved_at = now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS companies_set_approved_at ON public.companies;
CREATE TRIGGER companies_set_approved_at
  BEFORE UPDATE ON public.companies
  FOR EACH ROW
  EXECUTE FUNCTION public.set_company_approved_at();

-- Enable Realtime on companies (pending page live status updates)
ALTER PUBLICATION supabase_realtime ADD TABLE public.companies;
