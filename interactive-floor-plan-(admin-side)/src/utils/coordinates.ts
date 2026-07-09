import { Bay } from '../types';

export type CoordPoint = { x: number; y: number };

/** Default SVG / floor-plan coordinate space used by the admin canvas. */
export const DEFAULT_PLAN_WIDTH = 1000;
export const DEFAULT_PLAN_HEIGHT = 1250;

export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function roundCoord(value: number, decimals = 4): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Convert absolute canvas coordinates to normalized fractions (0.0–1.0).
 */
export function pixelToNormalized(
  x: number,
  y: number,
  imageWidth: number,
  imageHeight: number
): CoordPoint {
  if (imageWidth <= 0 || imageHeight <= 0) {
    return { x: 0, y: 0 };
  }
  return {
    x: roundCoord(clamp01(x / imageWidth)),
    y: roundCoord(clamp01(y / imageHeight)),
  };
}

/**
 * Convert normalized fractions back to absolute canvas coordinates for rendering.
 */
export function normalizedToPixel(
  x: number,
  y: number,
  imageWidth: number,
  imageHeight: number
): CoordPoint {
  return {
    x: x * imageWidth,
    y: y * imageHeight,
  };
}

export function normalizePoint(
  point: CoordPoint,
  imageWidth: number,
  imageHeight: number
): CoordPoint {
  return pixelToNormalized(point.x, point.y, imageWidth, imageHeight);
}

export function denormalizePoint(
  point: CoordPoint,
  imageWidth: number,
  imageHeight: number
): CoordPoint {
  return normalizedToPixel(point.x, point.y, imageWidth, imageHeight);
}

export function normalizePoints(
  points: CoordPoint[],
  imageWidth: number,
  imageHeight: number
): CoordPoint[] {
  return points.map(p => normalizePoint(p, imageWidth, imageHeight));
}

export function denormalizePoints(
  points: CoordPoint[],
  imageWidth: number,
  imageHeight: number
): CoordPoint[] {
  return points.map(p => denormalizePoint(p, imageWidth, imageHeight));
}

/** Values above 1.0 indicate legacy absolute pixel storage. */
export function isLegacyPixelValue(value: number): boolean {
  return value > 1;
}

export function isLegacyPixelPoint(point: CoordPoint): boolean {
  return isLegacyPixelValue(point.x) || isLegacyPixelValue(point.y);
}

export function isLegacyPixelBay(bay: Pick<Bay, 'x' | 'y' | 'w' | 'h' | 'points'>): boolean {
  if (isLegacyPixelValue(bay.x) || isLegacyPixelValue(bay.y) || isLegacyPixelValue(bay.w) || isLegacyPixelValue(bay.h)) {
    return true;
  }
  return Boolean(bay.points?.some(isLegacyPixelPoint));
}

/**
 * Migrate a bay from legacy pixel coordinates to normalized fractions.
 */
export function migrateBayCoordinates(
  bay: Bay,
  imageWidth = DEFAULT_PLAN_WIDTH,
  imageHeight = DEFAULT_PLAN_HEIGHT
): Bay {
  if (!isLegacyPixelBay(bay)) {
    return {
      ...bay,
      x: roundCoord(clamp01(bay.x)),
      y: roundCoord(clamp01(bay.y)),
      w: roundCoord(clamp01(bay.w)),
      h: roundCoord(clamp01(bay.h)),
      points: bay.points?.map(p => ({
        x: roundCoord(clamp01(p.x)),
        y: roundCoord(clamp01(p.y)),
      })),
    };
  }

  return {
    ...bay,
    x: roundCoord(clamp01(bay.x / imageWidth)),
    y: roundCoord(clamp01(bay.y / imageHeight)),
    w: roundCoord(clamp01(bay.w / imageWidth)),
    h: roundCoord(clamp01(bay.h / imageHeight)),
    points: bay.points
      ? normalizePoints(bay.points, imageWidth, imageHeight)
      : undefined,
  };
}

export function bboxFromNormalizedPoints(points: CoordPoint[]): {
  x: number;
  y: number;
  w: number;
  h: number;
} {
  const xs = points.map(p => p.x);
  const ys = points.map(p => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  return {
    x: roundCoord(minX),
    y: roundCoord(minY),
    w: roundCoord(maxX - minX),
    h: roundCoord(maxY - minY),
  };
}

export function areaSqMFromNormalizedBBox(
  w: number,
  h: number,
  imageWidth: number,
  imageHeight: number
): number {
  const pxW = w * imageWidth;
  const pxH = h * imageHeight;
  return Math.round(pxW * pxH * 0.08 * 10) / 10;
}
