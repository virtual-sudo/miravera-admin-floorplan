import { Bay, Unit, UnitStatus, UnitType } from '../types';
import { formatBlockLotCode } from './blockLot';

const MAX_JSON_STRING_LENGTH = 500;
const MAX_HISTORY_ENTRIES = 50;

/** Parse a JSON column that may already be an object or a JSON string. */
export function parseJsonField<T>(value: unknown, fallback: T): T {
  if (value == null) return fallback;
  if (typeof value === 'object') return value as T;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > MAX_JSON_STRING_LENGTH) return fallback;
    try {
      return JSON.parse(trimmed) as T;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

/** Unwrap nested JSON string encoding (legacy double-save bug). */
function unwrapJsonString(value: unknown, maxDepth = 5): unknown {
  let current = value;
  for (let i = 0; i < maxDepth; i++) {
    if (typeof current !== 'string') return current;
    if (current.length > MAX_JSON_STRING_LENGTH) return null;
    const trimmed = current.trim();
    if (!trimmed) return null;
    try {
      current = JSON.parse(trimmed);
    } catch {
      return current;
    }
  }
  return current;
}

/** Parse center — rejects corrupted mega-strings from legacy double-encoding. */
export function parseCenterField(
  value: unknown,
  fallback = { x: 0, y: 0 }
): { x: number; y: number } {
  if (value == null) return fallback;

  const candidate =
    typeof value === 'object' && value !== null
      ? value
      : unwrapJsonString(value);

  if (candidate && typeof candidate === 'object' && 'x' in candidate && 'y' in candidate) {
    const x = Number((candidate as { x: unknown }).x);
    const y = Number((candidate as { y: unknown }).y);
    if (isFinite(x) && isFinite(y)) {
      return {
        x: Math.max(0, Math.min(1, x)),
        y: Math.max(0, Math.min(1, y)),
      };
    }
  }

  return fallback;
}

/** Parse history — rejects corrupted mega-strings; caps entry count. */
export function parseHistoryField(value: unknown): {
  date: string;
  action: string;
  user: string;
  details: string;
}[] {
  if (value == null) return [];

  if (Array.isArray(value)) {
    return value.slice(0, MAX_HISTORY_ENTRIES) as {
      date: string;
      action: string;
      user: string;
      details: string;
    }[];
  }

  if (typeof value === 'string' && value.length > MAX_JSON_STRING_LENGTH) {
    console.warn('⚠️ Dropping corrupted history field (too large to parse)');
    return [];
  }

  const unwrapped = unwrapJsonString(value);
  if (Array.isArray(unwrapped)) {
    return unwrapped.slice(0, MAX_HISTORY_ENTRIES) as {
      date: string;
      action: string;
      user: string;
      details: string;
    }[];
  }

  return [];
}

/** Plain TEXT columns (e.g. SVG point strings) — unwrap accidental JSON quoting. */
export function normalizeTextField(value: unknown): string {
  if (value == null || value === '') return '';
  if (typeof value !== 'string') return String(value);
  if (value.length > MAX_JSON_STRING_LENGTH) return '';
  const trimmed = value.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      const unwrapped = JSON.parse(trimmed);
      if (typeof unwrapped === 'string') return unwrapped;
    } catch {
      /* keep original */
    }
  }
  return value;
}

const VALID_UNIT_TYPES = new Set<UnitType>(['south_view', 'estate_view', 'east_view', 'north_view']);
const VALID_UNIT_STATUSES = new Set(['available', 'occupied', 'reserved']);
const LEGACY_TYPE_MAP: Record<string, UnitType> = {
  retail: 'south_view',
  office: 'estate_view',
  anchor: 'north_view',
  food_beverage: 'east_view',
  utility: 'south_view',
  outdoor: 'estate_view',
};

function normalizeUnitType(raw: string): UnitType {
  if (VALID_UNIT_TYPES.has(raw as UnitType)) return raw as UnitType;
  return LEGACY_TYPE_MAP[raw] ?? 'south_view';
}

function mapBayStatusToUnitStatus(bayStatus: string): UnitStatus {
  if (bayStatus === 'sold') return 'occupied';
  return 'available';
}

/** Transform an in-app unit record into a Supabase row (lowercase column names). */
export function transformUnitForSupabase(unit: Unit & { floorId?: string }, companyId: string) {
  const id = String(unit?.id ?? '').trim();
  if (!id) return null;

  const rawType = String(unit.type || 'south_view');
  const rawStatus = String(unit.status || 'available');
  const blockNumber = unit.blockNumber ? String(unit.blockNumber) : null;
  const lotNumber = unit.lotNumber ? String(unit.lotNumber) : null;
  const code = blockNumber && lotNumber
    ? formatBlockLotCode(blockNumber, lotNumber)
    : String(unit.code || id);

  const center = parseCenterField(unit.center);
  const history = parseHistoryField(unit.history);
  const points = normalizeTextField(unit.points);

  return {
    id,
    code,
    name: String(unit.name || unit.code || 'Unnamed Lot'),
    block_number: blockNumber,
    lot_number: lotNumber,
    type: normalizeUnitType(rawType),
    status: VALID_UNIT_STATUSES.has(rawStatus) ? rawStatus : 'available',
    area: Math.max(0, Number(unit.area) || 0),
    pricepersqm: Math.max(0, Number(unit.pricePerSqM) || 0),
    ceilingheight: unit.ceilingHeight != null ? Number(unit.ceilingHeight) : null,
    powercapacity: unit.powerCapacity ? String(unit.powerCapacity) : null,
    watersupply: unit.waterSupply != null ? Boolean(unit.waterSupply) : null,
    gassupply: unit.gasSupply != null ? Boolean(unit.gasSupply) : null,
    description: unit.description ? String(unit.description) : null,
    tenantname: unit.tenantName ? String(unit.tenantName) : null,
    leasestart: unit.leaseStart ? String(unit.leaseStart) : null,
    leaseend: unit.leaseEnd ? String(unit.leaseEnd) : null,
    points: points || null,
    center,
    history,
    company_id: companyId,
    floor_id: unit.floorId ?? null,
  };
}

/** Parse a Supabase commercial_units row into an in-app unit object. */
export function parseUnitFromSupabase(unit: any) {
  const rawCenter = unit.center;
  const rawHistory = unit.history;

  if (typeof rawCenter === 'string' && rawCenter.length > MAX_JSON_STRING_LENGTH) {
    console.warn(`⚠️ Unit "${unit.id}" has corrupted center data — reset on load`);
  }
  if (typeof rawHistory === 'string' && rawHistory.length > MAX_JSON_STRING_LENGTH) {
    console.warn(`⚠️ Unit "${unit.id}" has corrupted history data — reset on load`);
  }

  return {
    id: unit.id,
    code: unit.code,
    blockNumber: unit.block_number ?? unit.blockNumber ?? undefined,
    lotNumber: unit.lot_number ?? unit.lotNumber ?? undefined,
    name: unit.name,
    type: normalizeUnitType(unit.type || 'south_view'),
    status: unit.status || 'available',
    area: Number(unit.area) || 0,
    pricePerSqM: Number(unit.pricepersqm ?? unit.pricePerSqM ?? 0),
    ceilingHeight: unit.ceilingheight ?? unit.ceilingHeight ?? 3.5,
    powerCapacity: unit.powercapacity ?? unit.powerCapacity ?? '',
    waterSupply: unit.watersupply ?? unit.waterSupply ?? false,
    gasSupply: unit.gassupply ?? unit.gasSupply ?? false,
    description: unit.description ?? '',
    tenantName: unit.tenantname ?? unit.tenantName ?? undefined,
    leaseStart: unit.leasestart ?? unit.leaseStart ?? undefined,
    leaseEnd: unit.leaseend ?? unit.leaseEnd ?? undefined,
    points: normalizeTextField(unit.points),
    center: parseCenterField(rawCenter, { x: 0, y: 0 }),
    history: parseHistoryField(rawHistory),
  };
}

/** Ensure every bay has a matching unit record before save. */
export function mergeUnitsWithBays(bays: Bay[], units: Unit[], companyId: string): Unit[] {
  const byId = new Map<string, Unit>();
  for (const unit of units) {
    if (unit?.id) byId.set(unit.id, unit);
  }

  const merged: Unit[] = units.filter(u => u?.id).map(u => ({
    ...u,
    center: parseCenterField(u.center),
    history: parseHistoryField(u.history),
    points: normalizeTextField(u.points),
  }));

  for (const bay of bays) {
    if (byId.has(bay.id)) continue;
    merged.push({
      id: bay.id,
      code: bay.code,
      blockNumber: bay.blockNumber,
      lotNumber: bay.lotNumber,
      name: bay.name,
      type: 'south_view',
      status: mapBayStatusToUnitStatus(bay.status),
      area: bay.areaSqM || 0,
      pricePerSqM: 30,
      ceilingHeight: 3.5,
      powerCapacity: '40A, Single Phase',
      waterSupply: true,
      gasSupply: false,
      description: '',
      points: '',
      center: { x: bay.x + bay.w / 2, y: bay.y + bay.h / 2 },
      history: [],
      ...( { floorId: bay.floorId ?? bay.floor } as { floorId?: string }),
    });
  }

  return merged.map(u => {
    const bay = bays.find(b => b.id === u.id);
    return {
      ...u,
      ...(bay ? { floorId: bay.floorId ?? bay.floor } : {}),
      ...( { companyId } as { companyId: string }),
    } as Unit & { floorId?: string; companyId: string };
  });
}
