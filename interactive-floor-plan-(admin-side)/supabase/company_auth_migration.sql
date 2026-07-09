-- ============================================================================
-- VSPH Admin Portal — Company Auth + Multi-Tenant Schema
-- Run this file in Supabase SQL Editor (NOT the .ts file)
-- ============================================================================

-- 1. Companies (tenant root + approval status)
CREATE TABLE IF NOT EXISTS public.companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  contact_name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  approved_at TIMESTAMPTZ
);

-- 2. Properties (one per company)
CREATE TABLE IF NOT EXISTS public.properties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL UNIQUE REFERENCES public.companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'Main Property',
  address TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 3. Buildings
CREATE TABLE IF NOT EXISTS public.buildings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'Building A',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS buildings_company_id_idx ON public.buildings(company_id);
CREATE INDEX IF NOT EXISTS buildings_property_id_idx ON public.buildings(property_id);

-- 4. Floors (replaces in-memory DEFAULT_FLOORS per company)
CREATE TABLE IF NOT EXISTS public.floors (
  id TEXT NOT NULL,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  building_id UUID NOT NULL REFERENCES public.buildings(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  image_url TEXT NOT NULL,
  width INTEGER NOT NULL DEFAULT 1000,
  height INTEGER NOT NULL DEFAULT 1250,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY (building_id, id)
);

CREATE INDEX IF NOT EXISTS floors_company_id_idx ON public.floors(company_id);

-- 5. Bays (floorplan polygons) — create or migrate
CREATE TABLE IF NOT EXISTS public.bays (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  x NUMERIC NOT NULL,
  y NUMERIC NOT NULL,
  w NUMERIC NOT NULL,
  h NUMERIC NOT NULL,
  status TEXT NOT NULL DEFAULT 'available',
  areasqm INTEGER NOT NULL DEFAULT 0,
  floor TEXT,
  points TEXT,
  company_id UUID,
  floor_id TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.bays ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE;
ALTER TABLE public.bays ADD COLUMN IF NOT EXISTS floor_id TEXT;

CREATE INDEX IF NOT EXISTS bays_company_floor_idx ON public.bays(company_id, floor_id);
CREATE INDEX IF NOT EXISTS bays_status_idx ON public.bays(status);
CREATE INDEX IF NOT EXISTS bays_floor_idx ON public.bays(floor);

-- 6. Commercial units — create or migrate
CREATE TABLE IF NOT EXISTS public.commercial_units (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'available',
  area NUMERIC NOT NULL DEFAULT 0,
  pricepersqm NUMERIC NOT NULL DEFAULT 0,
  ceilingheight NUMERIC,
  powercapacity TEXT,
  watersupply BOOLEAN,
  gassupply BOOLEAN,
  description TEXT,
  tenantname TEXT,
  leasestart TEXT,
  leaseend TEXT,
  points TEXT,
  center TEXT,
  history TEXT,
  company_id UUID,
  floor_id TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.commercial_units ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE;
ALTER TABLE public.commercial_units ADD COLUMN IF NOT EXISTS floor_id TEXT;

CREATE INDEX IF NOT EXISTS units_company_id_idx ON public.commercial_units(company_id);
CREATE INDEX IF NOT EXISTS units_status_idx ON public.commercial_units(status);
CREATE INDEX IF NOT EXISTS units_type_idx ON public.commercial_units(type);

-- Enable Realtime for real-time sync
ALTER TABLE public.bays REPLICA IDENTITY FULL;
ALTER TABLE public.commercial_units REPLICA IDENTITY FULL;

-- 7. RLS helpers
CREATE OR REPLACE FUNCTION public.get_my_approved_company_id()
RETURNS UUID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT id FROM public.companies
  WHERE auth_user_id = auth.uid()
    AND status = 'approved'
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_my_company_id()
RETURNS UUID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT id FROM public.companies
  WHERE auth_user_id = auth.uid()
  LIMIT 1;
$$;

-- 8. Row Level Security policies
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.properties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.buildings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.floors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commercial_units ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "companies_select_own" ON public.companies;
CREATE POLICY "companies_select_own" ON public.companies
  FOR SELECT USING (auth_user_id = auth.uid());

DROP POLICY IF EXISTS "companies_insert_pending" ON public.companies;
CREATE POLICY "companies_insert_pending" ON public.companies
  FOR INSERT WITH CHECK (auth_user_id = auth.uid() AND status = 'pending');

DROP POLICY IF EXISTS "properties_select_own" ON public.properties;
CREATE POLICY "properties_select_own" ON public.properties
  FOR SELECT USING (company_id = public.get_my_company_id());

DROP POLICY IF EXISTS "properties_insert_own" ON public.properties;
CREATE POLICY "properties_insert_own" ON public.properties
  FOR INSERT WITH CHECK (company_id = public.get_my_company_id());

DROP POLICY IF EXISTS "properties_update_approved" ON public.properties;
CREATE POLICY "properties_update_approved" ON public.properties
  FOR UPDATE USING (company_id = public.get_my_approved_company_id());

DROP POLICY IF EXISTS "buildings_select_approved" ON public.buildings;
CREATE POLICY "buildings_select_approved" ON public.buildings
  FOR SELECT USING (company_id = public.get_my_approved_company_id());

DROP POLICY IF EXISTS "buildings_select_own" ON public.buildings;
CREATE POLICY "buildings_select_own" ON public.buildings
  FOR SELECT USING (company_id = public.get_my_company_id());

DROP POLICY IF EXISTS "buildings_insert_own" ON public.buildings;
CREATE POLICY "buildings_insert_own" ON public.buildings
  FOR INSERT WITH CHECK (company_id = public.get_my_company_id());

DROP POLICY IF EXISTS "floors_select_approved" ON public.floors;
CREATE POLICY "floors_select_approved" ON public.floors
  FOR SELECT USING (company_id = public.get_my_approved_company_id());

DROP POLICY IF EXISTS "floors_select_own" ON public.floors;
CREATE POLICY "floors_select_own" ON public.floors
  FOR SELECT USING (company_id = public.get_my_company_id());

DROP POLICY IF EXISTS "floors_insert_own" ON public.floors;
CREATE POLICY "floors_insert_own" ON public.floors
  FOR INSERT WITH CHECK (company_id = public.get_my_company_id());

DROP POLICY IF EXISTS "floors_update_approved" ON public.floors;
CREATE POLICY "floors_update_approved" ON public.floors
  FOR UPDATE USING (company_id = public.get_my_approved_company_id());

DROP POLICY IF EXISTS "floors_delete_approved" ON public.floors;
CREATE POLICY "floors_delete_approved" ON public.floors
  FOR DELETE USING (company_id = public.get_my_approved_company_id());

DROP POLICY IF EXISTS "bays_select_approved" ON public.bays;
CREATE POLICY "bays_select_approved" ON public.bays
  FOR SELECT USING (company_id = public.get_my_approved_company_id());

DROP POLICY IF EXISTS "bays_insert_approved" ON public.bays;
CREATE POLICY "bays_insert_approved" ON public.bays
  FOR INSERT WITH CHECK (company_id = public.get_my_approved_company_id());

DROP POLICY IF EXISTS "bays_update_approved" ON public.bays;
CREATE POLICY "bays_update_approved" ON public.bays
  FOR UPDATE USING (company_id = public.get_my_approved_company_id());

DROP POLICY IF EXISTS "bays_delete_approved" ON public.bays;
CREATE POLICY "bays_delete_approved" ON public.bays
  FOR DELETE USING (company_id = public.get_my_approved_company_id());

DROP POLICY IF EXISTS "units_select_approved" ON public.commercial_units;
CREATE POLICY "units_select_approved" ON public.commercial_units
  FOR SELECT USING (company_id = public.get_my_approved_company_id());

DROP POLICY IF EXISTS "units_insert_approved" ON public.commercial_units;
CREATE POLICY "units_insert_approved" ON public.commercial_units
  FOR INSERT WITH CHECK (company_id = public.get_my_approved_company_id());

DROP POLICY IF EXISTS "units_update_approved" ON public.commercial_units;
CREATE POLICY "units_update_approved" ON public.commercial_units
  FOR UPDATE USING (company_id = public.get_my_approved_company_id());

DROP POLICY IF EXISTS "units_delete_approved" ON public.commercial_units;
CREATE POLICY "units_delete_approved" ON public.commercial_units
  FOR DELETE USING (company_id = public.get_my_approved_company_id());

-- MANUAL APPROVAL (VSPH): Table Editor → companies → status = 'approved', approved_at = now()
