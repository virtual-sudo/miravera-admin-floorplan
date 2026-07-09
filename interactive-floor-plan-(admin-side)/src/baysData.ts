import { Bay } from './types';
import savedConfig from './saved_config.json';

/**
 * INITIAL_BAYS is now empty - data loads from Supabase
 * See: src/utils/supabase.ts and src/utils/updateCommercialSpace.ts
 */
export const INITIAL_BAYS: Bay[] = [];
