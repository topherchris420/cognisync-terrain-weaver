/**
 * A schematic plan of a lot in local metres, drawn from its mapped outline.
 * Each practice covers its true share of the outline; where it sits is a
 * drawing convention, not a proposal.
 */

type Point = [number, number];

const EARTH_RADIUS_M = 6378137;
/** Cells the lot is divided into to measure shares, whatever its size. */
const CELLS = 20_000;

export interface LotPlanGeometry {
  /** Outline in metres, x east and y south, for direct use in SVG. */
  outline: Point[];
  bounds: { x: number; y: number; w: number; h: number };
  /** Direction of the longest side, degrees clockwise from east. */
  axisDeg: number;
  /** Midpoint and angle of the longest side, turned so the lot lies towards positive y, and the depth of a strip along it that covers `share`. */
  sideStrip: (share: number) => { cx: number; cy: number; deg: number; depthM: number };
  /** Centre and half-width of a band along the longest side that covers `share`. */
  centralBand: (share: number) => { cx: number; cy: number; halfM: number };
}

export function lotPlan(ring: Point[]): LotPlanGeometry {
  const rad = Math.PI / 180;
  const [lon0, lat0] = ring[0];
  const outline = ring.map(([lon, lat]): Point => [(lon - lon0) * rad * EARTH_RADIUS_M * Math.cos(lat0 * rad), -(lat - lat0) * rad * EARTH_RADIUS_M]);
  const sides = outline.slice(1).map((p, i): [Point, Point] => [outline[i], p]);
  const xs = outline.map((p) => p[0]);
  const ys = outline.map((p) => p[1]);
  const bounds = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };

  const [from, to] = sides.reduce((best, s) => (Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]) > Math.hypot(best[1][0] - best[0][0], best[1][1] - best[0][1]) ? s : best));
  const axis = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const normal: Point = [-Math.sin(axis), Math.cos(axis)];

  const areaM2 = Math.abs(sides.reduce((sum, [a, b]) => sum + a[0] * b[1] - b[0] * a[1], 0)) / 2;
  const cell = Math.sqrt(areaM2 / CELLS);
  const cells: Point[] = [];
  for (let y = bounds.y + cell / 2; y < bounds.y + bounds.h; y += cell)
    for (let x = bounds.x + cell / 2; x < bounds.x + bounds.w; x += cell) {
      let inside = false;
      for (const [[ax, ay], [bx, by]] of sides) if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
      if (inside) cells.push([x, y]);
    }
  const cx = cells.reduce((s, c) => s + c[0], 0) / cells.length;
  const cy = cells.reduce((s, c) => s + c[1], 0) / cells.length;
  const mid: Point = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  const inward = Math.sign((cx - mid[0]) * normal[0] + (cy - mid[1]) * normal[1]) || 1;
  const fromSide = cells.map(([x, y]) => ((x - mid[0]) * normal[0] + (y - mid[1]) * normal[1]) * inward).sort((a, b) => a - b);
  const toAxis = cells.map(([x, y]) => Math.abs((x - cx) * normal[0] + (y - cy) * normal[1])).sort((a, b) => a - b);
  const covering = (sorted: number[], share: number) => sorted[Math.min(sorted.length, Math.max(1, Math.round(share * sorted.length))) - 1];

  return {
    outline,
    bounds,
    axisDeg: axis / rad,
    sideStrip: (share) => ({ cx: mid[0], cy: mid[1], deg: axis / rad + (inward < 0 ? 180 : 0), depthM: covering(fromSide, share) }),
    centralBand: (share) => ({ cx, cy, halfM: covering(toAxis, share) }),
  };
}
