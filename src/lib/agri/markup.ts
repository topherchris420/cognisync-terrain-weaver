/**
 * Geometry for the field mark-up sheet: the lot over its aerial photograph at
 * a scale an engineer's ruler can read, north up, on one Letter page.
 */

import { metresPerDegree, middleOf, type LngLat } from "./siteBrief";

export const IMAGERY_TILES = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const IMAGERY_COVERAGE = "https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tilemap";
export const IMAGERY_CREDIT = "Imagery © Esri, Maxar, Earthstar Geographics, and the GIS User Community";

/** The drawing, inches. */
export const FRAME = { w: 7.4, h: 7.7 };
/** Feet to the inch: the scales on an engineer's ruler, and their multiples. */
const SCALES = [10, 20, 30, 40, 50, 60, 100, 200, 300, 400, 500, 600, 800, 1000];
/** Clear ground kept around the lot, inches, for notes about what drains onto it. */
const MARGIN_IN = 0.35;
const MIN_PIXELS_PER_INCH = 90;
const [MIN_ZOOM, MAX_ZOOM] = [15, 20];

export interface MarkupTile {
  key: string;
  href: string;
  /** Feet from the top left of the frame. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Markup {
  feetPerInch: number;
  /** The frame, feet. */
  w: number;
  h: number;
  /** Corners, feet from the top left of the frame. */
  corners: Array<[number, number]>;
  zoom: number;
  tiles: (zoom: number) => MarkupTile[];
  /** Asks whether imagery exists at a zoom for the whole frame. */
  coverageUrl: (zoom: number) => string;
}

export function markup(corners: LngLat[]): Markup {
  const [lng0, lat0] = middleOf(corners);
  const [mx, my] = metresPerDegree(lat0).map((m) => m / 0.3048);
  const span = (axis: 0 | 1) => Math.max(...corners.map((c) => c[axis])) - Math.min(...corners.map((c) => c[axis]));
  const [lotW, lotH] = [span(0) * mx, span(1) * my];
  const feetPerInch = SCALES.find((s) => lotW <= (FRAME.w - 2 * MARGIN_IN) * s && lotH <= (FRAME.h - 2 * MARGIN_IN) * s) ?? SCALES[SCALES.length - 1];
  const [w, h] = [FRAME.w * feetPerInch, FRAME.h * feetPerInch];
  const toFrame = ([lng, lat]: LngLat): [number, number] => [w / 2 + (lng - lng0) * mx, h / 2 - (lat - lat0) * my];

  const feetPerPixel = (z: number) => (2 * Math.PI * 6378137 * Math.cos((lat0 * Math.PI) / 180)) / 256 / 2 ** z / 0.3048;
  let zoom = MIN_ZOOM;
  while (zoom < MAX_ZOOM && feetPerInch / feetPerPixel(zoom) < MIN_PIXELS_PER_INCH) zoom++;

  const range = (z: number) => {
    const n = 2 ** z;
    const col = (lng: number) => ((lng + 180) / 360) * n;
    const row = (lat: number) => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n;
    const [west, east] = [lng0 - w / 2 / mx, lng0 + w / 2 / mx];
    const [north, south] = [lat0 + h / 2 / my, lat0 - h / 2 / my];
    return { x0: Math.floor(col(west)), x1: Math.floor(col(east)), y0: Math.floor(row(north)), y1: Math.floor(row(south)) };
  };
  const cornerOfTile = (x: number, y: number, z: number): LngLat => [(x / 2 ** z) * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI];

  return {
    feetPerInch,
    w,
    h,
    corners: corners.map(toFrame),
    zoom,
    tiles: (z) => {
      const { x0, x1, y0, y1 } = range(z);
      const out: MarkupTile[] = [];
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const [left, top] = toFrame(cornerOfTile(x, y, z));
          const [right, bottom] = toFrame(cornerOfTile(x + 1, y + 1, z));
          out.push({ key: `${z}/${y}/${x}`, href: IMAGERY_TILES.replace("{z}", String(z)).replace("{y}", String(y)).replace("{x}", String(x)), x: left, y: top, w: right - left, h: bottom - top });
        }
      return out;
    },
    coverageUrl: (z) => {
      const { x0, x1, y0, y1 } = range(z);
      return `${IMAGERY_COVERAGE}/${z}/${y0}/${x0}/${x1 - x0 + 1}/${y1 - y0 + 1}`;
    },
  };
}

/** The finest zoom, no finer than needed, with imagery across the whole frame. */
export async function imageryZoom(plan: Markup, signal?: AbortSignal): Promise<number> {
  for (let z = plan.zoom; z > MIN_ZOOM; z--) {
    const res = await fetch(plan.coverageUrl(z), { signal });
    if (!res.ok) throw new Error(`The imagery service answered ${res.status}.`);
    const { data } = (await res.json()) as { data?: number[] };
    if (data?.length && data.every((v) => v === 1)) return z;
  }
  return MIN_ZOOM;
}
