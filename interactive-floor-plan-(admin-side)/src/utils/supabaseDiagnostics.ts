/**
 * Supabase diagnostics intended for local troubleshooting only.
 * This utility is intentionally disabled in production builds.
 */

interface DiagnosticsResult {
  environment: Record<string, string>;
  credentials: Record<string, string>;
  connection: Record<string, any>;
  tables: Record<string, any>;
  permissions: Record<string, any>;
  realtime: Record<string, any>;
  summary: string;
}

export async function runFullDiagnostics(): Promise<DiagnosticsResult> {
  if (!import.meta.env.DEV) {
    return {
      environment: {},
      credentials: {},
      connection: {},
      tables: {},
      permissions: {},
      realtime: {},
      summary: 'Diagnostics are disabled outside development builds.',
    };
  }

  console.log('Starting full Supabase diagnostics...\n');

  const diagnostics: DiagnosticsResult = {
    environment: {},
    credentials: {},
    connection: {},
    tables: {},
    permissions: {},
    realtime: {},
    summary: ''
  };

  try {
    // 1. Check environment variables
    console.log('1. Checking Environment Variables...');
    const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
    const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

    diagnostics.environment = {
      VITE_SUPABASE_URL: url ? 'set' : 'missing',
      VITE_SUPABASE_PUBLISHABLE_KEY: key ? 'set' : 'missing'
    };
    console.log(diagnostics.environment);

    if (!url || !key) {
      console.error('Missing credentials - check .env file');
      return diagnostics;
    }

    // 2. Check credentials format
    console.log('\n2. Checking Credentials Format...');
    diagnostics.credentials = {
      url_starts_with_https: url.startsWith('https') ? 'yes' : 'no',
      url_contains_supabase: url.includes('supabase') ? 'yes' : 'no',
      key_format: key.startsWith('sb_') ? 'valid' : 'check format',
      key_length: key.length > 50 ? 'valid length' : 'too short'
    };
    console.log(diagnostics.credentials);

    // 3. Test connection
    console.log('\n3. Testing Connection...');
    try {
      const response = await fetch(`${url}/rest/v1/`, {
        headers: {
          'apikey': key,
          'Authorization': `Bearer ${key}`
        }
      });
      diagnostics.connection.http_status = response.status;
      diagnostics.connection.response_ok = response.ok ? 'ok' : 'failed';
      console.log(diagnostics.connection);
    } catch (error) {
      diagnostics.connection.error = String(error);
      console.error('Connection test failed:', error);
    }

    // 4. Check if tables exist
    console.log('\n4. Checking Tables...');
    try {
      const { supabase } = await import('./supabase');
      
      const { count: baysCount, error: baysError } = await supabase
        .from('bays')
        .select('*', { count: 'exact', head: true });
      
      const { count: unitsCount, error: unitsError } = await supabase
        .from('commercial_units')
        .select('*', { count: 'exact', head: true });

      diagnostics.tables.bays = {
        exists: !baysError || (baysError as any).code !== 'PGRST116' ? 'yes' : 'not found',
        record_count: baysCount || 0,
        error: baysError ? (baysError as any).code + ': ' + (baysError as any).message : null
      };

      diagnostics.tables.commercial_units = {
        exists: !unitsError || (unitsError as any).code !== 'PGRST116' ? 'yes' : 'not found',
        record_count: unitsCount || 0,
        error: unitsError ? (unitsError as any).code + ': ' + (unitsError as any).message : null
      };

      console.log(diagnostics.tables);
    } catch (error) {
      console.error('Table check failed:', error);
      diagnostics.tables.error = String(error);
    }

    // 5. Check RLS policies
    console.log('\n5. Checking RLS Policies (Permission Test)...');
    try {
      const { supabase } = await import('./supabase');
      
      // Try to insert a test record
      const testBay = {
        id: `test-${Date.now()}`,
        code: 'TEST',
        name: 'Test Bay',
        x: 0,
        y: 0,
        w: 10,
        h: 10,
        status: 'available',
        areasqm: 100,
        floor: 'test'
      };

      const { error: insertError } = await supabase
        .from('bays')
        .insert([testBay]);

      const errorCode = (insertError as any)?.code;
      const errorMsg = (insertError as any)?.message || '';

      if (errorCode === 'PGRST116') {
        diagnostics.permissions.issue = 'TABLE NOT FOUND';
      } else if (errorCode === '42501' || errorMsg.includes('permission')) {
        diagnostics.permissions.issue = 'RLS POLICY BLOCKING WRITE';
        diagnostics.permissions.solution = 'Create/adjust tenant-safe INSERT policy for this table.';
      } else if (errorCode === '401' || errorMsg.includes('UNAUTHORIZED')) {
        diagnostics.permissions.issue = 'UNAUTHORIZED - Invalid credentials';
      } else if (insertError) {
        diagnostics.permissions.issue = 'WARN ' + errorCode + ': ' + errorMsg;
      } else {
        diagnostics.permissions.write_access = 'Can write (test insert succeeded)';
        
        // Clean up test record
        await supabase.from('bays').delete().eq('id', testBay.id);
        diagnostics.permissions.cleanup = 'Cleaned up test data';
      }

      console.log(diagnostics.permissions);
    } catch (error) {
      console.error('RLS check failed:', error);
      diagnostics.permissions.error = String(error);
    }

    // 6. Check realtime
    console.log('\n6. Checking Realtime Subscriptions...');
    try {
      const { supabase } = await import('./supabase');
      const channel = supabase.channel('diagnostics-test');
      
      diagnostics.realtime.connected = channel ? 'channel created' : 'failed';
      console.log(diagnostics.realtime);
    } catch (error) {
      console.error('Realtime check failed:', error);
      diagnostics.realtime.error = String(error);
    }

    // Summary
    console.log('\n' + '='.repeat(60));
    console.log('DIAGNOSTIC SUMMARY');
    console.log('='.repeat(60));

    const issues = [];
    if (!url || !key) issues.push('Missing environment variables');
    if (diagnostics.connection.error) issues.push('Connection failed');
    if ((diagnostics.tables.bays as any)?.error?.includes('PGRST116')) issues.push('"bays" table not found');
    if ((diagnostics.tables.commercial_units as any)?.error?.includes('PGRST116')) issues.push('"commercial_units" table not found');
    if ((diagnostics.permissions.issue as string)?.includes('RLS POLICY')) issues.push('RLS policies blocking writes');

    if (issues.length === 0) {
      diagnostics.summary = 'All systems operational. Save operations should work.';
      console.log('All systems operational. Save operations should work.');
    } else {
      diagnostics.summary = issues.join('\n');
      console.log(issues.join('\n'));
    }

    console.log('='.repeat(60) + '\n');

    return diagnostics;

  } catch (error) {
    console.error('Diagnostic error:', error);
    return { ...diagnostics, summary: `Error: ${String(error)}` };
  }
}

// Expose helper only in development builds.
if (typeof window !== 'undefined' && import.meta.env.DEV) {
  (window as any).supabaseDiagnostics = runFullDiagnostics;
  console.log('Tip: Run `await supabaseDiagnostics()` in browser console for local debugging.');
}
