/**
 * Types and helpers for the frozen demonstration fixtures in
 * public/data/demos/ (written by scripts/fetch-demo-fixtures.ts).
 */

import type { IndexObservation } from "./seasonal";
import type { HydrologicSoilGroup, TextureClass } from "./soil";

export interface FixtureSource {
  name: string;
  url: string;
  query?: string;
  license: string;
  attribution: string;
  evidence: "measured" | "reference" | "reported";
}

export interface FixtureProvenance {
  generator: string;
  retrievedAt: string;
  sources: FixtureSource[];
  method: string[];
  caveats: string[];
  contentHash: string;
}

export interface Fixture<T> {
  provenance: FixtureProvenance;
  data: T;
}

interface IndexStat {
  n: number;
  median: number;
  p10: number;
  p90: number;
}

export interface VineyardScene {
  id: string;
  date: string;
  platform: string;
  processingBaseline: string;
  tileCloudPct: number;
  clearFraction: number;
  excluded?: "radiometry";
  ndvi?: IndexStat;
  ndmi?: IndexStat;
  ndre?: IndexStat;
}

export interface VineyardData {
  site: { name: string; osmWay: number; osmTags: Record<string, string>; areaHa: number; centroid: [number, number]; ring: Array<[number, number]> };
  grid: { epsg: number; x0: number; y0: number; cellM: number; cols: number; rows: number; mask: string; mapWindow: { col: number; row: number; cols: number; rows: number } };
  scenes: VineyardScene[];
  maps: Array<{ id: string; date: string; ndvi: string; ndmi: string }>;
  rgb: { id: string; date: string; data: string } | null;
  terrain: {
    source: string;
    cellM: number;
    cells: number;
    elevationM: { min: number; median: number; max: number };
    slopePct: { median: number; p90: number; max: number };
    aspectDeg: number;
    aspectLabel: string;
  };
  soil: {
    point: [number, number];
    depth: string;
    texturePct: { sand: number; silt: number; clay: number };
    socPct: { mean: number; q05: number; q95: number };
    textureClass: TextureClass;
    hydrologicSoilGroup: { central: HydrologicSoilGroup; range: [HydrologicSoilGroup, HydrologicSoilGroup] };
    kFactorSI: number;
  };
  weather: {
    source: string;
    cellElevationM: number;
    siteElevationM: number;
    lapseShiftC: number;
    start: string;
    precipMm: Array<number | null>;
    et0Mm: Array<number | null>;
    rainCheck: { station: string; period: string; pairedDays: number; gaugeDryDays: number; gaugeMmPerYear: number; reanalysisMmPerYear: number; ratio: number };
  };
  offsets: { alreadyApplied: number; metadata: number; baselineDefault: number; metadataDisagreed: number };
  flags: string[];
}

export interface ParkingData {
  site: { name: string; osmWay: number; osmTags: Record<string, string>; areaM2: number; centroid: [number, number]; ring: Array<[number, number]> };
  rain: { start: string; station: string; dailyMm: Array<number | null> };
}

export const VINEYARD_FIXTURE_URL = "/data/demos/kakheti-tsinandali.json";
export const PARKING_FIXTURE_URL = "/data/demos/flushing-parking-field.json";

export function decodeBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

/** Field-median series of one index as seasonal observations (measured scenes only). */
export function indexSeries(scenes: VineyardScene[], index: "ndvi" | "ndmi" | "ndre"): IndexObservation[] {
  return scenes
    .filter((s) => s[index] && !s.excluded)
    .map((s) => ({ date: s.date, median: s[index]!.median, p10: s[index]!.p10, p90: s[index]!.p90, clearFraction: s.clearFraction }));
}

/** Daily weather records with ISO dates, from the fixture's compact arrays. */
export function dailyWeather(weather: VineyardData["weather"]): Array<{ date: string; precipMm: number; et0Mm: number }> {
  const start = Date.parse(`${weather.start}T00:00:00Z`);
  return weather.precipMm.map((p, i) => ({
    date: new Date(start + i * 86400000).toISOString().slice(0, 10),
    precipMm: p ?? Number.NaN,
    et0Mm: weather.et0Mm[i] ?? Number.NaN,
  }));
}

export async function loadFixture<T>(url: string, signal?: AbortSignal): Promise<Fixture<T>> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Could not load ${url} (${res.status}).`);
  return (await res.json()) as Fixture<T>;
}
