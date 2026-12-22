/**
 * A schematic plan of a lot in local metres, drawn from its mapped outline.
 * Each practice covers its true share of the outline; where it sits is a
 * drawing convention, not a proposal. The rain garden goes along the longest
 * side or, when the fall of the ground is known, the lowest of the long sides.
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
  /** Midpoint and angle of the side the garden is drawn along, turned so the lot lies towards positive y, and the depth of a strip along it that covers `share`. */
  sideStrip: (share: number) => { cx: number; cy: number; deg: number; depthM: number };
  /** Centre of the lot, for the slope arrow. */
  centre: Point;
  /** Whether a point is on the lot. */
  contains: (x: number, y: number) => boolean;
  /** Centre and half-width of a band along the longest side that covers `share`. */
  centralBand: (share: number) => { cx: number; cy: number; halfM: number };
}

/** Where to letter an arrow drawn at `bearing` so the words sit beside its shaft, not on its head: to the right, or to the left when `flip`. */
export function besideArrow(bearing: number, gap: number, letterHeight: number, flip = false): { x: number; y: number; textAnchor: "start" | "middle" | "end" } {
  const [across, down] = [Math.cos((bearing * Math.PI) / 180), Math.sin((bearing * Math.PI) / 180)];
  if (Math.abs(across) < 0.4) return { x: 0, y: flip ? gap + letterHeight : -gap, textAnchor: "middle" };
  const side = Math.sign(across) * (flip ? -1 : 1);
  return { x: across * side * gap, y: down * side * gap + letterHeight / 2, textAnchor: flip ? "end" : "start" };
}

/** `bearing` is the compass direction the ground falls towards, if known. */
export function lotPlan(ring: Point[], bearing: number | null = null): LotPlanGeometry {
  const rad = Math.PI / 180;
  const [lon0, lat0] = ring[0];
  const outline = ring.map(([lon, lat]): Point => [(lon - lon0) * rad * EARTH_RADIUS_M * Math.cos(lat0 * rad), -(lat - lat0) * rad * EARTH_RADIUS_M]);
  const sides = outline.slice(1).map((p, i): [Point, Point] => [outline[i], p]);
  const xs = outline.map((p) => p[0]);
  const ys = outline.map((p) => p[1]);
  const bounds = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };

  const length = ([a, b]: [Point, Point]) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const angle = ([a, b]: [Point, Point]) => Math.atan2(b[1] - a[1], b[0] - a[0]);
  const longest = sides.reduce((best, s) => (length(s) > length(best) ? s : best));
  const downhill = ([a, b]: [Point, Point]) => ((a[0] + b[0]) / 2) * Math.sin(bearing! * rad) - ((a[1] + b[1]) / 2) * Math.cos(bearing! * rad);
  const [from, to] = bearing === null ? longest : sides.filter((s) => length(s) >= length(longest) / 2).reduce((best, s) => (downhill(s) > downhill(best) ? s : best));
  const axis = angle(longest);
  const normal: Point = [-Math.sin(axis), Math.cos(axis)];
  const side = angle([from, to]);
  const sideNormal: Point = [-Math.sin(side), Math.cos(side)];

  const areaM2 = Math.abs(sides.reduce((sum, [a, b]) => sum + a[0] * b[1] - b[0] * a[1], 0)) / 2;
  const contains = (x: number, y: number) => {
    let inside = false;
    for (const [[ax, ay], [bx, by]] of sides) if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    return inside;
  };
  const cell = Math.sqrt(areaM2 / CELLS);
  const cells: Point[] = [];
  for (let y = bounds.y + cell / 2; y < bounds.y + bounds.h; y += cell)
    for (let x = bounds.x + cell / 2; x < bounds.x + bounds.w; x += cell) if (contains(x, y)) cells.push([x, y]);
  const cx = cells.reduce((s, c) => s + c[0], 0) / cells.length;
  const cy = cells.reduce((s, c) => s + c[1], 0) / cells.length;
  const mid: Point = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  const inward = Math.sign((cx - mid[0]) * sideNormal[0] + (cy - mid[1]) * sideNormal[1]) || 1;
  const fromSide = cells.map(([x, y]) => ((x - mid[0]) * sideNormal[0] + (y - mid[1]) * sideNormal[1]) * inward).sort((a, b) => a - b);
  const toAxis = cells.map(([x, y]) => Math.abs((x - cx) * normal[0] + (y - cy) * normal[1])).sort((a, b) => a - b);
  const covering = (sorted: number[], share: number) => sorted[Math.min(sorted.length, Math.max(1, Math.round(share * sorted.length))) - 1];

  return {
    outline,
    bounds,
    axisDeg: axis / rad,
    sideStrip: (share) => ({ cx: mid[0], cy: mid[1], deg: side / rad + (inward < 0 ? 180 : 0), depthM: covering(fromSide, share) }),
    centre: [cx, cy],
    contains,
    centralBand: (share) => ({ cx, cy, halfM: covering(toAxis, share) }),
  };
}
