-- ============================================================================
-- Publish viewer + public read + floor-plans storage
-- Run AFTER company_auth_migration.sql
-- ============================================================================

-- 1. Publish fields on companies
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS viewer_slug TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS companies_viewer_slug_idx ON public.companies(viewer_slug)
  WHERE viewer_slug IS NOT NULL;

-- 2. Helper: is this company published and approved?
CREATE OR REPLACE FUNCTION public.is_published_company(cid UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.companies
    WHERE id = cid AND is_published = true AND status = 'approved'
  );
$$;

-- 3. Companies: allow approved owners to publish (update own row)
DROP POLICY IF EXISTS "companies_update_own_publish" ON public.companies;
CREATE POLICY "companies_update_own_publish" ON public.companies
  FOR UPDATE
  USING (auth_user_id = auth.uid() AND status = 'approved')
  WITH CHECK (auth_user_id = auth.uid() AND status = 'approved');

-- 4. Public anon read for published companies (viewer slug lookup)
DROP POLICY IF EXISTS "companies_select_published" ON public.companies;
CREATE POLICY "companies_select_published" ON public.companies
  FOR SELECT TO anon
  USING (is_published = true AND status = 'approved');

-- 5. Public anon read for floors / bays / units of published companies
DROP POLICY IF EXISTS "floors_select_published" ON public.floors;
CREATE POLICY "floors_select_published" ON public.floors
  FOR SELECT TO anon
  USING (public.is_published_company(company_id));

DROP POLICY IF EXISTS "bays_select_published" ON public.bays;
CREATE POLICY "bays_select_published" ON public.bays
  FOR SELECT TO anon
  USING (public.is_published_company(company_id));

DROP POLICY IF EXISTS "units_select_published" ON public.commercial_units;
CREATE POLICY "units_select_published" ON public.commercial_units
  FOR SELECT TO anon
  USING (public.is_published_company(company_id));

-- 6. Storage bucket for per-company floor plan images
INSERT INTO storage.buckets (id, name, public)
VALUES ('floor-plans', 'floor-plans', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- Authenticated: read own company floor images
DROP POLICY IF EXISTS "floor_plans_company_read" ON storage.objects;
CREATE POLICY "floor_plans_company_read" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'floor-plans'
    AND (storage.foldername(name))[1]::uuid = public.get_my_approved_company_id()
  );

-- Authenticated: upload/update/delete own company floor images
DROP POLICY IF EXISTS "floor_plans_company_insert" ON storage.objects;
CREATE POLICY "floor_plans_company_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'floor-plans'
    AND (storage.foldername(name))[1]::uuid = public.get_my_approved_company_id()
  );

DROP POLICY IF EXISTS "floor_plans_company_update" ON storage.objects;
CREATE POLICY "floor_plans_company_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'floor-plans'
    AND (storage.foldername(name))[1]::uuid = public.get_my_approved_company_id()
  );

DROP POLICY IF EXISTS "floor_plans_company_delete" ON storage.objects;
CREATE POLICY "floor_plans_company_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'floor-plans'
    AND (storage.foldername(name))[1]::uuid = public.get_my_approved_company_id()
  );

-- Anon: read floor images for published companies (public viewer)
DROP POLICY IF EXISTS "floor_plans_public_read" ON storage.objects;
CREATE POLICY "floor_plans_public_read" ON storage.objects
  FOR SELECT TO anon
  USING (
    bucket_id = 'floor-plans'
    AND public.is_published_company((storage.foldername(name))[1]::uuid)
  );

-- 7. Realtime on floors (viewer live floor image updates)
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.floors;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
