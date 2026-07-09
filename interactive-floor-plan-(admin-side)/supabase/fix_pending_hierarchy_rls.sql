-- Fix: pending companies could INSERT buildings/floors but not SELECT them back
-- (breaks .insert().select() during registration seed)
-- Run this in Supabase SQL Editor.

DROP POLICY IF EXISTS "buildings_select_own" ON public.buildings;
CREATE POLICY "buildings_select_own" ON public.buildings
  FOR SELECT USING (company_id = public.get_my_company_id());

DROP POLICY IF EXISTS "floors_select_own" ON public.floors;
CREATE POLICY "floors_select_own" ON public.floors
  FOR SELECT USING (company_id = public.get_my_company_id());
