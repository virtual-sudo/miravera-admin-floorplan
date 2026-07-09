export type UnitType = 'south_view' | 'estate_view' | 'east_view' | 'north_view';
export type UnitStatus = 'available' | 'occupied' | 'reserved';

export type BayStatus = 'available' | 'sold';

export const UNIT_TYPE_LABELS: Record<UnitType, string> = {
  south_view: 'South View',
  estate_view: 'Estate View',
  east_view: 'East View',
  north_view: 'North View',
};

export type CompanyStatus = 'pending' | 'approved' | 'rejected';

export interface Company {
  id: string;
  auth_user_id: string;
  company_name: string;
  email: string;
  contact_name: string;
  phone: string;
  status: CompanyStatus;
  created_at: string;
  updated_at: string;
  approved_at?: string | null;
  viewer_slug?: string | null;
  is_published?: boolean;
  published_at?: string | null;
}

export interface Property {
  id: string;
  company_id: string;
  name: string;
  address: string;
}

export interface Building {
  id: string;
  company_id: string;
  property_id: string;
  name: string;
}

export interface FloorRecord {
  id: string;
  company_id: string;
  building_id: string;
  name: string;
  image_url: string;
  width: number;
  height: number;
  sort_order: number;
}

export interface Bay {
  id: string;
  code: string;
  blockNumber?: string;
  lotNumber?: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  status: BayStatus;
  areaSqM: number;
  notes?: string;
  floor?: string;
  floorId?: string;
  companyId?: string;
  /** Polygon vertices as normalized fractions (0.0–1.0) relative to floor-plan width/height. */
  points?: { x: number; y: number }[];
}

export interface Unit {
  id: string;
  code: string;
  blockNumber?: string;
  lotNumber?: string;
  name: string;
  type: UnitType;
  status: UnitStatus;
  area: number; // in square meters
  pricePerSqM: number; // monthly rent per sq.m in PHP (₱)
  ceilingHeight: number; // in meters
  powerCapacity: string; // electrical specifications
  waterSupply: boolean;
  gasSupply: boolean;
  description: string;
  tenantName?: string;
  leaseStart?: string;
  leaseEnd?: string;
  // SVG overlay coordinates: polygon points or rect bounds
  points: string; // List of x,y coordinates, e.g., "120,450 220,450 220,550 120,550"
  center: { x: number; y: number }; // Used to position center labels/tags
  history: {
    date: string;
    action: string;
    user: string;
    details: string;
  }[];
}

export interface MapFilters {
  search: string;
  type: 'all' | UnitType;
  status: 'all' | UnitStatus;
  minArea: number;
  maxArea: number;
}

export type ViewMode = 'status' | 'category' | 'price' | 'none';
