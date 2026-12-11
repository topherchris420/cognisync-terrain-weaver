/**
 * Terrain derivatives for a field-scale elevation grid.
 *
 * Copernicus GLO-30 is delivered on a geographic grid (1 arc-second in both
 * directions below 50° latitude). A degree of longitude is shorter than a
 * degree of latitude away from the equator, so slope must be computed with
 * the true metric spacing in each direction. Using one spacing for both is
 * the classic unit error that inflates east–west slopes by about 1/cos(φ).
 */

import { WGS84, type Ellipsoid } from "./projection";

const DEG = Math.PI / 180;

/**
 * Metric size of a geographic grid cell at latitude `lat`, from the
 * ellipsoid's meridional (M) and prime-vertical (N) radii of curvature.
 */
export function geographicCellSizeM(
  lat: number,
  dLonDeg: number,
  dLatDeg: number,
  ellipsoid: Ellipsoid = WGS84
): { dx: number; dy: number } {
  const e2 = ellipsoid.f * (2 - ellipsoid.f);
  const s = Math.sin(lat * DEG);
  const w = Math.sqrt(1 - e2 * s * s);
  const N = ellipsoid.a / w;
  const M = (ellipsoid.a * (1 - e2)) / (w * w * w);
  return { dx: N * Math.cos(lat * DEG) * Math.abs(dLonDeg) * DEG, dy: M * Math.abs(dLatDeg) * DEG };
}

export interface Grid {
  /** Row-major values; row 0 is the NORTHERN edge. NaN marks missing cells. */
  values: ArrayLike<number>;
  rows: number;
  cols: number;
  /** Cell width (west–east) in metres. */
  dx: number;
  /** Cell height (north–south) in metres. */
  dy: number;
}

export interface SlopeAspect {
  /** Slope angle, degrees. */
  slopeDeg: Float64Array;
  /** Slope as rise over run (tan of the angle). */
  gradient: Float64Array;
  /**
   * Downslope direction, degrees clockwise from north (0 = faces north,
   * 90 = faces east). NaN on flat cells.
   */
  aspectDeg: Float64Array;
}

/**
 * Horn (1981) third-order finite difference — the method used by GDAL's
 * gdaldem and ArcGIS. Edge cells reuse their nearest interior neighbour
 * (equivalent to `gdaldem -compute_edges`); a cell with any missing
 * neighbour gets NaN rather than an invented gradient.
 */
export function hornSlopeAspect(grid: Grid): SlopeAspect {
  const { values, rows, cols, dx, dy } = grid;
  if (!(dx > 0) || !(dy > 0)) throw new RangeError("Cell sizes must be positive metres");
  if (values.length !== rows * cols) throw new RangeError("Grid size does not match its values");
  const slopeDeg = new Float64Array(rows * cols);
  const gradient = new Float64Array(rows * cols);
  const aspectDeg = new Float64Array(rows * cols);
  const at = (r: number, c: number) => values[Math.min(rows - 1, Math.max(0, r)) * cols + Math.min(cols - 1, Math.max(0, c))];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const z1 = at(r - 1, c - 1), z2 = at(r - 1, c), z3 = at(r - 1, c + 1);
      const z4 = at(r, c - 1), z6 = at(r, c + 1);
      const z7 = at(r + 1, c - 1), z8 = at(r + 1, c), z9 = at(r + 1, c + 1);
      const i = r * cols + c;
      if (![z1, z2, z3, z4, z6, z7, z8, z9, values[i]].every(Number.isFinite)) {
        slopeDeg[i] = gradient[i] = aspectDeg[i] = Number.NaN;
        continue;
      }
      // Elevation increase towards the east and towards the NORTH.
      const dzdx = (z3 + 2 * z6 + z9 - (z1 + 2 * z4 + z7)) / (8 * dx);
      const dzdy = (z1 + 2 * z2 + z3 - (z7 + 2 * z8 + z9)) / (8 * dy);
      const g = Math.hypot(dzdx, dzdy);
      gradient[i] = g;
      slopeDeg[i] = Math.atan(g) / DEG;
      // The downslope direction points against the gradient vector.
      aspectDeg[i] = g < 1e-9 ? Number.NaN : ((Math.atan2(-dzdx, -dzdy) / DEG) + 360) % 360;
    }
  }
  return { slopeDeg, gradient, aspectDeg };
}

/**
 * RUSLE slope-steepness factor S (McCool et al. 1987; Renard et al. 1997,
 * USDA Agriculture Handbook 703, eq. 4-4/4-5), for slopes longer than 4 m.
 */
export function rusleS(slopeDeg: number): number {
  if (!Number.isFinite(slopeDeg)) return Number.NaN;
  const theta = Math.max(0, slopeDeg) * DEG;
  const percent = Math.tan(theta) * 100;
  return percent < 9 ? 10.8 * Math.sin(theta) + 0.03 : 16.8 * Math.sin(theta) - 0.5;
}

/**
 * RUSLE slope-length factor L = (λ / 22.13)^m with the rill-to-interrill
 * ratio β for moderately erodible soils (Renard et al. 1997, eq. 4-1 to 4-3).
 * λ is the horizontal length of uninterrupted overland flow, metres.
 */
export function rusleL(slopeLengthM: number, slopeDeg: number): number {
  if (!(slopeLengthM > 0) || !Number.isFinite(slopeDeg)) return Number.NaN;
  const sinTheta = Math.sin(Math.max(0, slopeDeg) * DEG);
  // A flat cell has β = 0, so m = 0 and slope length has no effect.
  if (sinTheta === 0) return 1;
  const beta = sinTheta / 0.0896 / (3 * Math.pow(sinTheta, 0.8) + 0.56);
  const m = beta / (1 + beta);
  return Math.pow(slopeLengthM / 22.13, m);
}

/** Mean of the finite values, NaN if there are none. */
export function finiteMean(values: ArrayLike<number>, mask?: ArrayLike<boolean>): number {
  let sum = 0;
  let n = 0;
  for (let i = 0; i < values.length; i += 1) {
    if (mask && !mask[i]) continue;
    const v = values[i];
    if (Number.isFinite(v)) {
      sum += v;
      n += 1;
    }
  }
  return n ? sum / n : Number.NaN;
}

/**
 * Circular mean of aspects (degrees), ignoring NaN. A plain average of 350°
 * and 10° would say "south"; the circular mean says north.
 */
export function circularMeanDeg(values: ArrayLike<number>, mask?: ArrayLike<boolean>): number {
  let x = 0;
  let y = 0;
  let n = 0;
  for (let i = 0; i < values.length; i += 1) {
    if (mask && !mask[i]) continue;
    const v = values[i];
    if (!Number.isFinite(v)) continue;
    x += Math.cos(v * DEG);
    y += Math.sin(v * DEG);
    n += 1;
  }
  if (!n || Math.hypot(x, y) < 1e-9 * n) return Number.NaN;
  return ((Math.atan2(y, x) / DEG) + 360) % 360;
}

export function compassLabel(aspectDeg: number): string {
  if (!Number.isFinite(aspectDeg)) return "flat";
  const labels = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
  return labels[Math.round(aspectDeg / 45) % 8];
}
