/**
 * What public records say about the ground under a lot: the USDA soil map and
 * the fall of the surface in USGS lidar. Both are looked up so a visitor does
 * not have to, both are printed as untested records, and neither changes any
 * runoff, storage or cost figure.
 *
 * Both services need no key and allow requests from a browser.
 */

import { metresPerDegree, outlineAreaM2, toMetres, type LngLat } from "./siteBrief";
import type { Statement } from "./parkingFieldBrief";

const SOIL_URL = "https://sdmdataaccess.sc.egov.usda.gov/Tabular/post.rest";
const ELEVATION_URL = "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage";
const ELEVATION_POINT_URL = "https://epqs.nationalmap.gov/v1/json";
/** Generous, because nothing waits for these: the brief works and prints without them. */
const TIMEOUT_MS = 45_000;
const FT_PER_M = 1 / 0.3048;
const CM_PER_FT = 30.48;

/** "none": the service answered and has nothing usable here. "failed": it did not answer. */
export type Lookup<T> = { status: "loading" | "none" | "failed" } | { status: "ready"; record: T };

async function ask<T>(url: string, read: (res: Response) => Promise<T>, signal?: AbortSignal, body?: URLSearchParams): Promise<T> {
  const controller = new AbortController();
  const stop = () => controller.abort();
  if (signal?.aborted) stop();
  signal?.addEventListener("abort", stop);
  const timer = setTimeout(stop, TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...(body ? { method: "POST", body } : {}), signal: controller.signal });
    if (!res.ok) throw new Error(`The service answered ${res.status}.`);
    return await read(res);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", stop);
  }
}

/** USGS turns away the odd request and answers the next one, so a quick refusal gets one more try. */
async function twice<T>(request: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  const started = Date.now();
  return request().catch((e) => {
    if (signal?.aborted || Date.now() - started > 15_000) throw e;
    return request();
  });
}

/* ---------------------------------------------------------------- soil */

export interface SoilUnit {
  symbol: string;
  name: string;
  /** Share of the lot mapped as this unit. */
  share: number;
  /** NRCS hydrologic soil group, such as "B" or "C/D". Null when the survey rates none, as under much paved land. */
  group: string | null;
  drainage: string | null;
  /** Shallowest seasonal water table and bedrock on record, cm. */
  waterTableCm: number | null;
  bedrockCm: number | null;
}

/** Map units covering the lot, largest share first. Null when the survey has none here. */
export async function readSoil(corners: LngLat[], signal?: AbortSignal): Promise<SoilUnit[] | null> {
  const lot = `geometry::STGeomFromText('polygon((${[...corners, corners[0]].map(([lng, lat]) => `${lng.toFixed(6)} ${lat.toFixed(6)}`).join(",")}))',4326)`;
  const query = `SELECT mu.musym, mu.muname, a.hydgrpdcd, a.drclassdcd, a.wtdepannmin, a.brockdepmin, SUM(p.mupolygongeo.STIntersection(${lot}).STArea()) AS area
FROM mupolygon p INNER JOIN mapunit mu ON mu.mukey = p.mukey LEFT JOIN muaggatt a ON a.mukey = p.mukey
WHERE p.mupolygongeo.STIntersects(${lot}) = 1
GROUP BY mu.musym, mu.muname, a.hydgrpdcd, a.drclassdcd, a.wtdepannmin, a.brockdepmin ORDER BY area DESC`;
  const body = await ask<{ Table?: Array<Array<string | null>> }>(SOIL_URL, (r) => r.json(), signal, new URLSearchParams({ query, format: "JSON" }));
  const depth = (v: string | null) => (v !== null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
  const rows = (body.Table ?? []).map((r) => ({ r, area: Number(r[6]) })).filter(({ r, area }) => r[1] && area > 0);
  const total = rows.reduce((s, { area }) => s + area, 0);
  if (!rows.length) return null;
  return rows.map(({ r, area }) => ({
    symbol: r[0] ?? "",
    name: r[1]!,
    share: area / total,
    group: r[2] || null,
    drainage: r[3] || null,
    waterTableCm: depth(r[4]),
    bedrockCm: depth(r[5]),
  }));
}

/* --------------------------------------------------------------- grade */

export interface GradeRecord {
  /** Average fall as a share, and the compass bearing it falls towards. Null when no one direction describes the lot. */
  slope: number | null;
  bearing: number | null;
  /** Highest less lowest point sampled, corners included, ft. */
  reliefFt: number;
  /** Year the lidar was flown, when recorded. */
  year: number | null;
  /** Highest and lowest marked corners, by index. */
  highCorner: number;
  lowCorner: number;
  cornerDropFt: number;
}

/** Coarser grids cannot see the fall across one lot. */
const MAX_CELL_M = 3;
const SAMPLES = 60;
/** Below half a percent, or when a flat plane explains under half the variation, naming a direction would mislead. */
const MIN_SLOPE = 0.005;
const MIN_FIT = 0.5;

/** An even grid of points inside the outline, in metres from the first corner. */
export function gridInside(corners: LngLat[], count = SAMPLES): LngLat[] {
  const p = toMetres(corners);
  const step = Math.sqrt(outlineAreaM2(corners) / count);
  const xs = p.map((c) => c[0]);
  const ys = p.map((c) => c[1]);
  const inside: LngLat[] = [];
  for (let y = Math.min(...ys) + step / 2; y < Math.max(...ys); y += step)
    for (let x = Math.min(...xs) + step / 2; x < Math.max(...xs); x += step) {
      let odd = false;
      p.forEach(([ax, ay], i) => {
        const [bx, by] = p[(i + 1) % p.length];
        if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
      });
      if (odd) inside.push([x, y]);
    }
  return inside;
}

/** Least-squares plane through (x, y, z): its gradient, and the share of variation it explains. */
export function fitPlane(points: Array<[number, number, number]>): { dx: number; dy: number; fit: number } | null {
  const n = points.length;
  const mean = (k: 0 | 1 | 2) => points.reduce((s, p) => s + p[k], 0) / n;
  const [mx, my, mz] = [mean(0), mean(1), mean(2)];
  let [xx, yy, xy, xz, yz, zz] = [0, 0, 0, 0, 0, 0];
  for (const [px, py, pz] of points) {
    const [x, y, z] = [px - mx, py - my, pz - mz];
    xx += x * x;
    yy += y * y;
    xy += x * y;
    xz += x * z;
    yz += y * z;
    zz += z * z;
  }
  const det = xx * yy - xy * xy;
  if (n < 3 || det < 1e-9 * xx * yy) return null;
  const dx = (xz * yy - yz * xy) / det;
  const dy = (yz * xx - xz * xy) / det;
  return { dx, dy, fit: zz > 0 ? (dx * xz + dy * yz) / zz : 1 };
}

/** What the point service says about its source: cell size in metres and the day it was surveyed. */
type PointAnswer = { resolution?: number; attributes?: { AcquisitionDate?: string | null } };
/** Cells along each side of the elevation grid requested over the lot. */
const GRID = 48;

/**
 * The fall of the ground from USGS 3DEP. The grid gives heights but not how
 * fine its source is, so the point service is asked that for the middle of the
 * lot. Null when only a coarse or patchy source covers it.
 */
export async function readGrade(corners: LngLat[], signal?: AbortSignal): Promise<GradeRecord | null> {
  const [lng0, lat0] = corners[0];
  const [mx, my] = metresPerDegree(lat0);
  const [xs, ys] = [corners.map((c) => c[0]), corners.map((c) => c[1])];
  // Square in degrees: the service widens any other box to the shape of the grid, which would shift every reading.
  const [midLng, midLat] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  const half = Math.max(Math.max(...xs) - midLng, Math.max(...ys) - midLat) + 2 / mx;
  const [west, east, south, north] = [midLng - half, midLng + half, midLat - half, midLat + half];
  const box = { bbox: [west, south, east, north].map((v) => v.toFixed(7)).join(","), bboxSR: "4326", imageSR: "4326", size: `${GRID},${GRID}` };
  const raw = { format: "bsq", pixelType: "F32", interpolation: "RSP_BilinearInterpolation", f: "image" };
  const middle = { x: midLng.toFixed(6), y: midLat.toFixed(6), wkid: "4326", units: "Meters", includeDate: "true" };
  const grid = twice(() => ask(`${ELEVATION_URL}?${new URLSearchParams({ ...box, ...raw })}`, (r) => r.arrayBuffer(), signal), signal);
  const source = twice(() => ask<PointAnswer>(`${ELEVATION_POINT_URL}?${new URLSearchParams(middle)}`, (r) => r.json(), signal), signal);
  const [bytes, about] = await Promise.all([grid, source]);
  // Little-endian floats, northwest cell first, then a mask that is not needed.
  if (bytes.byteLength < 4 * GRID * GRID) throw new Error("The elevation service returned no grid.");
  if (!about.resolution || about.resolution > MAX_CELL_M) return null;
  const view = new DataView(bytes);
  const cell = (col: number, row: number) => {
    const v = view.getFloat32(4 * (Math.min(GRID - 1, Math.max(0, row)) * GRID + Math.min(GRID - 1, Math.max(0, col))), true);
    return v > -500 && v < 9000 ? v : Number.NaN;
  };
  const height = (lng: number, lat: number) => {
    const [u, v] = [((lng - west) / (east - west)) * GRID - 0.5, ((north - lat) / (north - south)) * GRID - 0.5];
    const [c, r] = [Math.floor(u), Math.floor(v)];
    const [fu, fv] = [u - c, v - r];
    return (cell(c, r) * (1 - fu) + cell(c + 1, r) * fu) * (1 - fv) + (cell(c, r + 1) * (1 - fu) + cell(c + 1, r + 1) * fu) * fv;
  };
  const inside = gridInside(corners);
  const cornerZ = corners.map(([lng, lat]) => height(lng, lat));
  const surface = inside.map(([x, y]): [number, number, number] => [x, y, height(lng0 + x / mx, lat0 + y / my)]).filter((p) => Number.isFinite(p[2]));
  if (!cornerZ.every(Number.isFinite) || surface.length < 12 || surface.length < 0.9 * inside.length) return null;

  const plane = fitPlane(surface);
  const slope = plane ? Math.hypot(plane.dx, plane.dy) : 0;
  const clear = plane !== null && slope >= MIN_SLOPE && plane.fit >= MIN_FIT;
  const heights = [...cornerZ, ...surface.map((p) => p[2])];
  const flown = /(\d{4})$/.exec(about.attributes?.AcquisitionDate ?? "")?.[1];
  const [highCorner, lowCorner] = [cornerZ.indexOf(Math.max(...cornerZ)), cornerZ.indexOf(Math.min(...cornerZ))];
  return {
    slope: clear ? slope : null,
    bearing: clear ? (Math.atan2(-plane.dx, -plane.dy) * (180 / Math.PI) + 360) % 360 : null,
    reliefFt: (Math.max(...heights) - Math.min(...heights)) * FT_PER_M,
    year: flown ? Number(flown) : null,
    highCorner,
    lowCorner,
    cornerDropFt: (cornerZ[highCorner] - cornerZ[lowCorner]) * FT_PER_M,
  };
}

/* ---------------------------------------------------------- statements */

const COMPASS = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];
export const compass = (bearing: number): string => COMPASS[Math.round(bearing / 45) % 8];
/** Lidar is good to a few inches, so a fall is given to the half foot. */
export const halfFeet = (ft: number): string => {
  const v = Math.round(ft * 2) / 2;
  return v < 0.5 ? "under 0.5 ft" : `about ${v} ft`;
};
export const slopePercent = (slope: number): string => `${(slope * 100).toFixed(1)}%`;

const SOIL_SOURCE = { text: "USDA soil map", href: "https://websoilsurvey.nrcs.usda.gov/app/" };
const GRADE_SOURCE = { text: "USGS lidar", href: "https://www.usgs.gov/3d-elevation-program" };

export function soilStatement(soil: Lookup<SoilUnit[]>): Statement {
  if (soil.status !== "ready") return [SOIL_SOURCE, { loading: ": not read yet.", failed: ": the service did not answer, so no soil is shown.", none: ": this lot is not mapped." }[soil.status]];
  const [main] = soil.record;
  const traits = [
    main.group ? `hydrologic group ${main.group}` : "no hydrologic group rated",
    main.drainage?.toLowerCase(),
    main.waterTableCm !== null && `water table as shallow as ${halfFeet(main.waterTableCm / CM_PER_FT).replace("about ", "")}`,
    main.bedrockCm !== null && `bedrock as shallow as ${halfFeet(main.bedrockCm / CM_PER_FT).replace("about ", "")}`,
  ].filter(Boolean);
  const cover = soil.record.length === 1 ? "" : `${Math.round(main.share * 100)}% of the lot is `;
  return [SOIL_SOURCE, `: ${cover}${main.name} (${main.symbol}), ${traits.join(", ")}.`];
}

export function gradeStatement(grade: Lookup<GradeRecord>): Statement {
  if (grade.status !== "ready") return [GRADE_SOURCE, { loading: ": not read yet.", failed: ": the service did not answer, so no slope is shown.", none: ": no grid fine enough covers this lot." }[grade.status]];
  const { slope, bearing, reliefFt, year } = grade.record;
  const source = { ...GRADE_SOURCE, text: year ? `USGS lidar, ${year}` : GRADE_SOURCE.text };
  const fall =
    slope !== null && bearing !== null
      ? `falls about ${slopePercent(slope)} to the ${compass(bearing)}, ${halfFeet(reliefFt)} from high to low`
      : `no single direction of fall, ${halfFeet(reliefFt)} from high to low. Look for inlets inside the lot`;
  return [source, `: ${fall}.`];
}
