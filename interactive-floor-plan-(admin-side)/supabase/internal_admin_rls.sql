-- ============================================================================
-- Internal Admin RLS — permissive anon policies for single-project internal use
-- Run AFTER residential_schema.sql on the NEW Supabase project only.
-- ============================================================================

-- Companies
DROP POLICY IF EXISTS "internal_companies_all" ON public.companies;
CREATE POLICY "internal_companies_all" ON public.companies
  FOR ALL TO anon, authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "companies_select_published" ON public.companies;
CREATE POLICY "companies_select_published" ON public.companies
  FOR SELECT TO anon
  USING (is_published = true AND status = 'approved');

-- Properties
DROP POLICY IF EXISTS "internal_properties_all" ON public.properties;
CREATE POLICY "internal_properties_all" ON public.properties
  FOR ALL TO anon, authenticated
  USING (company_id IS NOT NULL)
  WITH CHECK (company_id IS NOT NULL);

-- Buildings
DROP POLICY IF EXISTS "internal_buildings_all" ON public.buildings;
CREATE POLICY "internal_buildings_all" ON public.buildings
  FOR ALL TO anon, authenticated
  USING (company_id IS NOT NULL)
  WITH CHECK (company_id IS NOT NULL);

-- Floors
DROP POLICY IF EXISTS "internal_floors_all" ON public.floors;
CREATE POLICY "internal_floors_all" ON public.floors
  FOR ALL TO anon, authenticated
  USING (company_id IS NOT NULL)
  WITH CHECK (company_id IS NOT NULL);

DROP POLICY IF EXISTS "floors_select_published" ON public.floors;
CREATE POLICY "floors_select_published" ON public.floors
  FOR SELECT TO anon
  USING (public.is_published_company(company_id));

-- Bays
DROP POLICY IF EXISTS "internal_bays_all" ON public.bays;
CREATE POLICY "internal_bays_all" ON public.bays
  FOR ALL TO anon, authenticated
  USING (company_id IS NOT NULL)
  WITH CHECK (company_id IS NOT NULL);

DROP POLICY IF EXISTS "bays_select_published" ON public.bays;
CREATE POLICY "bays_select_published" ON public.bays
  FOR SELECT TO anon
  USING (public.is_published_company(company_id));

-- Commercial units
DROP POLICY IF EXISTS "internal_units_all" ON public.commercial_units;
CREATE POLICY "internal_units_all" ON public.commercial_units
  FOR ALL TO anon, authenticated
  USING (company_id IS NOT NULL)
  WITH CHECK (company_id IS NOT NULL);

DROP POLICY IF EXISTS "units_select_published" ON public.commercial_units;
CREATE POLICY "units_select_published" ON public.commercial_units
  FOR SELECT TO anon
  USING (public.is_published_company(company_id));

-- Storage: internal admin full access + public read for published companies
DROP POLICY IF EXISTS "floor_plans_internal_all" ON storage.objects;
CREATE POLICY "floor_plans_internal_all" ON storage.objects
  FOR ALL TO anon, authenticated
  USING (bucket_id = 'floor-plans')
  WITH CHECK (bucket_id = 'floor-plans');

DROP POLICY IF EXISTS "floor_plans_public_read" ON storage.objects;
CREATE POLICY "floor_plans_public_read" ON storage.objects
  FOR SELECT TO anon
  USING (
    bucket_id = 'floor-plans'
    AND public.is_published_company((storage.foldername(name))[1]::uuid)
  );
