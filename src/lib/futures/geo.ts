import { scanlineFill, bboxOfPoints } from "@/lib/urban-substrate/geometry";
import { toLocal, type XY } from "@/lib/urban-substrate/projection";

type Polygonal = { type: string; coordinates: unknown };

/** Every ring (outer and hole) of a polygon or multipolygon, in grid metres. */
export function ringsToLocal(geometry: Polygonal): XY[][] {
  const polygons = (geometry.type === "MultiPolygon" ? geometry.coordinates : [geometry.coordinates]) as [number, number][][][];
  return polygons.flatMap((polygon) => polygon.map((ring) => ring.map(([lon, lat]) => toLocal(lon, lat))));
}

const ringSize = (ring: XY[]) => Math.abs(ring.reduce((sum, [x, y], i) => (i === 0 ? 0 : sum + ring[i - 1][0] * y - x * ring[i - 1][1]), 0)) / 2;

/**
 * The largest piece of a place. The city's outline of this neighborhood also
 * holds slivers of the Brooklyn shore across the river; nobody would call
 * them the Financial District, and counting them would skew every share.
 */
export function mainPart(geometry: Polygonal): { rings: XY[][]; keptShare: number } {
  const polygons = (geometry.type === "MultiPolygon" ? geometry.coordinates : [geometry.coordinates]) as [number, number][][][];
  const pieces = polygons.map((polygon) => {
    const rings = polygon.map((ring) => ring.map(([lon, lat]) => toLocal(lon, lat)));
    return { rings, area: ringSize(rings[0]) - rings.slice(1).reduce((sum, hole) => sum + ringSize(hole), 0) };
  });
  const total = pieces.reduce((sum, p) => sum + p.area, 0);
  const main = pieces.reduce((best, p) => (p.area > best.area ? p : best));
  return { rings: main.rings, keptShare: main.area / total };
}

/** Even-odd test, so holes are outside. */
export function pointInRings([x, y]: XY, rings: XY[][]): boolean {
  let inside = false;
  for (const ring of rings) {
    for (let i = 1; i < ring.length; i += 1) {
      const [ax, ay] = ring[i - 1];
      const [bx, by] = ring[i];
      if (ay > y !== by > y && x < ax + ((y - ay) * (bx - ax)) / (by - ay)) inside = !inside;
    }
  }
  return inside;
}

export interface GridFrame {
  /** Grid metres of the north-west corner. */
  west: number;
  north: number;
  cellM: number;
  rows: number;
  cols: number;
}

export function frameFor(boundary: XY[][], cellM: number): GridFrame {
  const [x0, y0, x1, y1] = bboxOfPoints(boundary.flat());
  const west = Math.floor(x0 / cellM) * cellM;
  const north = Math.ceil(y1 / cellM) * cellM;
  return { west, north, cellM, cols: Math.ceil((x1 - west) / cellM), rows: Math.ceil((north - y0) / cellM) };
}

/** Cells whose centre lies in any of the shapes. */
export function rasterize(shapes: XY[][][], frame: GridFrame): Uint8Array {
  const { west, north, cellM, rows, cols } = frame;
  const covered = new Uint8Array(rows * cols);
  for (const rings of shapes) {
    const [x0, y0, x1, y1] = bboxOfPoints(rings.flat());
    const c0 = Math.max(0, Math.floor((x0 - west) / cellM));
    const c1 = Math.min(cols, Math.ceil((x1 - west) / cellM));
    const r0 = Math.max(0, Math.floor((north - y1) / cellM));
    const r1 = Math.min(rows, Math.ceil((north - y0) / cellM));
    if (c1 <= c0 || r1 <= r0) continue;
    const local = scanlineFill(rings, west + c0 * cellM, north - r0 * cellM, cellM, r1 - r0, c1 - c0);
    for (let r = r0; r < r1; r += 1) for (let c = c0; c < c1; c += 1) if (local[(r - r0) * (c1 - c0) + (c - c0)]) covered[r * cols + c] = 1;
  }
  return covered;
}

/** Area (m²) covered by any of the shapes, inside the boundary, counted on a grid. */
export function maskArea(shapes: XY[][][], boundary: XY[][], cellM: number): number {
  const frame = frameFor(boundary, cellM);
  const within = rasterize([boundary], frame);
  const covered = rasterize(shapes, frame);
  let cells = 0;
  for (let i = 0; i < covered.length; i += 1) if (covered[i] && within[i]) cells += 1;
  return cells * cellM * cellM;
}

/** A stored mask: run lengths of alternating outside/inside cells, row by row. */
export interface MaskGrid extends GridFrame {
  runs: number[];
}

export function maskGrid(shapes: XY[][][], boundary: XY[][], cellM: number): MaskGrid {
  const frame = frameFor(boundary, cellM);
  const covered = rasterize(shapes, frame);
  const runs: number[] = [];
  let state = 0;
  let run = 0;
  for (const cell of covered) {
    if (cell === state) run += 1;
    else {
      runs.push(run);
      state = cell;
      run = 1;
    }
  }
  runs.push(run);
  return { ...frame, runs };
}

/** Is this point (grid metres) in the stored mask? */
export function maskSampler(grid: MaskGrid): (point: XY) => boolean {
  const cells = new Uint8Array(grid.rows * grid.cols);
  let at = 0;
  grid.runs.forEach((run, i) => {
    if (i % 2 === 1) cells.fill(1, at, at + run);
    at += run;
  });
  return ([x, y]) => {
    const c = Math.floor((x - grid.west) / grid.cellM);
    const r = Math.floor((grid.north - y) / grid.cellM);
    return c >= 0 && r >= 0 && c < grid.cols && r < grid.rows && cells[r * grid.cols + c] === 1;
  };
}
