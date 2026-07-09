import { supabase } from './supabase';
import { Bay, Unit } from '../types';
import { parseUnitFromSupabase, transformUnitForSupabase } from './unitSerialization';
import { parseBayFromSupabase } from './supabaseSyncCache';

export interface CommercialBay extends Bay {}

export async function fetchBaysFromSupabase(companyId: string): Promise<Bay[]> {
  try {
    console.log('🔄 Fetching bays from Supabase...');

    const { data, error, status } = await supabase
      .from('bays')
      .select('*')
      .eq('company_id', companyId);

    if (error) {
      if (status === 406) {
        console.warn('⚠️ Bays table does not exist yet. Create it in Supabase.');
      } else {
        console.error('❌ Error fetching bays:', error.message);
      }
      return [];
    }

    const baysData = (data || []).map(bay => parseBayFromSupabase(bay));
    console.log(`✅ Fetched ${baysData.length} bays`);
    return baysData;
  } catch (error) {
    console.error('🚨 Exception fetching bays:', error);
    return [];
  }
}

export async function fetchUnitsFromSupabase(companyId: string): Promise<Unit[]> {
  try {
    console.log('🔄 Fetching units from Supabase...');

    const { data, error, status } = await supabase
      .from('commercial_units')
      .select('*')
      .eq('company_id', companyId);

    if (error) {
      if (status === 406) {
        console.warn('⚠️ commercial_units table does not exist yet. Create it in Supabase.');
      } else {
        console.error('❌ Error fetching units:', error.message);
      }
      return [];
    }

    const unitsData = (data || []).map((unit: Record<string, unknown>) => parseUnitFromSupabase(unit));
    console.log(`✅ Fetched ${unitsData.length} units`);
    return unitsData;
  } catch (error) {
    console.error('🚨 Exception fetching units:', error);
    return [];
  }
}

export async function deleteBaysFromSupabase(ids: string[], companyId: string): Promise<boolean> {
  if (!ids.length) return true;
  const { error } = await supabase.from('bays').delete().in('id', ids).eq('company_id', companyId);
  if (error) {
    console.error('❌ Error deleting bays:', error.message);
    return false;
  }
  return true;
}

export async function deleteUnitsFromSupabase(ids: string[], companyId: string): Promise<boolean> {
  if (!ids.length) return true;
  const { error } = await supabase.from('commercial_units').delete().in('id', ids).eq('company_id', companyId);
  if (error) {
    console.error('❌ Error deleting units:', error.message);
    return false;
  }
  return true;
}

export async function saveBaysToSupabase(bays: CommercialBay[], companyId: string): Promise<boolean> {
  if (!bays || bays.length === 0) {
    console.log('⊘ Skipping empty bay save');
    return true;
  }

  try {
    console.log(`💾 Saving ${bays.length} bays to Supabase...`);

    const rows = bays.map(bay => ({
      ...bay,
      company_id: companyId,
      floor_id: bay.floorId ?? bay.floor ?? null,
      areasqm: bay.areaSqM,
    }));

    const { error } = await supabase.from('bays').upsert(rows, { onConflict: 'id' });

    if (error) {
      console.error('❌ Error saving bays:', error.message);
      return false;
    }

    console.log(`✅ Saved ${bays.length} bays successfully`);
    return true;
  } catch (error) {
    console.error('🚨 Exception saving bays:', error);
    return false;
  }
}

export async function saveUnitsToSupabase(units: Unit[], companyId: string): Promise<boolean> {
  if (!units || units.length === 0) {
    console.log('⊘ Skipping empty units save');
    return true;
  }

  try {
    console.log(`💾 Saving ${units.length} units to Supabase...`);

    const { error } = await supabase
      .from('commercial_units')
      .upsert(
        units.map(u => transformUnitForSupabase(u, companyId)).filter(Boolean) as ReturnType<typeof transformUnitForSupabase>[],
        { onConflict: 'id' }
      );

    if (error) {
      console.error('❌ Error saving units:', error.message);
      return false;
    }

    console.log(`✅ Saved ${units.length} units successfully`);
    return true;
  } catch (error) {
    console.error('🚨 Exception saving units:', error);
    return false;
  }
}
