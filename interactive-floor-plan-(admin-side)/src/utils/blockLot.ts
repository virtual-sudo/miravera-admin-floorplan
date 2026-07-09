/** Format derived code from block and lot numbers. */
export function formatBlockLotCode(blockNumber?: string, lotNumber?: string): string {
  const block = (blockNumber ?? '').trim() || '?';
  const lot = (lotNumber ?? '').trim() || '?';
  return `B${block}-L${lot}`;
}

/** Display label for tooltips and headers. */
export function formatBlockLotLabel(blockNumber?: string, lotNumber?: string): string {
  const block = (blockNumber ?? '').trim() || '—';
  const lot = (lotNumber ?? '').trim() || '—';
  return `Block ${block} · Lot ${lot}`;
}

/** Auto name when lot title field is removed from inspector. */
export function formatLotDisplayName(blockNumber?: string, lotNumber?: string): string {
  const block = (blockNumber ?? '').trim() || '?';
  const lot = (lotNumber ?? '').trim() || '?';
  return `Block ${block} Lot ${lot}`;
}

/** Polygon center label lines. */
export function formatPolygonBlockLabel(blockNumber?: string): string {
  const block = (blockNumber ?? '').trim() || '—';
  return `Block ${block}`;
}

export function formatPolygonLotLabel(lotNumber?: string): string {
  const lot = (lotNumber ?? '').trim() || '—';
  return `Lot ${lot}`;
}

/** Single centered line: "Block 1 Lot 524" */
export function formatPolygonBlockLotLabel(blockNumber?: string, lotNumber?: string): string {
  return `${formatPolygonBlockLabel(blockNumber)} ${formatPolygonLotLabel(lotNumber)}`;
}

export function formatPolygonAreaLabel(areaSqM?: number): string {
  const area = areaSqM != null && areaSqM > 0 ? Math.round(areaSqM) : '—';
  return `${area} sqm`;
}

export const POLYGON_LABEL_LINE_HEIGHT = 17;
export const POLYGON_LABEL_FONT_SIZE = 14;
export const POLYGON_LABEL_TEXT_SHADOW =
  '0 1px 4px rgba(0,0,0,0.95), 0 0 3px rgba(0,0,0,0.85)';

/** First tspan dy for a 2-line stack centered on the polygon centroid. */
export const POLYGON_LABEL_BLOCK_LOT_DY = -POLYGON_LABEL_LINE_HEIGHT * 0.55;
