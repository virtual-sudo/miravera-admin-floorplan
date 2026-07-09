import { supabase } from './supabase';
import { FloorConfig } from '../constants/floorPlans';
import { deleteFloorImage, uploadFloorImage } from './floorStorage';

export async function fetchFloorIdsForBuilding(buildingId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('floors')
    .select('id')
    .eq('building_id', buildingId);

  if (error) throw error;
  return (data ?? []).map((row) => row.id as string);
}

export async function saveFloorsForCompany(
  floors: FloorConfig[],
  companyId: string,
  buildingId: string,
): Promise<{ success: boolean; floors: FloorConfig[]; message: string }> {
  try {
    const existingIds = await fetchFloorIdsForBuilding(buildingId);
    const localIds = new Set(floors.map((f) => f.id));
    const idsToDelete = existingIds.filter((id) => !localIds.has(id));

    const persistedFloors: FloorConfig[] = [];
    for (let index = 0; index < floors.length; index += 1) {
      const floor = floors[index];
      const imageUrl = await uploadFloorImage(companyId, floor.id, floor.image);
      persistedFloors.push({ ...floor, image: imageUrl });
    }

    if (persistedFloors.length > 0) {
      const rows = persistedFloors.map((floor, index) => ({
        id: floor.id,
        company_id: companyId,
        building_id: buildingId,
        name: floor.name,
        image_url: floor.image,
        width: floor.width,
        height: floor.height,
        sort_order: index,
        updated_at: new Date().toISOString(),
      }));

      const { error: upsertError } = await supabase
        .from('floors')
        .upsert(rows, { onConflict: 'building_id,id' });

      if (upsertError) throw upsertError;
    }

    if (idsToDelete.length > 0) {
      const { error: deleteError } = await supabase
        .from('floors')
        .delete()
        .eq('building_id', buildingId)
        .in('id', idsToDelete);

      if (deleteError) throw deleteError;

      await Promise.all(idsToDelete.map((id) => deleteFloorImage(companyId, id)));
    }

    const message = persistedFloors.length === 0
      ? 'saved 0 floor(s)'
      : `saved ${persistedFloors.length} floor(s)`;

    return { success: true, floors: persistedFloors, message };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, floors, message: `floor save failed: ${message}` };
  }
}
