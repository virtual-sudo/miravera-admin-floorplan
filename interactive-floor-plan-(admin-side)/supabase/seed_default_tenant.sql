-- ============================================================================
-- Seed ONE default company for Miravera Residential (single-project mode)
-- Run AFTER residential_schema.sql and internal_admin_rls.sql
-- Copy the returned company_id into VITE_DEFAULT_COMPANY_ID in both .env files
-- ============================================================================

DO $$
DECLARE
  v_company_id UUID := gen_random_uuid();
  v_property_id UUID := gen_random_uuid();
  v_building_id UUID := gen_random_uuid();
BEGIN
  INSERT INTO public.companies (
    id, auth_user_id, company_name, email, contact_name, phone,
    status, viewer_slug, is_published, approved_at
  ) VALUES (
    v_company_id,
    NULL,
    'Miravera Residential',
    'internal@miravera.local',
    'Internal Admin',
    '',
    'approved',
    'miravera-residential',
    false,
    now()
  );

  INSERT INTO public.properties (id, company_id, name, address)
  VALUES (v_property_id, v_company_id, 'Miravera Estate', '');

  INSERT INTO public.buildings (id, company_id, property_id, name)
  VALUES (v_building_id, v_company_id, v_property_id, 'Phase 1');

  RAISE NOTICE '=== COPY THIS UUID TO VITE_DEFAULT_COMPANY_ID ===';
  RAISE NOTICE 'company_id: %', v_company_id;
  RAISE NOTICE 'viewer_slug: miravera-residential';
END $$;

-- Verify seed
SELECT id AS company_id, company_name, viewer_slug, status
FROM public.companies
WHERE company_name = 'Miravera Residential';
