-- ============================================================================
-- Auto-create company records for email signups
-- Run this after company_auth_migration.sql
-- ============================================================================

CREATE OR REPLACE FUNCTION public.handle_new_company_signup()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_company_id UUID;
  company_name_value TEXT;
  contact_name_value TEXT;
  phone_value TEXT;
BEGIN
  company_name_value := NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'company_name', '')), '');
  contact_name_value := NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'contact_name', '')), '');
  phone_value := trim(COALESCE(NEW.raw_user_meta_data->>'phone', ''));

  INSERT INTO public.companies (
    auth_user_id,
    company_name,
    email,
    contact_name,
    phone,
    status
  )
  VALUES (
    NEW.id,
    COALESCE(company_name_value, split_part(COALESCE(NEW.email, ''), '@', 1), 'New Company'),
    COALESCE(NEW.email, ''),
    COALESCE(contact_name_value, company_name_value, 'Primary Contact'),
    phone_value,
    'pending'
  )
  ON CONFLICT (auth_user_id) DO NOTHING
  RETURNING id INTO new_company_id;

  IF new_company_id IS NULL THEN
    SELECT id INTO new_company_id
    FROM public.companies
    WHERE auth_user_id = NEW.id
    LIMIT 1;
  END IF;

  IF new_company_id IS NOT NULL THEN
    INSERT INTO public.properties (company_id, name, address)
    VALUES (new_company_id, 'Main Property', '')
    ON CONFLICT (company_id) DO NOTHING;

    INSERT INTO public.buildings (company_id, property_id, name)
    SELECT
      new_company_id,
      p.id,
      'Building A'
    FROM public.properties p
    WHERE p.company_id = new_company_id
      AND NOT EXISTS (
        SELECT 1
        FROM public.buildings b
        WHERE b.property_id = p.id
      );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_create_company ON auth.users;
CREATE TRIGGER on_auth_user_created_create_company
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_company_signup();
