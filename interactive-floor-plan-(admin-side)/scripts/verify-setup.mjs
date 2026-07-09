import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const envPath = resolve(__dirname, '../.env');
const envText = readFileSync(envPath, 'utf8');
const env = Object.fromEntries(
  envText
    .split('\n')
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => {
      const [key, ...rest] = line.split('=');
      return [key.trim(), rest.join('=').trim().replace(/^"|"$/g, '')];
    }),
);

const url = env.VITE_SUPABASE_URL;
const key = env.VITE_SUPABASE_PUBLISHABLE_KEY;
const companyId = env.VITE_DEFAULT_COMPANY_ID;

if (!url || !key || !companyId) {
  console.error('Missing VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, or VITE_DEFAULT_COMPANY_ID in .env');
  process.exit(1);
}

const supabase = createClient(url, key);

async function check() {
  console.log('Checking Supabase residential setup...\n');
  console.log(`URL: ${url}`);
  console.log(`Company ID: ${companyId}\n`);

  const tables = ['companies', 'properties', 'buildings', 'floors', 'bays', 'commercial_units'];
  for (const table of tables) {
    const { error, count } = await supabase.from(table).select('*', { count: 'exact', head: true });
    if (error) {
      console.log(`❌ ${table}: ${error.message} (${error.code ?? 'error'})`);
    } else {
      console.log(`✅ ${table}: table reachable (rows: ${count ?? 0})`);
    }
  }

  const { data: company, error: companyError } = await supabase
    .from('companies')
    .select('id, company_name, status, viewer_slug, is_published')
    .eq('id', companyId)
    .maybeSingle();

  console.log('');
  if (companyError) {
    console.log(`❌ Company lookup failed: ${companyError.message}`);
    process.exit(1);
  }
  if (!company) {
    console.log(`❌ Company ${companyId} not found. Run seed_default_tenant.sql or fix VITE_DEFAULT_COMPANY_ID.`);
    process.exit(1);
  }

  console.log('✅ Company found:');
  console.log(`   Name: ${company.company_name}`);
  console.log(`   Status: ${company.status}`);
  console.log(`   Viewer slug: ${company.viewer_slug ?? '(none)'}`);
  console.log(`   Published: ${company.is_published}`);

  const { data: property } = await supabase.from('properties').select('name').eq('company_id', companyId).maybeSingle();
  const { data: building } = await supabase.from('buildings').select('name').eq('company_id', companyId).maybeSingle();
  const { count: floorCount } = await supabase.from('floors').select('*', { count: 'exact', head: true }).eq('company_id', companyId);
  const { count: bayCount } = await supabase.from('bays').select('*', { count: 'exact', head: true }).eq('company_id', companyId);

  console.log('\nHierarchy:');
  console.log(`   Property: ${property?.name ?? '(missing)'}`);
  console.log(`   Building: ${building?.name ?? '(missing)'}`);
  console.log(`   Floors: ${floorCount ?? 0}`);
  console.log(`   Bays/lots: ${bayCount ?? 0}`);

  console.log('\n✅ Setup looks good. Start admin with: npm run dev');
}

check().catch((err) => {
  console.error('Verification failed:', err);
  process.exit(1);
});
