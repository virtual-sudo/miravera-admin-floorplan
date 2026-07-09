import { supabase } from './supabase';

import { clamp01, roundCoord } from './coordinates';

import { mergeUnitsWithBays, transformUnitForSupabase } from './unitSerialization';

import { computeOrphanedIds, SyncCache } from './supabaseSyncCache';

import { Bay, Unit } from '../types';

import { FloorConfig } from '../constants/floorPlans';

import { saveFloorsForCompany } from './floorSave';



const IS_DEV = import.meta.env.DEV;

const UPSERT_CHUNK_SIZE = 25;



function log(...args: unknown[]) {

  if (IS_DEV) console.log(...args);

}



function logError(...args: unknown[]) {

  console.error(...args);

}



function logDetailedError(error: unknown, status: number, sample: unknown) {

  logError('🔴 SUPABASE ERROR:', {

    httpStatus: status,

    errorCode: (error as { code?: string })?.code,

    errorMessage: (error as { message?: string })?.message,

    sample,

  });

}



export function transformBaysForSupabase(bays: Bay[], companyId: string) {
  return bays.map(bay => {

    let pointsJson: string | null = null;

    if (bay.points && Array.isArray(bay.points) && bay.points.length > 0) {

      const cleanPoints = bay.points

        .map((p: { x: number; y: number }) => ({

          x: roundCoord(clamp01(Number(p.x) || 0)),

          y: roundCoord(clamp01(Number(p.y) || 0)),

        }))

        .filter((p: { x: number; y: number }) => isFinite(p.x) && isFinite(p.y));



      if (cleanPoints.length > 0) {

        pointsJson = JSON.stringify(cleanPoints);

      }

    }



    let areaSqM = 0;

    if (bay.areaSqM !== undefined && bay.areaSqM !== null) {

      const numArea = Number(bay.areaSqM);

      if (isFinite(numArea) && numArea >= 0) {

        areaSqM = Math.floor(numArea);

      }

    }



    return {

      id: String(bay.id || ''),

      code: String(bay.code || ''),

      name: String(bay.name || ''),

      block_number: bay.blockNumber ? String(bay.blockNumber) : null,

      lot_number: bay.lotNumber ? String(bay.lotNumber) : null,

      x: roundCoord(clamp01(Number(bay.x) || 0)),

      y: roundCoord(clamp01(Number(bay.y) || 0)),

      w: roundCoord(clamp01(Number(bay.w) || 0)),

      h: roundCoord(clamp01(Number(bay.h) || 0)),

      status: String(bay.status || 'available'),

      areasqm: areaSqM,

      floor: bay.floor ? String(bay.floor) : null,

      floor_id: bay.floorId ?? bay.floor ?? null,

      company_id: companyId,

      points: pointsJson,

    };

  });

}



async function deleteByIds(

  table: 'bays' | 'commercial_units',

  ids: string[]

): Promise<boolean> {

  if (ids.length === 0) return true;



  log(`🗑️ Removing ${ids.length} record(s) from ${table}...`);

  const { error } = await supabase.from(table).delete().in('id', ids);



  if (error) {

    logError(`❌ Failed to delete from ${table}:`, error.message);

    return false;

  }

  return true;

}



async function upsertRows<T extends Record<string, unknown>>(

  table: 'bays' | 'commercial_units',

  rows: T[]

): Promise<boolean> {

  if (rows.length === 0) return true;



  for (let i = 0; i < rows.length; i += UPSERT_CHUNK_SIZE) {

    const chunk = rows.slice(i, i + UPSERT_CHUNK_SIZE);

    const { error, status } = await supabase

      .from(table)

      .upsert(chunk as Record<string, unknown>[], { onConflict: 'id', ignoreDuplicates: false });



    if (error) {

      logDetailedError(error, status ?? 0, chunk[0]);

      return false;

    }

  }

  return true;

}



async function upsertUnitsParallel(

  validUnits: NonNullable<ReturnType<typeof transformUnitForSupabase>>[]

): Promise<boolean> {

  if (validUnits.length === 0) return true;



  const batchOk = await upsertRows('commercial_units', validUnits);

  if (batchOk) return true;



  log('⚠️ Batch unit upsert failed — retrying in parallel chunks...');

  for (let i = 0; i < validUnits.length; i += UPSERT_CHUNK_SIZE) {

    const chunk = validUnits.slice(i, i + UPSERT_CHUNK_SIZE);

    const results = await Promise.all(

      chunk.map(unit =>

        supabase

          .from('commercial_units')

          .upsert([unit], { onConflict: 'id', ignoreDuplicates: false })

      )

    );

    const failed = results.find(r => r.error);

    if (failed?.error) {

      logError(`❌ Unit chunk save failed:`, failed.error.message);

      return false;

    }

  }

  return true;

}



export async function saveBaysWithRetry(bays: Bay[], companyId: string, _maxRetries = 1): Promise<boolean> {

  if (!bays?.length) return true;



  const validBays = transformBaysForSupabase(bays, companyId);

  log(`💾 Saving ${validBays.length} bays...`);

  return upsertRows('bays', validBays);

}



export async function saveUnitsWithRetry(units: Unit[], companyId: string, _maxRetries = 1): Promise<boolean> {

  if (!units?.length) return true;



  const validUnits = units

    .map(u => transformUnitForSupabase(u as Unit & { floorId?: string }, companyId))

    .filter((u): u is NonNullable<ReturnType<typeof transformUnitForSupabase>> => u !== null);



  if (validUnits.length === 0) return false;



  log(`💾 Saving ${validUnits.length} units...`);

  return upsertUnitsParallel(validUnits);

}



export async function manualSaveNow(

  bays: Bay[],

  units: Unit[],

  companyId: string,

  syncCache?: SyncCache,

  floors?: FloorConfig[],

  buildingId?: string,

): Promise<{

  success: boolean;

  baysSaved: boolean;

  unitsSaved: boolean;

  floorsSaved: boolean;

  baysDeleted: number;

  unitsDeleted: number;

  message: string;

  syncCache: SyncCache;

  persistedFloors?: FloorConfig[];

}> {

  log('🔐 Save started');



  const unitsToSave = mergeUnitsWithBays(bays, units, companyId);

  const localBayIds = bays.map(b => b.id);

  const localUnitIds = unitsToSave.map(u => u.id);



  const bayIdsToDelete = computeOrphanedIds(syncCache?.remoteBayIds, localBayIds);

  const unitIdsToDelete = computeOrphanedIds(syncCache?.remoteUnitIds, localUnitIds);



  const transformedBays = transformBaysForSupabase(bays, companyId);

  const transformedUnits = unitsToSave

    .map(u => transformUnitForSupabase(u as Unit & { floorId?: string }, companyId))

    .filter((u): u is NonNullable<ReturnType<typeof transformUnitForSupabase>> => u !== null);



  try {

    if (floors && floors.length > 0 && !buildingId) {
      return {
        success: false,
        baysSaved: false,
        unitsSaved: false,
        floorsSaved: false,
        baysDeleted: 0,
        unitsDeleted: 0,
        message: '❌ FAILED: Blueprint floors could not be stored — building record is missing',
        syncCache: {
          remoteBayIds: new Set(localBayIds),
          remoteUnitIds: new Set(localUnitIds),
        },
      };
    }

    const floorSavePromise = floors && buildingId
      ? saveFloorsForCompany(floors, companyId, buildingId)
      : Promise.resolve({ success: true, floors: floors ?? [], message: 'skipped floors' });

    const [bayDeleteOk, unitDeleteOk, baysSaved, unitsSaved, floorResult] = await Promise.all([

      deleteByIds('bays', bayIdsToDelete),

      deleteByIds('commercial_units', unitIdsToDelete),

      upsertRows('bays', transformedBays),

      upsertUnitsParallel(transformedUnits),

      floorSavePromise,

    ]);



    const nextCache: SyncCache = {

      remoteBayIds: new Set(localBayIds),

      remoteUnitIds: new Set(localUnitIds),

    };



    if (!bayDeleteOk || !unitDeleteOk) {

      return {

        success: false,

        baysSaved: false,

        unitsSaved: false,

        floorsSaved: false,

        baysDeleted: bayDeleteOk ? 0 : bayIdsToDelete.length,

        unitsDeleted: unitDeleteOk ? 0 : unitIdsToDelete.length,

        message: '❌ FAILED: Could not remove deleted records (check RLS DELETE policies)',

        syncCache: nextCache,

      };

    }

    if (!floorResult.success) {

      return {

        success: false,

        baysSaved: Boolean(baysSaved),

        unitsSaved: Boolean(unitsSaved),

        floorsSaved: false,

        baysDeleted: bayIdsToDelete.length,

        unitsDeleted: unitIdsToDelete.length,

        message: `❌ FAILED: ${floorResult.message}`,

        syncCache: nextCache,

        persistedFloors: floorResult.floors,

      };

    }



    if (baysSaved && unitsSaved) {

      const parts: string[] = [];

      if (bayIdsToDelete.length > 0) parts.push(`removed ${bayIdsToDelete.length} bay(s)`);

      if (unitIdsToDelete.length > 0) parts.push(`removed ${unitIdsToDelete.length} unit(s)`);

      parts.push(`saved ${bays.length} bay(s) and ${unitsToSave.length} unit(s)`);

      if (floors && buildingId) parts.push(`${floorResult.message} (blueprints stored)`);

      const message = `✅ SUCCESS: ${parts.join(', ')}`;

      log(message);

      return {

        success: true,

        baysSaved: true,

        unitsSaved: true,

        floorsSaved: true,

        baysDeleted: bayIdsToDelete.length,

        unitsDeleted: unitIdsToDelete.length,

        message,

        syncCache: nextCache,

        persistedFloors: floorResult.floors,

      };

    }



    const message = `⚠️ PARTIAL: Bays=${baysSaved}, Units=${unitsSaved}`;

    logError(message);

    return {

      success: false,

      baysSaved,

      unitsSaved,

      floorsSaved: floorResult.success,

      baysDeleted: bayIdsToDelete.length,

      unitsDeleted: unitIdsToDelete.length,

      message,

      syncCache: nextCache,

      persistedFloors: floorResult.floors,

    };

  } catch (error) {

    const message = `❌ FAILED: ${String(error)}`;

    logError(message);

    return {

      success: false,

      baysSaved: false,

      unitsSaved: false,

      floorsSaved: false,

      baysDeleted: 0,

      unitsDeleted: 0,

      message,

      syncCache: buildFallbackCache(localBayIds, localUnitIds),

    };

  }

}



function buildFallbackCache(localBayIds: string[], localUnitIds: string[]): SyncCache {

  return {

    remoteBayIds: new Set(localBayIds),

    remoteUnitIds: new Set(localUnitIds),

  };

}



// Re-export for callers that build cache after load

export { buildSyncCache } from './supabaseSyncCache';

export type { SyncCache } from './supabaseSyncCache';


