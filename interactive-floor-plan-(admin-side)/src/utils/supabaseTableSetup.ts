/**
 * Supabase Table Auto-Initialization
 * This runs on app startup and either creates tables or guides you to create them.
 *
 * IMPORTANT: Run supabase/company_auth_migration.sql in Supabase SQL Editor.
 * Do NOT paste this TypeScript file into the SQL editor.
 */

import { supabase } from './supabase';
import residentialSchemaSql from '../../supabase/residential_schema.sql?raw';

/** Run supabase/residential_schema.sql, internal_admin_rls.sql, and seed_default_tenant.sql in Supabase SQL Editor. */
export const TABLE_CREATION_SQL = residentialSchemaSql;

/**
 * Check if tables exist and provide setup instructions if they don't
 */
export async function checkAndGuideTableSetup() {
  try {
    console.log('🔍 Checking if Supabase tables exist...');

    const { error: companiesError } = await supabase
      .from('companies')
      .select('id', { count: 'exact', head: true });

    const { error: baysError } = await supabase
      .from('bays')
      .select('id', { count: 'exact', head: true });

    const { error: unitsError } = await supabase
      .from('commercial_units')
      .select('id', { count: 'exact', head: true });

    const companiesExists = !companiesError || (companiesError as { code?: string }).code !== 'PGRST116';
    const baysExists = !baysError || (baysError as { code?: string }).code !== 'PGRST116';
    const unitsExists = !unitsError || (unitsError as { code?: string }).code !== 'PGRST116';

    if (companiesExists && baysExists && unitsExists) {
      console.log('✅ Tables exist! Ready to save.');
      return { success: true, message: 'Tables ready' };
    }

    console.error('❌ TABLES NOT FOUND - SETUP REQUIRED');
    console.error('📋 Open supabase/company_auth_migration.sql and run it in Supabase SQL Editor.');
    console.error('⚠️  Do NOT paste src/utils/supabaseTableSetup.ts — that is TypeScript, not SQL.');
    console.error(TABLE_CREATION_SQL);

    showTableSetupNotification();

    return {
      success: false,
      message: 'Tables missing - run supabase/company_auth_migration.sql in Supabase',
      missingTables: {
        companies: !companiesExists,
        bays: !baysExists,
        commercial_units: !unitsExists,
      },
    };
  } catch (error) {
    console.error('Error checking tables:', error);
    return { success: false, message: String(error) };
  }
}

function showTableSetupNotification() {
  if (typeof window !== 'undefined' && !document.getElementById('supabase-setup-banner')) {
    const banner = document.createElement('div');
    banner.id = 'supabase-setup-banner';
    banner.innerHTML = `
      <div style="
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: rgba(0, 0, 0, 0.8);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 10000;
        font-family: monospace;
      ">
        <div style="
          background: #1e293b;
          border: 2px solid #ef4444;
          border-radius: 8px;
          padding: 24px;
          max-width: 600px;
          color: #fff;
          max-height: 80vh;
          overflow-y: auto;
        ">
          <h2 style="color: #ef4444; margin-top: 0;">⚠️ SUPABASE TABLES NOT FOUND</h2>
          <p>Run <strong>supabase/company_auth_migration.sql</strong> in Supabase SQL Editor, then refresh.</p>
          <p style="color: #fbbf24; font-size: 12px;">Do not paste supabaseTableSetup.ts — that file is TypeScript.</p>
          <button onclick="document.getElementById('supabase-setup-banner').remove();" style="
            background: #3b82f6;
            color: white;
            border: none;
            padding: 8px 16px;
            border-radius: 4px;
            cursor: pointer;
            font-weight: bold;
            margin-top: 16px;
          ">Dismiss</button>
        </div>
      </div>
    `;
    document.body.appendChild(banner);
  }
}

export function getSupabaseSQLEditorLink(projectId: string) {
  return `https://app.supabase.com/project/${projectId}/sql/new`;
}

export async function getSetupStatus() {
  const { success, missingTables } = await checkAndGuideTableSetup();

  return {
    tablesReady: success,
    missingTables,
    setupUrl: 'https://app.supabase.com/',
    sqlCommand: TABLE_CREATION_SQL,
  };
}
