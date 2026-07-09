export interface Point {
  x: number;
  y: number;
}

function vertexAverage(points: Point[]): Point {
  return {
    x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
    y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
  };
}

export function pointInPolygon(point: Point, polygon: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const intersect =
      yi > point.y !== yj > point.y &&
      point.x < ((xj - xi) * (point.y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function polygonAreaCentroid(points: Point[]): Point {
  const n = points.length;
  if (n < 3) return vertexAverage(points);

  let area = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const cross = points[i].x * points[j].y - points[j].x * points[i].y;
    area += cross;
    cx += (points[i].x + points[j].x) * cross;
    cy += (points[i].y + points[j].y) * cross;
  }
  area *= 0.5;
  if (Math.abs(area) < 1e-10) return vertexAverage(points);
  cx /= 6 * area;
  cy /= 6 * area;
  return { x: cx, y: cy };
}

function boundingBoxCenter(points: Point[]): Point {
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  return {
    x: (Math.min(...xs) + Math.max(...xs)) / 2,
    y: (Math.min(...ys) + Math.max(...ys)) / 2,
  };
}

/** Interior point for polygon labels — stays centered on irregular shapes. */
export function getPolygonLabelCenter(points: Point[]): Point {
  if (points.length === 0) return { x: 0, y: 0 };
  if (points.length < 3) return vertexAverage(points);

  const centroid = polygonAreaCentroid(points);
  if (pointInPolygon(centroid, points)) return centroid;

  const bboxCenter = boundingBoxCenter(points);
  if (pointInPolygon(bboxCenter, points)) return bboxCenter;

  for (let t = 0.05; t <= 1; t += 0.05) {
    const candidate = {
      x: bboxCenter.x + (centroid.x - bboxCenter.x) * t,
      y: bboxCenter.y + (centroid.y - bboxCenter.y) * t,
    };
    if (pointInPolygon(candidate, points)) return candidate;
  }

  return vertexAverage(points);
}
