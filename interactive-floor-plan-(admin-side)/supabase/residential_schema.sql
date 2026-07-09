-- ============================================================================
-- Miravera Residential Floorplan — Full Schema (new Supabase project)
-- Run this FIRST in a brand-new Supabase project's SQL Editor.
-- Then run internal_admin_rls.sql and seed_default_tenant.sql
-- ============================================================================

-- 1. Companies (multi-tenant root; auth_user_id nullable for internal admin)
CREATE TABLE IF NOT EXISTS public.companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  company_name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT 'internal@miravera.local',
  contact_name TEXT NOT NULL DEFAULT 'Internal Admin',
  phone TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('pending', 'approved', 'rejected')),
  viewer_slug TEXT UNIQUE,
  is_published BOOLEAN NOT NULL DEFAULT false,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  approved_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS companies_viewer_slug_idx ON public.companies(viewer_slug)
  WHERE viewer_slug IS NOT NULL;

-- 2. Properties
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

-- 4. Floors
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

-- 5. Bays (floorplan polygons)
CREATE TABLE IF NOT EXISTS public.bays (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  block_number TEXT,
  lot_number TEXT,
  x NUMERIC NOT NULL,
  y NUMERIC NOT NULL,
  w NUMERIC NOT NULL,
  h NUMERIC NOT NULL,
  status TEXT NOT NULL DEFAULT 'available',
  areasqm INTEGER NOT NULL DEFAULT 0,
  floor TEXT,
  points TEXT,
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  floor_id TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS bays_company_floor_idx ON public.bays(company_id, floor_id);
CREATE INDEX IF NOT EXISTS bays_status_idx ON public.bays(status);
CREATE INDEX IF NOT EXISTS bays_floor_idx ON public.bays(floor);

-- 6. Commercial units (lot metadata)
CREATE TABLE IF NOT EXISTS public.commercial_units (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  block_number TEXT,
  lot_number TEXT,
  type TEXT NOT NULL DEFAULT 'south_view',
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
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  floor_id TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS units_company_id_idx ON public.commercial_units(company_id);
CREATE INDEX IF NOT EXISTS units_status_idx ON public.commercial_units(status);
CREATE INDEX IF NOT EXISTS units_type_idx ON public.commercial_units(type);

-- Realtime
ALTER TABLE public.bays REPLICA IDENTITY FULL;
ALTER TABLE public.commercial_units REPLICA IDENTITY FULL;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.bays;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.commercial_units;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.floors;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Viewer helper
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

-- Storage bucket for floor plan images
INSERT INTO storage.buckets (id, name, public)
VALUES ('floor-plans', 'floor-plans', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- Enable RLS (policies applied in internal_admin_rls.sql)
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.properties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.buildings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.floors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commercial_units ENABLE ROW LEVEL SECURITY;
