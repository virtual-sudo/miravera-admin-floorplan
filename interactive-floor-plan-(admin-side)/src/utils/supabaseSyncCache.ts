import { Bay } from '../types';
import { migrateBayCoordinates } from './coordinates';
import { parseUnitFromSupabase } from './unitSerialization';

/** Tracks last-known remote IDs so saves skip full-table SELECT scans. */
export interface SyncCache {
  remoteBayIds: Set<string>;
  remoteUnitIds: Set<string>;
}

export function buildSyncCache(bays: Bay[], units: { id: string }[]): SyncCache {
  return {
    remoteBayIds: new Set(bays.map(b => b.id)),
    remoteUnitIds: new Set(units.map(u => u.id)),
  };
}

export function parseBayFromSupabase(bay: Record<string, unknown>): Bay {
  const floorId = (bay.floor_id ?? bay.floor) as string | undefined;
  const parsed: Bay = {
    id: bay.id as string,
    code: bay.code as string,
    blockNumber: (bay.block_number ?? bay.blockNumber) as string | undefined,
    lotNumber: (bay.lot_number ?? bay.lotNumber) as string | undefined,
    name: bay.name as string,
    x: Number(bay.x) || 0,
    y: Number(bay.y) || 0,
    w: Number(bay.w) || 0,
    h: Number(bay.h) || 0,
    status: (bay.status as Bay['status']) || 'available',
    areaSqM: (bay.areasqm ?? bay.areaSqM ?? 0) as number,
    floor: floorId,
    floorId,
    companyId: bay.company_id as string | undefined,
    points: bay.points
      ? typeof bay.points === 'string'
        ? (() => {
            try {
              return JSON.parse(bay.points);
            } catch {
              return [];
            }
          })()
        : bay.points
      : undefined,
  };
  return migrateBayCoordinates(parsed);
}

/** Apply a single realtime postgres_changes payload without refetching the whole table. */
export function applyBayRealtimeEvent(bays: Bay[], payload: {
  eventType: string;
  new?: Record<string, unknown>;
  old?: Record<string, unknown>;
}): Bay[] | null {
  const { eventType, new: row, old } = payload;

  if (eventType === 'DELETE') {
    const id = old?.id as string | undefined;
    if (!id) return null;
    if (!bays.some(b => b.id === id)) return null;
    return bays.filter(b => b.id !== id);
  }

  if ((eventType === 'INSERT' || eventType === 'UPDATE') && row?.id) {
    const parsed = parseBayFromSupabase(row);
    const idx = bays.findIndex(b => b.id === parsed.id);
    if (idx >= 0) {
      const next = bays.slice();
      next[idx] = parsed;
      return next;
    }
    return [...bays, parsed];
  }

  return null;
}

export function applyUnitRealtimeEvent(
  units: ReturnType<typeof parseUnitFromSupabase>[],
  payload: {
    eventType: string;
    new?: Record<string, unknown>;
    old?: Record<string, unknown>;
  }
): ReturnType<typeof parseUnitFromSupabase>[] | null {
  const { eventType, new: row, old } = payload;

  if (eventType === 'DELETE') {
    const id = old?.id as string | undefined;
    if (!id) return null;
    if (!units.some(u => u.id === id)) return null;
    return units.filter(u => u.id !== id);
  }

  if ((eventType === 'INSERT' || eventType === 'UPDATE') && row?.id) {
    const parsed = parseUnitFromSupabase(row);
    const idx = units.findIndex(u => u.id === parsed.id);
    if (idx >= 0) {
      const next = units.slice();
      next[idx] = parsed;
      return next;
    }
    return [...units, parsed];
  }

  return null;
}

export function computeOrphanedIds(cachedRemoteIds: Set<string> | undefined, localIds: string[]): string[] {
  if (!cachedRemoteIds || cachedRemoteIds.size === 0) return [];
  const local = new Set(localIds);
  const orphaned: string[] = [];
  cachedRemoteIds.forEach(id => {
    if (!local.has(id)) orphaned.push(id);
  });
  return orphaned;
}
