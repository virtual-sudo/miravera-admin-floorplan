import { supabase } from './supabase';

/**
 * Test Supabase connection and verify tables exist
 */
export async function testSupabaseConnection(): Promise<boolean> {
  try {
    console.log('🔌 Testing Supabase connection...');
    
    // Try to query the bays table
    const { data, error } = await supabase
      .from('bays')
      .select('count', { count: 'exact', head: true });

    if (error) {
      // Table might not exist yet
      console.warn('⚠️ Tables may not exist. Error:', error.message);
      return false;
    }

    console.log('✅ Supabase connection successful');
    return true;
  } catch (error) {
    console.error('❌ Supabase connection failed:', error);
    return false;
  }
}

/**
 * Set up real-time subscription to bays table
 */
export function subscribeToRealTimeBays(callback: (payload: any) => void) {
  console.log('📡 Setting up real-time subscription for bays...');

  const subscription = supabase
    .channel('bays-changes')
    .on(
      'postgres_changes',
      {
        event: '*', // Listen to INSERT, UPDATE, DELETE
        schema: 'public',
        table: 'bays'
      },
      (payload) => {
        console.log('🔄 Real-time update received:', payload);
        callback(payload);
      }
    )
    .subscribe((status) => {
      console.log('📡 Subscription status:', status);
    });

  return subscription;
}

/**
 * Set up real-time subscription to company status (approval/rejection)
 */
export function subscribeToCompanyStatus(
  companyId: string,
  callback: (payload: { new: { status?: string } }) => void,
) {
  const subscription = supabase
    .channel(`company-status-${companyId}`)
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'companies',
        filter: `id=eq.${companyId}`,
      },
      (payload) => {
        callback(payload as { new: { status?: string } });
      },
    )
    .subscribe();

  return subscription;
}

/**
 * Set up real-time subscription to units table
 */
export function subscribeToRealTimeUnits(callback: (payload: any) => void) {
  console.log('📡 Setting up real-time subscription for units...');

  const subscription = supabase
    .channel('units-changes')
    .on(
      'postgres_changes',
      {
        event: '*', // Listen to INSERT, UPDATE, DELETE
        schema: 'public',
        table: 'commercial_units'
      },
      (payload) => {
        console.log('🔄 Real-time update received:', payload);
        callback(payload);
      }
    )
    .subscribe((status) => {
      console.log('📡 Subscription status:', status);
    });

  return subscription;
}
