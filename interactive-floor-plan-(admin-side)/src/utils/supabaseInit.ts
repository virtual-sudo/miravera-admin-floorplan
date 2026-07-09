import { supabase } from './supabase';

/**
 * Create Supabase tables if they don't exist
 * Run this once during initialization
 */
export async function ensureTablesExist() {
  try {
    console.log('📋 Checking/Creating Supabase tables...');

    // Create bays table — use lowercase column names to match PostgreSQL storage
    // (PostgreSQL folds unquoted identifiers to lowercase at CREATE TABLE time)
    const { error: baysError } = await supabase.rpc('exec_sql', {
      sql: `
        CREATE TABLE IF NOT EXISTS bays (
          id TEXT PRIMARY KEY,
          code TEXT NOT NULL,
          name TEXT NOT NULL,
          x NUMERIC NOT NULL,
          y NUMERIC NOT NULL,
          w NUMERIC NOT NULL,
          h NUMERIC NOT NULL,
          status TEXT NOT NULL,
          areasqm INTEGER NOT NULL,
          floor TEXT,
          created_at TIMESTAMP DEFAULT now(),
          updated_at TIMESTAMP DEFAULT now()
        );
      `
    });

    // Create commercial_units table — all column names lowercase
    const { error: unitsError } = await supabase.rpc('exec_sql', {
      sql: `
        CREATE TABLE IF NOT EXISTS commercial_units (
          id TEXT PRIMARY KEY,
          code TEXT NOT NULL,
          name TEXT NOT NULL,
          type TEXT NOT NULL,
          status TEXT NOT NULL,
          area NUMERIC NOT NULL,
          pricepersqm NUMERIC NOT NULL,
          ceilingheight NUMERIC,
          powercapacity TEXT,
          watersupply BOOLEAN,
          gassupply BOOLEAN,
          description TEXT,
          tenantname TEXT,
          leasestart TEXT,
          leaseend TEXT,
          points TEXT,
          center JSONB,
          history JSONB,
          created_at TIMESTAMP DEFAULT now(),
          updated_at TIMESTAMP DEFAULT now()
        );
      `
    });

    if (baysError || unitsError) {
      console.warn('⚠️ Could not create tables (may already exist):', baysError || unitsError);
    } else {
      console.log('✅ Tables created successfully');
    }

    return true;
  } catch (error) {
    console.warn('⚠️ Table creation skipped (normal if using UI):', error);
    // This is expected - users typically create tables via Supabase UI
    return false;
  }
}

/**
 * Seed sample data for testing
 */
export async function seedSampleData() {
  try {
    console.log('🌱 Seeding sample data...');

    // Check if data already exists
    const { count } = await supabase
      .from('bays')
      .select('*', { count: 'exact', head: true });

    if (count && count > 0) {
      console.log('✅ Data already exists, skipping seed');
      return;
    }

    // Sample bay data — column names must be lowercase to match the DB schema
    const sampleBays = [
      { id: 'bay-1', code: 'Unit 101', name: 'Commercial Bay 101', x: 100, y: 100, w: 80, h: 80, status: 'available', areasqm: 2400, floor: 'ground' },
      { id: 'bay-2', code: 'Unit 102', name: 'Commercial Bay 102', x: 200, y: 100, w: 80, h: 80, status: 'occupied', areasqm: 2400, floor: 'ground' },
      { id: 'bay-3', code: 'Unit 201', name: 'Commercial Bay 201', x: 100, y: 250, w: 100, h: 100, status: 'available', areasqm: 3700, floor: '2nd' }
    ];

    const { error } = await supabase
      .from('bays')
      .insert(sampleBays);

    if (error) {
      console.warn('⚠️ Could not seed data:', error.message);
    } else {
      console.log('✅ Sample data seeded successfully');
    }
  } catch (error) {
    console.warn('⚠️ Could not seed data:', error);
  }
}
