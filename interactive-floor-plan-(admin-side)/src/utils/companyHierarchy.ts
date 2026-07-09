import { supabase } from './supabase';
import { Building, FloorRecord, Property, Company } from '../types';
import { FloorConfig } from '../constants/floorPlans';

export interface CompanyHierarchy {
  property: Property;
  building: Building;
  floors: FloorRecord[];
}

export const LEGACY_SEED_FLOOR_IDS = new Set(['ground', '2nd']);

export function filterFloorsForEditor(floors: FloorConfig[]): FloorConfig[] {
  const hasCustom = floors.some((f) => f.id.startsWith('floor-'));
  if (!hasCustom) return floors;
  return floors.filter((f) => !LEGACY_SEED_FLOOR_IDS.has(f.id));
}

export function floorRecordToConfig(floor: FloorRecord): FloorConfig {
  return {
    id: floor.id,
    name: floor.name,
    image: floor.image_url,
    width: floor.width,
    height: floor.height,
    isCustom: true,
  };
}

export async function seedCompanyHierarchy(companyId: string): Promise<void> {
  const { data: existingProperty, error: propertyLookupError } = await supabase
    .from('properties')
    .select('id')
    .eq('company_id', companyId)
    .maybeSingle();

  if (propertyLookupError) throw propertyLookupError;

  let propertyId = existingProperty?.id as string | undefined;

  if (!propertyId) {
    propertyId = crypto.randomUUID();
    const { error: propertyError } = await supabase.from('properties').insert({
      id: propertyId,
      company_id: companyId,
      name: 'Main Property',
      address: '',
    });

    if (propertyError) throw propertyError;
  }

  const { data: existingBuilding, error: buildingLookupError } = await supabase
    .from('buildings')
    .select('id')
    .eq('property_id', propertyId)
    .maybeSingle();

  if (buildingLookupError) throw buildingLookupError;

  let buildingId = existingBuilding?.id as string | undefined;

  if (!buildingId) {
    buildingId = crypto.randomUUID();
    const { error: buildingError } = await supabase.from('buildings').insert({
      id: buildingId,
      company_id: companyId,
      property_id: propertyId,
      name: 'Building A',
    });

    if (buildingError) throw buildingError;
  }
}

/** Ensures property + building exist so blueprint images can be stored on save. */
export async function getOrCreateBuildingId(companyId: string): Promise<string> {
  const hierarchy = await fetchCompanyHierarchy(companyId);
  if (hierarchy?.building?.id) return hierarchy.building.id;

  await seedCompanyHierarchy(companyId);

  const refreshed = await fetchCompanyHierarchy(companyId);
  if (!refreshed?.building?.id) {
    throw new Error('Could not create building record for blueprint storage');
  }

  return refreshed.building.id;
}

export async function fetchCompanyHierarchy(companyId: string): Promise<CompanyHierarchy | null> {
  const { data: property, error: propertyError } = await supabase
    .from('properties')
    .select('*')
    .eq('company_id', companyId)
    .maybeSingle();

  if (propertyError) throw propertyError;
  if (!property) return null;

  const { data: building, error: buildingError } = await supabase
    .from('buildings')
    .select('*')
    .eq('property_id', property.id)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (buildingError) throw buildingError;
  if (!building) return null;

  const { data: floors, error: floorsError } = await supabase
    .from('floors')
    .select('*')
    .eq('building_id', building.id)
    .order('sort_order', { ascending: true });

  if (floorsError) throw floorsError;

  return {
    property: property as Property,
    building: building as Building,
    floors: (floors ?? []) as FloorRecord[],
  };
}

export async function fetchCompanyById(companyId: string): Promise<Company | null> {
  const { data, error } = await supabase
    .from('companies')
    .select('*')
    .eq('id', companyId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  return {
    id: data.id,
    auth_user_id: data.auth_user_id ?? '',
    company_name: data.company_name,
    email: data.email,
    contact_name: data.contact_name,
    phone: data.phone ?? '',
    status: data.status,
    created_at: data.created_at,
    updated_at: data.updated_at,
    approved_at: data.approved_at,
    viewer_slug: data.viewer_slug,
    is_published: data.is_published,
    published_at: data.published_at,
  };
}
