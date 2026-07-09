import { Bay, Unit, UNIT_TYPE_LABELS, UnitType } from '../types';

export interface RoomSpecs {
  id: string;
  code: string;
  blockNumber?: string;
  lotNumber?: string;
  name: string;
  type: string;
  typeLabel: string;
  status: string;
  area: number;
  ceilingHeight: number;
  description: string;
  tenantName?: string;
  floorName: string;
}

export function getRoomSpecs(bay: Bay, units: Unit[]): RoomSpecs {
  const unitMatch = units.find(
    u => u.code.toLowerCase() === bay.code.toLowerCase() || u.id === bay.id,
  );

  const floorMap: Record<string, string> = {
    ground: 'Ground Floor',
    '2nd': '2nd Floor',
  };
  const floorName = floorMap[bay.floor || ''] || 'Estate Plan';

  const blockNumber = bay.blockNumber ?? unitMatch?.blockNumber;
  const lotNumber = bay.lotNumber ?? unitMatch?.lotNumber;
  const type = (unitMatch?.type ?? 'south_view') as UnitType;
  const typeLabel = UNIT_TYPE_LABELS[type] ?? type;

  if (unitMatch) {
    return {
      id: bay.id,
      code: bay.code,
      blockNumber,
      lotNumber,
      name: unitMatch.name,
      type,
      typeLabel,
      status: bay.status,
      area: bay.areaSqM || unitMatch.area,
      ceilingHeight: unitMatch.ceilingHeight,
      description: unitMatch.description,
      tenantName: unitMatch.tenantName,
      floorName,
    };
  }

  const cleanIdStr = bay.id.replace(/\D/g, '');
  const seed = cleanIdStr ? parseInt(cleanIdStr.substring(0, 6) || '7', 10) : 7;
  const area = bay.areaSqM > 0 ? bay.areaSqM : Math.round(bay.w * bay.h * 0.1) || 45;

  return {
    id: bay.id,
    code: bay.code,
    blockNumber,
    lotNumber,
    name: `Lot ${lotNumber ?? bay.code}`,
    type: 'south_view',
    typeLabel: 'South View',
    status: bay.status,
    area,
    ceilingHeight: 3.2 + (seed % 4) * 0.4,
    description: '',
    tenantName: bay.status === 'sold' ? undefined : undefined,
    floorName,
  };
}
