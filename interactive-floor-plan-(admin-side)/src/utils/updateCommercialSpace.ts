import { supabase } from './supabase';

export interface CommercialSpaceUpdate {
  id: string;
  geometry: { x: number; y: number }[];
  status: string;
  rentalRate: number;
}

/**
 * Update a commercial space in Supabase database
 * @param id - The commercial space ID
 * @param geometry - Array of polygon coordinates
 * @param status - Space status (e.g., 'available', 'occupied', 'reserved')
 * @param rentalRate - Monthly rental rate per sq.m in PHP (₱)
 */
export async function updateCommercialSpace({
  id,
  geometry,
  status,
  rentalRate
}: CommercialSpaceUpdate) {
  try {
    const { data, error } = await supabase
      .from('commercial_spaces')
      .update({
        geometry,
        status,
        rental_rate: rentalRate,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select();

    if (error) {
      console.error('❌ Failed to update commercial space:', error.message);
      throw error;
    }

    console.log('✅ Commercial space updated successfully:', id);
    return data?.[0];
  } catch (error) {
    console.error('🚨 Error updating commercial space:', error);
    throw error;
  }
}


